import { LinearClient } from '@linear/sdk';
import { demoSnapshot } from './demo';
import { ownerLine, projectDescription, STATE_FOR_STATUS } from './linear-schema';

/**
 * Puts the seeded sample launches back to "as of today": each launch project's target date and
 * description, and each seeded ticket's owner line, due date and status. Matched by project name
 * and ticket title, so nothing else in the workspace is touched. Used by `seed:linear --restore`
 * and the daily refresh.
 */
export interface RestorePlan {
  projects: { id: string; name: string; from: string | null; to: string; description: string }[];
  issues: { id: string; title: string; description: string; dueDate: string | null; stateId?: string }[];
}

type Read = {
  teams: { nodes: { states: { nodes: { id: string; name: string; type: string }[] } }[] };
  projects: { nodes: { id: string; name: string; targetDate: string | null; description: string | null }[] };
  issues: { nodes: { id: string; title: string; description: string | null; dueDate: string | null; state: { name: string } }[] };
};

export async function planRestore(client: LinearClient, teamKey: string, asOf: string): Promise<RestorePlan> {
  const res: { data?: Read } = await client.client.rawRequest<Read, Record<string, unknown>>(
    `query($key: String!) {
      teams(first: 1, filter: { key: { eq: $key } }) { nodes { states(first: 30) { nodes { id name type } } } }
      projects(first: 50, filter: { accessibleTeams: { some: { key: { eq: $key } } } }) { nodes { id name targetDate description } }
      issues(first: 250, filter: { team: { key: { eq: $key } } }) { nodes { id title description dueDate state { name } } }
    }`,
    { key: teamKey },
  );
  if (!res.data?.teams.nodes[0]) throw new Error(`No Linear team with key ${teamKey}`);
  const { teams, projects, issues } = res.data;
  const states = teams.nodes[0].states.nodes;
  const demo = demoSnapshot(asOf);

  const planProjects = demo.launches.flatMap((l) => {
    const p = projects.nodes.find((x) => x.name === l.name);
    const description = projectDescription(l.milestone, l.pm);
    if (!p || (p.targetDate === l.launchDate && (p.description ?? '') === description)) return [];
    return [{ id: p.id, name: l.name, from: p.targetDate, to: l.launchDate, description }];
  });
  const planIssues = demo.issues.flatMap((d) => {
    const live = issues.nodes.find((i) => i.title === d.title);
    if (!live) return [];
    const description = d.owner ? ownerLine(d.owner) : '';
    const want = STATE_FOR_STATUS[d.status].name;
    const same = (live.description ?? '') === description && (live.dueDate ?? null) === d.due && live.state.name === want;
    if (same) return [];
    const stateId = states.find((s) => s.name.toLowerCase() === want.toLowerCase())?.id;
    return [{ id: live.id, title: d.title, description, dueDate: d.due, stateId }];
  });
  return { projects: planProjects, issues: planIssues };
}

/** Applies a plan, a few writes at a time. Returns how many projects and tickets were updated. */
export async function applyRestore(client: LinearClient, plan: RestorePlan, onEach?: (line: string) => void) {
  for (const p of plan.projects) {
    await client.updateProject(p.id, { targetDate: p.to, description: p.description });
    onEach?.(`~ re-dated ${p.name} → ${p.to}`);
  }
  const queue = [...plan.issues];
  const worker = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      await client.updateIssue(c.id, { description: c.description, dueDate: c.dueDate, ...(c.stateId ? { stateId: c.stateId } : {}) });
      onEach?.(`~ restored ${c.title}`);
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  return { projects: plan.projects.length, issues: plan.issues.length };
}
