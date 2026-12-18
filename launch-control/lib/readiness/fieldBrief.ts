import { fmtDate } from '../dates';
import type { Launch, TrackerSnapshot } from '../tracker/types';
import { GATE_STATUS_LABEL, launchInfo } from './gates';

/**
 * Field brief: one page for Sales, CS and Support on a launch. What changed, who it's for, a
 * 30-second talk track, the top 3 customer questions with answers, and what NOT to promise.
 * Claude writes it from the launch's details and open tracker risks; the rules template is the
 * fallback. Model output is untrusted: it comes back as JSON, is validated, and is rendered as text.
 */
export interface FieldBrief {
  whatChanged: string;
  whoFor: string;
  talkTrack: string;
  questions: { q: string; a: string }[];
  dontPromise: string[];
}

type Snap = Pick<TrackerSnapshot, 'issues' | 'asOf'>;

/** Plain facts the brief may use: the launch itself plus every gate that isn't ready yet. */
export function fieldBriefFacts(launch: Launch, snap: Snap): string {
  const x = launchInfo(launch, snap.issues, snap.asOf);
  const open = x.gates
    .filter((g) => g.state !== 'ready')
    .map((g) => {
      const titles = g.issues.filter((i) => i.status !== 'done').map((i) => `"${i.title}"`);
      return `- ${g.gate.name}: ${GATE_STATUS_LABEL[g.state]} (${g.why})${titles.length ? `; open work: ${titles.join(', ')}` : ''}`;
    });
  return [
    `Launch: ${launch.name}`,
    `Milestone: ${launch.milestone}${launch.earlyAccess ? ' (in early access now)' : ''}, Tier ${launch.tier}`,
    `Launch date: ${fmtDate(launch.launchDate)}; go/no-go review: ${fmtDate(x.goNoGo)}`,
    `What it is: ${launch.summary ?? 'not written yet'}`,
    `Who it affects: ${launch.audience ?? 'not written yet'}`,
    `Readiness: ${x.ready} of ${x.n} gates ready, ${x.risk} at risk`,
    'Gates not ready yet:',
    ...(open.length ? open : ['- None: every gate is ready.']),
  ].join('\n');
}

const str = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\s+/g, ' ').trim();
  return t && t.length <= max ? t : null;
};

/** Validates Claude's JSON. Returns null if anything is missing, empty or too long. */
export function parseFieldBrief(raw: unknown): FieldBrief | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const whatChanged = str(o.what_changed, 600);
  const whoFor = str(o.who_its_for, 400);
  const talkTrack = str(o.talk_track, 900);
  if (!whatChanged || !whoFor || !talkTrack || !Array.isArray(o.questions) || !Array.isArray(o.do_not_promise)) return null;
  const questions = o.questions.slice(0, 3).map((q) => {
    const r = (q ?? {}) as Record<string, unknown>;
    return { q: str(r.question, 300), a: str(r.answer, 600) };
  });
  const dontPromise = o.do_not_promise.slice(0, 4).map((d) => str(d, 300));
  if (questions.length < 3 || questions.some((q) => !q.q || !q.a) || !dontPromise.length || dontPromise.some((d) => !d)) return null;
  return { whatChanged, whoFor, talkTrack, questions: questions as FieldBrief['questions'], dontPromise: dontPromise as string[] };
}

/** The no-AI field brief, built from the same facts. Used until Claude's arrives, or if it can't. */
export function templateFieldBrief(launch: Launch, snap: Snap): FieldBrief {
  const x = launchInfo(launch, snap.issues, snap.asOf);
  const ga = /general availability/i.test(launch.milestone);
  const when = `${launch.milestone} on ${fmtDate(launch.launchDate)}`;
  const gate = (k: string) => x.gates.find((g) => g.gate.key === k);
  const support = gate('support');
  const price = gate('price');
  const openWork = x.gates
    .filter((g) => g.state !== 'ready' && g.gate.kind !== 'field')
    .flatMap((g) => g.issues.filter((i) => i.status !== 'done').map((i) => ({ g, i })))
    .sort((a, b) => (a.g.state === 'risk' ? 0 : 1) - (b.g.state === 'risk' ? 0 : 1))
    .slice(0, 3)
    .map(({ g, i }) => `Anything that depends on "${i.title}" (${g.gate.name}, ${GATE_STATUS_LABEL[g.state].toLowerCase()})`);
  return {
    whatChanged: launch.summary ? `${launch.summary}. Ships as ${when.charAt(0).toLowerCase()}${when.slice(1)}.` : `${launch.name} ships as ${when}.`,
    whoFor: launch.audience ? `${launch.audience}.` : 'Check the audience with the PM.',
    talkTrack:
      `${launch.name} is coming ${fmtDate(launch.launchDate)}. ${launch.summary ?? ''}${launch.summary ? '. ' : ''}` +
      `It's built for ${(launch.audience ?? 'the customers it was scoped for').toLowerCase()}. ` +
      `We'll share the details and docs at launch; until then, tell us which of your workflows it should fit and we'll bring that to the product team.`,
    questions: [
      { q: 'When can we use it?', a: `${when}${ga ? '' : ', for the customers in that group'}. The date is confirmed at the go/no-go review on ${fmtDate(x.goNoGo)}.` },
      {
        q: 'Does it cost extra?',
        a: price?.state === 'ready' ? 'Pricing and packaging are signed off: use the current price sheet.' : 'Pricing isn’t confirmed in this brief. Check with the PM before quoting anything.',
      },
      {
        q: 'Who helps if something goes wrong?',
        a:
          support?.state === 'ready'
            ? 'Support, as usual: the runbook and escalation path are published.'
            : 'Support, as usual, and tag the PM: the support runbook isn’t published yet.',
      },
    ],
    dontPromise: [...openWork, ...(ga ? [] : ['General availability: this is not a GA release']), `A date earlier than ${fmtDate(launch.launchDate)}`].slice(0, 4),
  };
}

