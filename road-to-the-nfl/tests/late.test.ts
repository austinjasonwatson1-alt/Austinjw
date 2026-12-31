import { describe, expect, it } from 'vitest';
import { finishOffseason, gameSetup, newCareer, recordGame, resolveCamp, retire } from '../src/career/career';
import { speech } from '../src/career/ceremony';
import { GameSim } from '../src/career/gamesim';
import { afterGameHealth, announceFarewell, breakFarewell, chooseBond, contestOpen, contestRival, contestRivalResults, farewellOver, heirReady, hurtChance, onFarewell, resolveContest, setPlay, springQuestion } from '../src/career/late';
import { evenSkills } from '../src/career/progression';
import { effectiveSkills } from '../src/career/story';
import { NFL_TEAMS } from '../src/career/data';
import type { Career, SeasonLine } from '../src/career/types';
import { Governor } from '../src/kick/detail';
import { Rng } from '../src/sim/rng';

const line: SeasonLine = { year: 2046, age: 36, stage: 'nfl', label: 'Year 15', team: NFL_TEAMS[0].name, teamShort: NFL_TEAMS[0].short, role: 'starter', games: 17, w: 10, l: 7, fgm: 28, fga: 30, xpm: 30, xpa: 30, long: 55, points: 114, honors: ['Pro Bowl'], postseason: '' };
/** A veteran in the offseason, under contract. */
const vet = (o: Partial<Career> = {}): Career => ({
  ...newCareer(1, { name: 'Test Kicker', hometown: 'A', school: 'B', foot: 'R', number: '3' }, 77),
  stage: 'nfl', level: 'nfl', age: 37, year: 2046, seasonNo: 15, role: 'starter', rival: null, team: { ...NFL_TEAMS[0], strength: 50 }, skills: evenSkills(86), trust: 70,
  contract: { years: 2, salary: 4 }, inSeason: false, season: null, history: [line], pending: { kind: 'offseason', campDone: true }, heirSince: 2046, ...o,
});
const heir = (overall: number, bond: 'mentor' | 'compete' | null = null) => ({ name: 'Young Leg', overall, drafted: 2044, bond });

describe('injuries', () => {
  it('only NFL players get them, and age and a trainer matter', () => {
    expect(hurtChance(vet({ stage: 'college' }))).toBe(0);
    expect(hurtChance(vet({ age: 40 }))).toBeGreaterThan(hurtChance(vet({ age: 30 })));
    expect(hurtChance(vet({ staff: { coach: 0, psych: false, trainer: true } as unknown as Career['staff'] }))).toBeLessThan(hurtChance(vet()));
  });

  it('kicking on one costs range; resting hands your kicks to someone else', () => {
    let c = finishOffseason(vet({ heir: heir(60) }));
    c = { ...c, hurt: { what: 'a strained quad', level: 1, weeks: 4, play: true, out: false } };
    expect(effectiveSkills(c).power).toBeLessThan(effectiveSkills({ ...c, hurt: null }).power);
    expect(gameSetup(c, c.schedule[0]).role).toBe('starter');
    const rest = setPlay(c, false);
    const set = gameSetup(rest, rest.schedule[0]);
    expect(set.role).toBe('backup');
    expect(set.rival?.name).toBe('Young Leg');
    const sim = new GameSim(set);
    sim.simToEnd();
    const after = recordGame(rest, sim).career;
    expect(after.season!.fga).toBe(0);
    expect(after.role).toBe('starter');
    expect(after.hurt?.weeks).toBe(2);
  });

  it('kicking on a bad one can end in the doctors shutting you down, and then you have no say', () => {
    const c = vet({ hurt: { what: 'x', level: 2, weeks: 9, play: true, out: false } });
    const rng = new Rng(3);
    for (let i = 0; i < 100 && !c.hurt?.out; i++) {
      afterGameHealth(c, rng, false, []);
      if (c.hurt) c.hurt.weeks = Math.max(c.hurt.weeks, 6);
    }
    expect(c.hurt?.out).toBe(true);
    expect(setPlay(c, true).hurt?.play).toBe(false);
  });
});

describe('the heir', () => {
  it('opens the job up once good enough', () => {
    expect(heirReady(vet({ heir: heir(60) }))).toBe(false);
    const c = finishOffseason(vet({ heir: heir(88) }));
    expect(c.pending?.kind).toBe('camp');
  });

  it('losing to a rookie you taught keeps you on the team; otherwise you are cut', () => {
    const lose = (bond: 'mentor' | 'compete') => resolveCamp(finishOffseason(vet({ heir: heir(88, bond) })), [false, false, false, false, false], [true, true, true, true, true]);
    expect(lose('mentor').role).toBe('backup');
    expect(lose('mentor').team).not.toBeNull();
    expect(lose('compete').role).toBe('unsigned');
    expect(lose('compete').heir).toBeNull();
  });

  it('an expiring contract becomes a prove-it year, not a goodbye', () => {
    const c = finishOffseason(vet({ heir: heir(88), contract: { years: 0, salary: 4 } }));
    expect(c.pending?.kind).toBe('camp');
    expect(c.contract?.years).toBe(1);
  });

  it('the one you taught shows up in the Hall of Fame speech', () => {
    const c = retire(chooseBond(vet({ heir: heir(80) }), 'mentor'));
    expect(speech(c, 'coach').join(' ')).toContain('Young Leg');
  });
});

describe('spring and the farewell tour', () => {
  it('asks once a year from 35', () => {
    expect(springQuestion(vet())).toBe(true);
    expect(springQuestion(vet({ age: 34 }))).toBe(false);
    expect(springQuestion(vet({ springYear: 2046 }))).toBe(false);
  });

  it('guarantees the job for a year, then ends the career', () => {
    const c = finishOffseason(announceFarewell(vet({ heir: heir(90), contract: { years: 0, salary: 4 } })));
    expect(c.inSeason).toBe(true);
    expect(onFarewell(c)).toBe(true);
    expect(c.role).toBe('starter');
    const done: Career = { ...c, pending: { kind: 'offseason', campDone: true } };
    expect(farewellOver(done)).toBe(true);
    expect(finishOffseason(done).stage).toBe('retired');
    const back = breakFarewell(done);
    expect(farewellOver(back)).toBe(false);
    expect(finishOffseason(back).stage).toBe('nfl');
    expect(announceFarewell(back)).toBe(back); // one goodbye per career
  });
});

describe('Pro Bowl contest', () => {
  it('opens for Pro Bowlers, once, and pays the winner', () => {
    const c = vet();
    expect(contestOpen(c)).toBe(true);
    expect(contestOpen(vet({ history: [{ ...line, honors: [] }] }))).toBe(false);
    const theirs = contestRivalResults(c, contestRival(c));
    expect(contestRivalResults(c, contestRival(c))).toEqual(theirs);
    const won = resolveContest(c, [true, true, true, true, true, true], theirs);
    expect(won.points).toBeGreaterThan(c.points);
    expect(contestOpen(won)).toBe(false);
    expect(resolveContest(c, [false, false, false, false, false, false], theirs).points).toBe(c.points);
  });
});

describe('automatic 3D detail', () => {
  const run = (cost: (tier: number) => number) => {
    const g = new Governor();
    for (let i = 0; i < 2000; i++) g.frame(cost(g.tier));
    return g.tier;
  };
  it('leaves a fast device alone, steps down a slow one as far as needed', () => {
    expect(run(() => 16.7)).toBe(0);
    expect(run((t) => [34, 18, 14][t])).toBe(1);
    expect(run((t) => [90, 50, 33][t])).toBe(2);
  });
  it('gives the detail back when the frame rate is capped by the phone', () => {
    expect(run(() => 33.3)).toBe(0);
  });
});
