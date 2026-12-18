/**
 * Automatic triggers: rules that start drafts on their own when the tracker changes.
 * Pure functions only. Every draft they start waits for PM approval; nothing is sent.
 */
import { fmtDate } from '../dates';
import type { Issue, Launch, TrackerSnapshot } from '../tracker/types';
import type { ShippedFeature } from '../tracker/shipped';
import { launchInfo } from './gates';
import { templateFieldBrief } from './fieldBrief';

export type RuleId = 'done' | 'ready' | 'shipped' | 'review';

export interface AutomationRule {
  id: RuleId;
  when: string;
  then: string;
}

/** In the order shown in the Automations section. */
export const AUTOMATION_RULES: AutomationRule[] = [
  { id: 'done', when: 'A launch ticket moves to Done', then: 'draft the docs update and the field brief, and queue both for approval' },
  { id: 'ready', when: 'Every readiness gate on a launch passes', then: 'draft the Servicing heads-up and queue it for approval' },
  { id: 'shipped', when: 'A feature ships with no Servicing heads-up', then: 'flag it under "Shipped without telling Servicing"' },
  { id: 'review', when: 'A ticket moves to In review, or a launch enters early access', then: 'draft the docs source pack and a heads-up' },
];

export const DEFAULT_RULES: Record<RuleId, boolean> = { done: true, ready: true, shipped: true, review: true };

type Snap = Pick<TrackerSnapshot, 'issues' | 'asOf'>;

/** What a status change sets off. `before` and `after` differ only in the one ticket. */
export function triggersFor(
  launch: Launch,
  issueId: string,
  before: Snap,
  after: Snap,
): { done: boolean; allReady: boolean } {
  const was = before.issues.find((i) => i.id === issueId);
  const now = after.issues.find((i) => i.id === issueId);
  const done = !!now && now.launchId === launch.id && now.status === 'done' && was?.status !== 'done';
  const b = launchInfo(launch, before.issues, before.asOf);
  const a = launchInfo(launch, after.issues, after.asOf);
  const allReady = a.ready === a.n && b.ready < b.n;
  return { done, allReady };
}

/** Docs update for one finished ticket. A draft for the docs team; the PM approves it before it goes anywhere. */
export function docsUpdateDraft(launch: Launch, issue: Issue, snap: Snap): string {
  const open = snap.issues.filter((i) => i.launchId === launch.id && i.status !== 'done' && i.gate === 'docs');
  return [
    `## Docs update: ${launch.name}`,
    `${issue.id} "${issue.title}" is done. ${launch.milestone} is planned for ${fmtDate(launch.launchDate)} (Tier ${launch.tier}).`,
    '## What to update',
    `- Describe the change from "${issue.title}" in the release notes and any page it touches.`,
    `- Owner of the work: ${issue.owner ?? 'unassigned'}. Ask them for screenshots and edge cases.`,
    '## Docs tickets still open',
    ...(open.length ? open.slice(0, 5).map((i) => `- ${i.id} ${i.title}`) : ['- No docs tickets left open.']),
  ].join('\n');
}

/** The field brief as a draft, from the same template the Field readiness view shows. */
export function fieldBriefDraft(launch: Launch, snap: Snap): string {
  const b = templateFieldBrief(launch, snap);
  return [
    `## Field brief: ${launch.name}`,
    `**What changed.** ${b.whatChanged}`,
    `**Who it's for.** ${b.whoFor}`,
    '## 30-second talk track',
    b.talkTrack,
    '## Top customer questions',
    ...b.questions.map((q) => `- **${q.q}** ${q.a}`),
    '## What NOT to promise',
    ...b.dontPromise.map((d) => `- ${d}`),
  ].join('\n');
}

/** Rule 3 is a standing check, so its log lines come from the data: one per feature that shipped without a heads-up. */
export function shippedFlags(shipped: ShippedFeature[]): { at: string; text: string }[] {
  return shipped
    .filter((f) => !f.headsUpSent)
    .sort((a, b) => b.shippedOn.localeCompare(a.shippedOn))
    .map((f) => ({ at: fmtDate(f.shippedOn), text: `${f.name} shipped with no Servicing heads-up, flagged in Catch-up` }));
}

/** "Dec 18, 9:14am" for the activity log. */
export function logStamp(asOf: string, now = new Date()): string {
  const h = now.getHours();
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${fmtDate(asOf)}, ${h % 12 || 12}:${m}${h < 12 ? 'am' : 'pm'}`;
}
