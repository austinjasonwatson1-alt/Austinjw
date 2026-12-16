// Career milestones: the long game once the record books at each level are behind you.
// Pure functions; a milestone pays a few skill points once and goes in the news.

import { CONFIG } from '../config';
import type { Career } from './types';

export interface Ladder {
  id: string;
  label: (n: number) => string;
  steps: number[];
  value: (c: Career) => number;
  /** NFL-only ladders hide before the draft. */
  nfl?: boolean;
}

function nflLines(c: Career) {
  const lines = c.history.filter((h) => h.stage === 'nfl');
  return c.stage === 'nfl' && c.season && c.inSeason ? [...lines, c.season] : lines;
}
const sum = (c: Career, f: (h: { fgm: number; points: number; games: number }) => number) => nflLines(c).reduce((a, h) => a + f(h), 0);
const made = (c: Career, f: (k: Career['log'][number]) => boolean) => c.log.filter((k) => !k.xp && k.made && f(k)).length;

export const LADDERS: Ladder[] = [
  { id: 'nflFg', label: (n) => `${n} NFL field goals`, steps: [100, 200, 300, 400, 500, 600], value: (c) => sum(c, (h) => h.fgm), nfl: true },
  { id: 'nflPts', label: (n) => `${n.toLocaleString()} NFL points`, steps: [500, 1000, 1500, 2000, 2500, 3000], value: (c) => sum(c, (h) => h.points), nfl: true },
  { id: 'nflSeasons', label: (n) => `${n} NFL seasons`, steps: [5, 10, 15, 20], value: (c) => c.history.filter((h) => h.stage === 'nfl' && h.games > 0).length, nfl: true },
  { id: 'fg50', label: (n) => (n === 1 ? 'First 50-yard field goal' : `${n} career 50-yard field goals`), steps: [1, 10, 25, 50, 100], value: (c) => made(c, (k) => k.d >= 50) },
  { id: 'fg60', label: (n) => (n === 1 ? 'First 60-yard field goal' : `${n} career 60-yard field goals`), steps: [1, 5, 10], value: (c) => made(c, (k) => k.d >= 60) },
  { id: 'clutch', label: (n) => `${n} game-winning or tying kicks`, steps: [5, 10, 25], value: (c) => made(c, (k) => !!k.gw) },
  { id: 'season100', label: () => 'A 100-point NFL season', steps: [100], value: (c) => (c.stage === 'nfl' && c.season ? Math.max(c.season.points, best(c, 'points')) : best(c, 'points')), nfl: true },
  { id: 'season40', label: () => 'A 40-field-goal NFL season', steps: [40], value: (c) => (c.stage === 'nfl' && c.season ? Math.max(c.season.fgm, best(c, 'fgm')) : best(c, 'fgm')), nfl: true },
];

function best(c: Career, k: 'points' | 'fgm') {
  return c.history.filter((h) => h.stage === 'nfl').reduce((m, h) => Math.max(m, h[k]), 0);
}

const key = (l: Ladder, n: number) => `${l.id}:${n}`;

/** Milestones reached but not yet celebrated. Marks them reached and returns their labels. */
export function checkMilestones(c: Career): string[] {
  const have = new Set(c.milestones ?? []);
  const fresh: string[] = [];
  for (const l of LADDERS) {
    const v = l.value(c);
    for (const n of l.steps) if (v >= n && !have.has(key(l, n))) {
      have.add(key(l, n));
      fresh.push(l.label(n));
    }
  }
  c.milestones = [...have];
  return fresh;
}

/** Old saves: everything already reached counts, without a flood of callouts. */
export function seedMilestones(c: Career) {
  if (c.milestones === undefined) {
    c.milestones = [];
    checkMilestones(c);
  }
}

export interface Chase {
  label: string;
  now: number;
  target: number;
}

/** The next step on each ladder, closest first. */
export function nextMilestones(c: Career, n = 3): Chase[] {
  const have = new Set(c.milestones ?? []);
  const out: Chase[] = [];
  for (const l of LADDERS) {
    if (l.nfl && c.stage !== 'nfl' && c.stage !== 'retired') continue;
    const next = l.steps.find((s) => !have.has(key(l, s)));
    if (next === undefined) continue;
    out.push({ label: l.label(next), now: Math.min(l.value(c), next), target: next });
  }
  return out.sort((a, b) => b.now / b.target - a.now / a.target).slice(0, n);
}

export const milestonePoints = () => CONFIG.career.points.milestone;
