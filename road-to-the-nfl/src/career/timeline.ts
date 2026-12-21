// The career timeline: the moments worth remembering, oldest first.
// Most entries come from the news feed (records, titles, honors, moves, the draft); a few
// (first field goal at each level, game-winners) are marked directly by the game recorder.

import type { Career, TimelineEvent, TimelineKind } from './types';

const MAX_EVENTS = 160;

const RULES: [RegExp, TimelineKind][] = [
  [/ joins the .+ as a junior/, 'start'],
  [/^NEW .+ RECORD/, 'record'],
  [/^NFL RECORD/, 'record'],
  [/^Milestone: /, 'milestone'],
  [/ earns a trait: /, 'milestone'],
  [/ win the .+!$/, 'title'],
  [/ named .+\.$/, 'honor'],
  [/ commits to | transfers from | signs with the /, 'move'],
  [/ wins the kicking job| takes over as the starter/, 'debut'],
  [/ drafted by | goes undrafted| declares for the NFL draft/, 'draft'],
  [/ release | is benched | let .+ walk/, 'cut'],
  [/ retires\./, 'retire'],
];

/** Which timeline kind a news line belongs to, if any. */
export function classifyNews(text: string): TimelineKind | null {
  for (const [re, kind] of RULES) if (re.test(text)) return kind;
  return null;
}

/** "NEW BIG TEN RECORD: longest…" reads better as "New Big Ten record: longest…". */
export function tidy(text: string): string {
  // Generic book names stay lower case ("New school record"); names keep their capitals ("New Big Ten record").
  const generic = ['school', 'program', 'conference', 'college football'];
  const cap = (w: string) => (generic.includes(w.toLowerCase()) ? w.toLowerCase() : w.split(' ').map((x) => (/^(NFL|FBS|SEC|ACC|AAC)$/.test(x) ? x : x[0] + x.slice(1).toLowerCase())).join(' '));
  return text
    .replace(/^NEW (.+?) RECORD:/, (_m, w: string) => `New ${cap(w)} record:`)
    .replace(/^NFL RECORD:/, 'NFL record:')
    .replace(/^MILESTONE: /, '')
    .replace(/^Milestone: /, '')
    .replace(/\.$/, '');
}

export function mark(c: Career, kind: TimelineKind, text: string) {
  const t = (c.timeline ??= []);
  const ev: TimelineEvent = { year: c.year, age: c.age, stage: c.stage, kind, text: tidy(text) };
  const last = t[t.length - 1];
  if (last && last.text === ev.text && last.year === ev.year) return;
  t.push(ev);
  if (t.length > MAX_EVENTS) {
    // Drop the least important old entries first; titles, records and moves stay.
    const keep: TimelineKind[] = ['start', 'title', 'record', 'draft', 'move', 'retire', 'clutch', 'firstFg'];
    const i = t.findIndex((e) => !keep.includes(e.kind));
    t.splice(i >= 0 ? i : 0, 1);
  }
}

/** Called for every news line: important ones go on the timeline too. */
export function fromNews(c: Career, text: string) {
  const kind = classifyNews(text);
  if (kind) mark(c, kind, text);
}

/** Older saves have no timeline: rebuild what we can from the season lines, titles and records. */
export function backfillTimeline(c: Career): TimelineEvent[] {
  const out: TimelineEvent[] = [];
  const first = c.history[0] ?? c.season;
  const startYear = first?.year ?? c.year;
  const startAge = first?.age ?? c.age;
  out.push({ year: startYear, age: startAge, stage: 'hs', kind: 'start', text: `${c.kicker.name} starts at ${c.kicker.school || 'high school'}` });
  let prevTeam = first?.team ?? null;
  for (const h of c.history) {
    if (h.team !== prevTeam && h.team) out.push({ year: h.year, age: h.age, stage: h.stage, kind: 'move', text: `Joins ${h.team}` });
    prevTeam = h.team;
    for (const hon of h.honors) out.push({ year: h.year, age: h.age, stage: h.stage, kind: 'honor', text: `Named ${hon}` });
    if (/Champion/.test(h.postseason)) out.push({ year: h.year, age: h.age, stage: h.stage, kind: 'title', text: `${h.team}: ${h.postseason}` });
  }
  for (const r of c.recordsBroken ?? []) {
    const m = /^(\d{4}) (.+)$/.exec(r);
    if (!m) continue;
    const y = Number(m[1]);
    const h = c.history.find((x) => x.year === y);
    out.push({ year: y, age: h?.age ?? c.age, stage: h?.stage ?? (c.stage === 'draft' || c.stage === 'retired' ? 'nfl' : c.stage), kind: 'record', text: tidy(m[2]) });
  }
  return out.sort((a, b) => a.year - b.year);
}

export const KIND_LABEL: Record<TimelineKind, string> = {
  start: 'Start',
  debut: 'Starter',
  firstFg: 'First',
  clutch: 'Clutch',
  record: 'Record',
  milestone: 'Milestone',
  title: 'Title',
  honor: 'Honor',
  move: 'Move',
  draft: 'Draft',
  contract: 'Contract',
  cut: 'Setback',
  retire: 'Retired',
};
