// Challenge modes: the daily kick, the distance ladder and head-to-head.
// Pure functions plus a little local storage for best scores. No UI here.

import { CONFIG } from '../config';
import type { Hash, KickSetup, KickerRatings } from '../kick/physics';
import { Rng } from '../sim/rng';

const X = () => CONFIG.challenges;
const HASHES: Hash[] = ['L', 'M', 'R'];
const DIRS = [0, 45, 90, 135, 180, 225, 270, 315];

/** A kicker you can take into a challenge: the practice kicker or one of your careers. */
export interface ChallengeKicker {
  id: string; // 'practice' or 'slot-2'
  name: string;
  number: string;
  leftFoot: boolean;
  ratings: KickerRatings;
  team: string; // where they kick now
  accent: string;
}

/** A spot for one kick. */
export interface Spot {
  setup: KickSetup;
  pressure: number;
  seed: number;
}

/** Stable 32-bit hash of a string (FNV-1a). */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Today's date as YYYY-MM-DD in the player's own time zone. */
export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function spot(rng: Rng, distanceYd: number, maxWind: number, pressure: number): Spot {
  const calm = rng.next() < 0.15;
  return {
    setup: {
      level: X().level,
      distanceYd: Math.round(distanceYd),
      hash: rng.pick(HASHES),
      windMph: calm ? 0 : Math.round(rng.next() ** 1.3 * maxWind),
      windToDeg: rng.pick(DIRS),
      weather: 'clear',
    },
    pressure,
    seed: Math.floor(rng.next() * 2 ** 30),
  };
}

// ---------------------------------------------------------------------------
// Daily kick: everyone gets the same ten kicks on the same day.

export function dailySpots(date: string): Spot[] {
  const D = X().daily;
  const rng = new Rng(hashString(`daily:${date}`));
  return Array.from({ length: D.kicks }, (_, i) => {
    const f = i / (D.kicks - 1);
    const d = D.distanceYd[0] + (D.distanceYd[1] - D.distanceYd[0]) * f + rng.int(-2, 2);
    return spot(rng, d, D.maxWindMph, 0.1 + 0.45 * f);
  });
}

export interface DailyKick {
  d: number;
  made: boolean;
  pure: boolean;
}

/** Points for a round: yards plus a bonus for each make, pure contact, and a bonus that grows with each make in a row. */
export function dailyScore(kicks: DailyKick[]): number {
  const D = X().daily;
  let s = 0;
  let run = 0;
  for (const k of kicks) {
    if (!k.made) {
      run = 0;
      continue;
    }
    s += k.d + D.makeBonus + (k.pure ? D.pureBonus : 0) + Math.min(run, D.streakCap) * D.streakBonus;
    run++;
  }
  return s;
}

/** A spoiler-free line to share: date, score and a row of makes and misses. */
export function dailyShare(date: string, kicks: DailyKick[]): string {
  const row = kicks.map((k) => (k.made ? '🟩' : '🟥')).join('');
  return `Road to the NFL · Daily kick ${date}\n${dailyScore(kicks)} points · ${kicks.filter((k) => k.made).length}/${kicks.length}\n${row}`;
}

// ---------------------------------------------------------------------------
// Distance ladder: 40 yards, back 3 every make, one miss ends it.

export function ladderSpot(runSeed: number, rung: number): Spot {
  const L = X().ladder;
  const rng = new Rng(hashString(`ladder:${runSeed}:${rung}`));
  return spot(rng, L.startYd + rung * L.stepYd, L.maxWindMph, Math.min(0.85, rung * L.pressurePerRung));
}

// ---------------------------------------------------------------------------
// Head-to-head: same spots for both players, five rounds, then sudden death.

export function h2hSpot(matchSeed: number, round: number): Spot {
  const H = X().h2h;
  const rng = new Rng(hashString(`h2h:${matchSeed}:${round}`));
  const regular = round < H.rounds;
  const d = regular
    ? H.distanceYd[0] + ((H.distanceYd[1] - H.distanceYd[0]) * round) / (H.rounds - 1) + rng.int(-2, 2)
    : H.distanceYd[1] + (round - H.rounds + 1) * H.suddenDeathStepYd;
  return spot(rng, d, H.maxWindMph, regular ? 0.15 + 0.08 * round : 0.7);
}

export interface H2HState {
  round: number; // 0-based
  turn: 0 | 1; // who kicks next
  makes: [boolean[], boolean[]];
}

export const newMatch = (): H2HState => ({ round: 0, turn: 0, makes: [[], []] });

/** Record one kick and move to the next turn. */
export function h2hKick(s: H2HState, made: boolean): H2HState {
  const makes: [boolean[], boolean[]] = [[...s.makes[0]], [...s.makes[1]]];
  makes[s.turn].push(made);
  return s.turn === 0 ? { round: s.round, turn: 1, makes } : { round: s.round + 1, turn: 0, makes };
}

const count = (m: boolean[]) => m.filter(Boolean).length;

/**
 * The winner (0 or 1), or null while it is still going.
 * Regulation ends early when one player can no longer be caught; after that each
 * sudden-death round is decided once both have kicked.
 */
export function h2hWinner(s: H2HState): 0 | 1 | null {
  const R = X().h2h.rounds;
  const [a, b] = s.makes;
  const aReg = count(a.slice(0, R));
  const bReg = count(b.slice(0, R));
  // Regulation: over as soon as one player cannot be caught.
  if (aReg > bReg + Math.max(0, R - b.length)) return 0;
  if (bReg > aReg + Math.max(0, R - a.length)) return 1;
  if (a.length < R || b.length < R) return null;
  // Tied after regulation: sudden death, decided once both have kicked in a round.
  for (let r = R; r < Math.min(a.length, b.length); r++) {
    if (a[r] && !b[r]) return 0;
    if (b[r] && !a[r]) return 1;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Best scores, kept in this browser.

const BEST = 'rtn.challenges';

export interface ChallengeBests {
  daily: Record<string, number>; // date → best score
  dailyKicks: Record<string, DailyKick[]>; // date → the best round's kicks
  ladder: { rungs: number; long: number; name: string; date: string } | null;
  h2h: Record<string, number>; // name → wins
}

const blank = (): ChallengeBests => ({ daily: {}, dailyKicks: {}, ladder: null, h2h: {} });

export function readBests(): ChallengeBests {
  try {
    return { ...blank(), ...(JSON.parse(localStorage.getItem(BEST) ?? '{}') as Partial<ChallengeBests>) };
  } catch {
    return blank();
  }
}

function writeBests(b: ChallengeBests) {
  try {
    // Keep the last 60 days of daily scores.
    const days = Object.keys(b.daily).sort().slice(-60);
    b.daily = Object.fromEntries(days.map((d) => [d, b.daily[d]]));
    b.dailyKicks = Object.fromEntries(days.filter((d) => b.dailyKicks[d]).map((d) => [d, b.dailyKicks[d]]));
    localStorage.setItem(BEST, JSON.stringify(b));
  } catch {
    /* storage blocked */
  }
}

/** Save a daily round. Returns true when it beats the day's best. */
export function saveDaily(date: string, kicks: DailyKick[]): boolean {
  const b = readBests();
  const score = dailyScore(kicks);
  const better = b.daily[date] === undefined || score > b.daily[date];
  if (better) {
    b.daily[date] = score;
    b.dailyKicks[date] = kicks;
    writeBests(b);
  }
  return better;
}

/** Days in a row with a daily round played, ending today (or yesterday if today is not played yet). */
export function dailyStreak(b: ChallengeBests, today = new Date()): number {
  const d = new Date(today);
  if (b.daily[todayKey(d)] === undefined) d.setDate(d.getDate() - 1);
  let n = 0;
  while (b.daily[todayKey(d)] !== undefined) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Save a ladder run. Returns true for a new best. */
export function saveLadder(rungs: number, long: number, name: string): boolean {
  const b = readBests();
  const better = !b.ladder || rungs > b.ladder.rungs;
  if (better) {
    b.ladder = { rungs, long, name, date: todayKey() };
    writeBests(b);
  }
  return better;
}

export function saveH2HWin(name: string) {
  const b = readBests();
  b.h2h[name] = (b.h2h[name] ?? 0) + 1;
  writeBests(b);
}
