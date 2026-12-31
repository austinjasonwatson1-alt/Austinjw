// The back half of an NFL career: nagging injuries, the kicker they draft to replace you, the
// farewell tour, and the Pro Bowl skills contest. Pure functions over the career; no UI code.

import { CONFIG } from '../config';
import { Rng } from '../sim/rng';
import { autoMakeProb, evenSkills, overall } from './progression';
import type { Career, Rival } from './types';

const L = () => CONFIG.career.late;

export interface Hurt {
  what: string; // reads after "with": "a tight hip flexor"
  level: 1 | 2; // 2 = made worse by kicking on it
  weeks: number; // games until it heals if you keep kicking; rest heals twice as fast
  play: boolean; // kicking through it
  out: boolean; // the doctors decide: no kicking
}

export interface Heir {
  name: string;
  overall: number;
  drafted: number; // year
  bond: 'mentor' | 'compete' | null; // null = you haven't said yet
}

export interface Farewell {
  year: number; // the season it covers
  broken?: boolean; // you changed your mind
}

const WHAT = ['a tight hip flexor', 'a sore plant knee', 'a strained quad', 'a tweaked groin', 'a bruised kicking foot'];

// ---------------------------------------------------------------------------
// Injuries

export function hurtChance(c: Career): number {
  if (c.stage !== 'nfl') return 0;
  const H = L().hurt;
  return (H.base + Math.max(0, c.age - H.fromAge) * H.perYear) * (c.staff?.trainer ? H.trainerMult : 1);
}

/** Resting this week: someone else kicks. */
export const sitting = (c: Career) => c.role === 'starter' && !!c.hurt && (c.hurt.out || !c.hurt.play);

/** Rating points an injury costs while you kick on it. */
export function hurtHit(c: Career): { power: number; accuracy: number } {
  const n = c.hurt ? c.hurt.level : 0;
  return { power: L().hurt.power * n, accuracy: L().hurt.accuracy * n };
}

/** Who kicks while you rest: the young kicker if there is one, or someone off the street. */
export function fillIn(c: Career): Rival {
  if (c.heir) return { name: c.heir.name, overall: c.heir.overall };
  const rng = new Rng((c.seed ^ (c.year * 7919)) >>> 0);
  const S = L().streetKicker;
  return { name: 'The fill-in', overall: rng.int(S[0], S[1]) };
}

export function setPlay(c: Career, play: boolean): Career {
  return c.hurt && !c.hurt.out ? { ...c, hurt: { ...c.hurt, play } } : c;
}

/** After a game: heal, get worse, or pick up something new. Returns notes for the postgame. */
export function afterGameHealth(c: Career, rng: Rng, sat: boolean, fillInKicks: boolean[]): string[] {
  const H = L().hurt;
  const notes: string[] = [];
  if (c.role !== 'starter') {
    c.hurt = null;
    return notes;
  }
  if (c.hurt) {
    const h = { ...c.hurt };
    c.hurt = h;
    if (sat) {
      h.weeks -= 2;
      const who = fillIn(c).name;
      if (fillInKicks.length >= 2 && fillInKicks.every(Boolean)) {
        c.trust = Math.max(0, c.trust + H.fillInPerfect);
        notes.push(`${who} went ${fillInKicks.length} for ${fillInKicks.length} in your place. The coach noticed.`);
      } else if (fillInKicks.some((m) => !m)) {
        c.trust = Math.min(100, c.trust + H.fillInMissed);
        notes.push(`${who} missed in your place. The coach wants you back.`);
      }
    } else if (rng.next() < H.worsen) {
      if (h.level === 1) {
        h.level = 2;
        h.weeks += 2;
        notes.push(`Kicking on ${h.what} made it worse. It costs you more now.`);
      } else {
        h.out = true;
        h.play = false;
        h.weeks = H.outWeeks * 2;
        notes.push(`The doctors shut you down with ${h.what}: out ${H.outWeeks} games.`);
      }
    } else h.weeks -= 1;
    if (h.weeks <= 0) {
      c.hurt = null;
      notes.push(`You're healthy again.`);
    }
    return notes;
  }
  if (rng.next() < hurtChance(c)) {
    c.hurt = { what: rng.pick(WHAT), level: 1, weeks: rng.int(H.weeks[0], H.weeks[1]), play: true, out: false };
    notes.push(`You came out of this one with ${c.hurt.what}. Kick through it or rest: your call on the Home tab.`);
  }
  return notes;
}

// ---------------------------------------------------------------------------
// The heir

/** At the start of an NFL season: maybe the team drafts your replacement. */
export function maybeDraftHeir(c: Career, rng: Rng, name: string): string | null {
  const H = L().heir;
  if (c.stage !== 'nfl' || c.role !== 'starter' || c.rival || c.heir || !c.team || c.age < H.fromAge || onFarewell(c)) return null;
  if (c.heirSince !== undefined && c.year - c.heirSince < H.cooldown) return null;
  if (rng.next() >= H.chance + (c.age - H.fromAge) * H.perYear) return null;
  c.heir = { name, overall: rng.int(H.overall[0], H.overall[1]), drafted: c.year, bond: null };
  c.heirSince = c.year;
  return `The ${c.team.name} spend a draft pick on a kicker: ${name}, rated ${c.heir.overall}.`;
}

export function growHeir(c: Career, rng: Rng) {
  if (!c.heir) return;
  const H = L().heir;
  const by = rng.int(H.growth[0], H.growth[1]) + (c.heir.bond === 'mentor' ? H.mentorGrowth : 0);
  c.heir = { ...c.heir, overall: Math.min(H.cap, c.heir.overall + by) };
}

/** Good enough that the team opens the job up. Coaches knock a little off an old leg. */
export const heirReady = (c: Career) => !!c.heir && c.heir.overall >= overall(c.skills) - L().heir.readyWithin - Math.max(0, c.age - L().heir.ageFrom) * L().heir.agePerYear;

export function chooseBond(c0: Career, bond: 'mentor' | 'compete'): Career {
  if (!c0.heir || c0.heir.bond) return c0;
  const c = { ...c0, heir: { ...c0.heir, bond }, news: [...c0.news] };
  if (bond === 'mentor') {
    c.trust = Math.min(100, c.trust + L().heir.mentorTrust);
    c.news.unshift(`${c.kicker.name} starts teaching ${c.heir.name} the job.`);
  } else c.news.unshift(`${c.kicker.name} to ${c.heir.name}: come and take it.`);
  return c;
}

// ---------------------------------------------------------------------------
// The spring decision and the farewell tour

/** Old enough that coming back is a real question. */
export const springQuestion = (c: Career) => c.stage === 'nfl' && c.pending?.kind === 'offseason' && c.age >= L().springAge && c.springYear !== c.year;

export const onFarewell = (c: Career) => !!c.farewell && !c.farewell.broken && c.farewell.year === c.year;
/** The farewell season has been played. */
export const farewellOver = (c: Career) => c.pending?.kind === 'offseason' && onFarewell(c);
export const canAnnounceFarewell = (c: Career) => !c.farewell && c.role === 'starter' && !!c.team;

export function comeBack(c: Career): Career {
  return { ...c, springYear: c.year };
}

export function announceFarewell(c0: Career): Career {
  if (!canAnnounceFarewell(c0)) return c0;
  const c = { ...c0, springYear: c0.year, farewell: { year: c0.year + 1 }, news: [...c0.news] };
  c.trust = Math.min(100, c.trust + L().farewell.trust);
  c.news.unshift(`${c.kicker.name} announces a farewell season with the ${c.team!.name}.`);
  return c;
}

export function breakFarewell(c0: Career): Career {
  if (!c0.farewell) return c0;
  const c = { ...c0, springYear: c0.year, farewell: { ...c0.farewell, broken: true }, news: [...c0.news] };
  c.trust = Math.max(0, c.trust - L().farewell.breakTrust);
  c.news.unshift(`${c.kicker.name} changes course: not done after all.`);
  return c;
}

// ---------------------------------------------------------------------------
// Pro Bowl skills contest

export const contestKicks = () => L().contest.kicks;

/** You made the Pro Bowl this season and haven't kicked in the contest yet. */
export function contestOpen(c: Career): boolean {
  const last = c.history[c.history.length - 1];
  return c.stage === 'nfl' && c.pending?.kind === 'offseason' && !!last && last.year === c.year && last.honors.some((h) => /Pro Bowl|All-Pro/.test(h)) && c.contestYear !== c.year;
}

/** The kicker across from you: your old rival when in the league, or the best of the rest. */
export function contestRival(c: Career): Rival {
  if (c.nemesis?.team && c.nemesis.note.startsWith('kicks for the')) return { name: c.nemesis.name, overall: Math.max(c.nemesis.overall, L().contest.rivalFloor) };
  const best = (c.league?.kickers ?? []).filter((k) => !k.me && k.team !== c.team?.name).sort((a, b) => b.overall - a.overall)[0];
  return best ? { name: best.name, overall: Math.max(best.overall, L().contest.rivalFloor) } : { name: 'Opposing kicker', overall: L().contest.rivalFloor };
}

export function contestRivalResults(c: Career, r: Rival): boolean[] {
  const rng = new Rng((c.seed ^ (c.year * 6007)) >>> 0);
  return contestKicks().map((d) => rng.next() < autoMakeProb(evenSkills(r.overall), d, 'clear', 0, 0));
}

export const yards = (makes: boolean[]) => makes.reduce((a, m, i) => a + (m ? contestKicks()[i] ?? 0 : 0), 0);

export function resolveContest(c0: Career, mine: boolean[], theirs: boolean[]): Career {
  const c = { ...c0, contestYear: c0.year, news: [...c0.news], honors: [...c0.honors] };
  const a = yards(mine);
  const b = yards(theirs);
  if (a >= b && a > 0) {
    c.points += L().contest.points;
    c.honors.push(`${c.year} Skills contest winner`);
    c.news.unshift(`${c.kicker.name} wins the all-star kicking contest, ${a} yards to ${b}.`);
  } else c.news.unshift(`${contestRival(c).name} wins the all-star kicking contest, ${b} yards to ${a}.`);
  return c;
}
