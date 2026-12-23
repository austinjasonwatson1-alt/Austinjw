// A living league: every team has a named kicker with his own season. Awards are races
// against them, not fixed thresholds. No UI code.

import { CONFIG, type LevelKey } from '../config';
import { Rng } from '../sim/rng';
import { AFC, COLLEGES, FIRST, LAST, MASCOTS, NFL_TEAMS, TOWNS } from './data';
import { autoMakeProb, evenSkills, overall, stageLevel } from './progression';
import { readSettings } from './story';
import type { Career, KickLog } from './types';

export interface LeagueKicker {
  id: string;
  name: string;
  team: string;
  short: string;
  primary: string;
  conf: string; // AFC/NFC, college conference, or "State"
  overall: number;
  year: number; // college class 1-4 (0 elsewhere)
  fgm: number;
  fga: number;
  xpm: number;
  xpa: number;
  long: number;
  me: boolean;
  rival: boolean; // the high school rival who follows your career
}

export interface League {
  level: LevelKey;
  title: string;
  kickers: LeagueKicker[];
}

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** A team's kicker is the same man for about four seasons, then someone new takes over. */
function teamKicker(seed: number, team: string, year: number, mean: number, sd: number): { name: string; overall: number; year: number } {
  const offset = hash(team) % 4;
  const era = Math.floor((year + offset) / 4);
  const r = new Rng(hash(`${seed}|${team}|${era}`));
  const name = `${r.pick(FIRST)} ${r.pick(LAST)}`;
  const base = mean + r.normal() * sd;
  const yearsIn = (year + offset) % 4;
  return { name, overall: Math.round(Math.max(30, Math.min(95, base + yearsIn * 1.5))), year: yearsIn + 1 };
}

function poisson(rng: Rng, mean: number): number {
  const limit = Math.exp(-mean);
  let n = 0;
  let p = rng.next();
  while (p > limit) {
    n++;
    p *= rng.next();
  }
  return n;
}

const blank = { fgm: 0, fga: 0, xpm: 0, xpa: 0, long: 0, me: false, rival: false };

export function buildLeague(c: Career): League | null {
  const lvl = stageLevel(c.stage);
  if (!['hs', 'college', 'nfl'].includes(c.stage)) return null;
  const L = CONFIG.career.league;
  const kickers: LeagueKicker[] = [];
  const add = (team: { name: string; short: string; primary: string }, conf: string, mean: number) => {
    const k = teamKicker(c.seed, team.name, c.year, mean, L.overallSd);
    kickers.push({ ...blank, id: team.name, name: k.name, team: team.name, short: team.short, primary: team.primary, conf, overall: k.overall, year: lvl === 'college' ? k.year : 0 });
  };
  if (lvl === 'nfl') {
    for (const t of NFL_TEAMS) add(t, AFC.has(t.short) ? 'AFC' : 'NFC', L.mean.nfl);
  } else if (lvl === 'college') {
    for (const t of COLLEGES) add(t, t.conference, L.mean[t.tier]);
  } else {
    const seen = new Set<string>();
    for (const row of c.standings?.rows ?? []) {
      if (seen.has(row.name)) continue;
      seen.add(row.name);
      add(row, 'State', L.mean.hs);
    }
    const r = new Rng(hash(`${c.seed}|state|${c.year}`));
    for (let i = 0; i < 18; i++) {
      const town = r.pick(TOWNS);
      const name = `${town} ${r.pick(MASCOTS)}`;
      if (seen.has(name)) continue;
      seen.add(name);
      add({ name, short: town.slice(0, 4).toUpperCase(), primary: '#3a4a6b' }, 'State', L.mean.hs);
    }
  }
  const league: League = { level: lvl, title: lvl === 'nfl' ? 'NFL kickers' : lvl === 'college' ? 'College kickers' : 'Kickers in the state', kickers };
  // The rival who follows you sits at his team.
  if (c.nemesis?.team) {
    const row = kickers.find((k) => k.team === c.nemesis!.team);
    if (row && row.team !== c.team?.name) Object.assign(row, { name: c.nemesis.name, overall: c.nemesis.overall, rival: true });
  }
  syncMyTeam(c, league);
  return league;
}

/** Make sure my team's rows are right: me when I'm on the roster, plus the other kicker when he's the starter. */
export function syncMyTeam(c: Career, lg: League) {
  const team = c.team;
  lg.kickers = lg.kickers.filter((k) => !k.me || (team && c.role !== 'unsigned'));
  if (!team || c.role === 'unsigned') return;
  let me = lg.kickers.find((k) => k.me);
  const teamRow = lg.kickers.find((k) => k.team === team.name && !k.me);
  const conf = lg.level === 'nfl' ? (AFC.has(team.short) ? 'AFC' : 'NFC') : lg.level === 'college' ? team.conference ?? 'Independent' : 'State';
  if (!me) {
    me = { ...blank, id: 'me', name: c.kicker.name, team: team.name, short: team.short, primary: team.primary, conf, overall: overall(c.skills), year: lg.level === 'college' ? c.seasonNo : 0, me: true };
    lg.kickers.push(me);
  }
  Object.assign(me, { team: team.name, short: team.short, primary: team.primary, conf, overall: overall(c.skills) });
  if (c.role === 'starter') {
    // The other kicker on my team stops kicking; keep what he already did if he started games.
    if (teamRow && teamRow.fga + teamRow.xpa === 0) lg.kickers = lg.kickers.filter((k) => k !== teamRow);
  } else if (c.rival) {
    if (teamRow) Object.assign(teamRow, { name: c.rival.name, overall: c.rival.overall, rival: c.nemesis?.name === c.rival.name });
    else lg.kickers.push({ ...blank, id: team.name, name: c.rival.name, team: team.name, short: team.short, primary: team.primary, conf, overall: c.rival.overall, year: 0, rival: c.nemesis?.name === c.rival.name });
  }
}

/** One regular-season week for everyone else, plus my own kicks from this game. */
export function advanceLeague(c: Career, lg: League, rng: Rng, myKicks: KickLog[], rivalKicks: KickLog[]) {
  const L = CONFIG.career.league;
  const lvl = lg.level;
  // Difficulty changes how good the competition is, not just your meters.
  const edge = CONFIG.difficulty[readSettings().difficulty].league;
  const scale = Math.min(0.995, L.makeScale[lvl] * (1 + edge * 0.006));
  const xpDist = CONFIG.levels[lvl].xpDistanceYd;
  const tally = (k: LeagueKicker, kicks: KickLog[]) => {
    for (const x of kicks) {
      if (x.xp) {
        k.xpa++;
        if (x.made) k.xpm++;
      } else {
        k.fga++;
        if (x.made) {
          k.fgm++;
          k.long = Math.max(k.long, x.d);
        }
      }
    }
  };
  for (const k of lg.kickers) {
    if (k.me) {
      tally(k, myKicks);
      k.overall = overall(c.skills);
      continue;
    }
    if (c.team && k.team === c.team.name) {
      // My teammate only kicks when he is the starter.
      if (c.role === 'backup') tally(k, rivalKicks);
      continue;
    }
    const s = evenSkills(Math.max(40, Math.min(99, k.overall + edge)));
    const n = Math.min(6, poisson(rng, L.fgaPerGame[lvl]));
    for (let i = 0; i < n; i++) {
      const d = Math.round(19 + (L.maxTry[lvl] - 19) * Math.pow(rng.next(), 1.1));
      k.fga++;
      if (rng.next() < autoMakeProb(s, d, 'clear', 5, 0.15) * scale) {
        k.fgm++;
        k.long = Math.max(k.long, d);
      }
    }
    const x = poisson(rng, L.xpPerGame[lvl]);
    for (let i = 0; i < x; i++) {
      k.xpa++;
      if (rng.next() < autoMakeProb(s, xpDist, 'clear', 5, 0.05)) k.xpm++;
    }
  }
}

export const pct = (k: LeagueKicker) => (k.fga ? k.fgm / k.fga : 0);
export const points = (k: LeagueKicker) => k.fgm * 3 + k.xpm;

/** What award voters see: makes weighted by accuracy, with a little credit for a big leg. */
export function awardScore(k: LeagueKicker, level: LevelKey): number {
  const min = CONFIG.career.league.minAttempts[level];
  const s = k.fgm * 3 * Math.pow(pct(k), CONFIG.career.league.voterAccuracy) + Math.max(0, k.long - 45) * 0.6;
  return k.fga >= min ? s : s * 0.3;
}

export function ranked(lg: League, pool?: (k: LeagueKicker) => boolean): LeagueKicker[] {
  return lg.kickers.filter(pool ?? (() => true)).sort((a, b) => awardScore(b, lg.level) - awardScore(a, lg.level));
}

export interface AwardRace {
  award: string;
  pool: string;
  spots: number;
  rank: number; // my rank, 0 if I'm not in the pool
  leaders: LeagueKicker[];
}

/** The award races I'm in right now. */
export function awardRaces(c: Career): AwardRace[] {
  const lg = c.league;
  const me = lg?.kickers.find((k) => k.me);
  if (!lg || !me) return [];
  const A = CONFIG.career.league.awards;
  const race = (award: string, pool: string, spots: number, filter?: (k: LeagueKicker) => boolean): AwardRace => {
    const r = ranked(lg, filter);
    return { award, pool, spots, rank: r.findIndex((k) => k.me) + 1, leaders: r.slice(0, 5) };
  };
  if (lg.level === 'hs') return [race('All-State', 'the state', A.allState)];
  if (lg.level === 'college') {
    return [
      race(`All-${me.conf}`, me.conf, A.allConference, (k) => k.conf === me.conf),
      race('All-American', 'the nation', A.allAmerican),
      race('National Kicker of the Year', 'the nation', 1),
    ];
  }
  return [race('Pro Bowl', `the ${me.conf}`, A.proBowl, (k) => k.conf === me.conf), race('First-team All-Pro', 'the league', 1), race('Second-team All-Pro', 'the league', 2)];
}

/** Honors won at the end of the season. */
export function seasonAwards(c: Career): string[] {
  const out: string[] = [];
  for (const r of awardRaces(c)) {
    if (r.rank === 0) continue;
    if (r.award === 'Second-team All-Pro') {
      if (r.rank === 2) out.push(r.award);
    } else if (r.rank <= r.spots) out.push(r.award);
  }
  return out;
}

export interface BoardRow {
  k: LeagueKicker;
  grade: number;
}

/** College draft board: the draft-eligible kickers (juniors and seniors), best first. */
export function draftBoard(c: Career): BoardRow[] {
  const lg = c.league;
  if (!lg || lg.level !== 'college') return [];
  return lg.kickers
    .filter((k) => k.year >= 3)
    .map((k) => ({ k, grade: k.overall * 0.5 + pct(k) * 20 + Math.max(0, k.long - 40) * 0.6 }))
    .sort((a, b) => b.grade - a.grade);
}
