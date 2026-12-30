import { describe, expect, it } from 'vitest';
import { acceptDraft, applyGame, careerAt, choosePrep, closeReview, currentGame, decide, gameInput, levelCost, newCareer, ovr, simWeek, skillCap, SKILL_INFO, spend } from '../src/rb/career';
import { RbGame } from '../src/rb/game';
import { autoRun, NO_INPUT, PLAYS, RunPlay, type RunSetup } from '../src/rb/run';
import { fromCode, toCode } from '../src/rb/store';
import type { RbCareer } from '../src/rb/types';

const even = (r: number) => ({ speed: r, agility: r, power: r, vision: r, security: r });
const setup = (i: number, r = 78, more: Partial<RunSetup> = {}): RunSetup => ({ level: 'nfl', play: PLAYS[i % 5].id, side: i % 2 ? 1 : -1, yardsToGoal: 70, toGo: 10, startX: 0, skills: even(r), line: 77, def: 78, difficulty: 'normal', seed: i * 7919 + 3, ...more });
const mean = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => f(i)).reduce((a, b) => a + b, 0) / n;
const start = (seed = 77) => newCareer(1, { name: 'Austin Watson', number: '22', hometown: 'Here', school: 'Lakeview High' }, seed);

/** Sim until test() says stop, making every decision the plain way. */
function advance(c: RbCareer, stop: (c: RbCareer) => boolean, max = 420): RbCareer {
  for (let i = 0; i < max && !stop(c); i++) {
    const p = c.pending;
    for (const s of SKILL_INFO) while (c.points >= levelCost(c.skills[s.key]) && c.skills[s.key] < skillCap(c, s.key)) c = spend(c, s.key);
    if (p?.kind === 'review') c = closeReview(c);
    else if (p?.kind === 'draft') c = acceptDraft(c);
    else if (p?.kind === 'offers') c = p.declare ? decide(c, 'declare') : p.stay && c.age < 32 ? decide(c, 'stay') : p.offers.length && c.age < 32 ? decide(c, 0) : decide(c, 'retire');
    else c = simWeek(c).career;
  }
  return c;
}

describe('one carry', () => {
  it('is the same every time for the same seed and inputs', () => {
    expect(autoRun(setup(4), 0.6)).toEqual(autoRun(setup(4), 0.6));
  });

  it('always ends, inside the field, with yards that fit the spot', () => {
    for (let i = 0; i < 150; i++) {
      const ytg = 1 + ((i * 37) % 99);
      const r = autoRun(setup(i, 40 + (i % 60), { yardsToGoal: ytg, toGo: Math.min(10, ytg) }), 0.5);
      expect(r.yards).toBeLessThanOrEqual(ytg);
      expect(r.yards).toBeGreaterThanOrEqual(ytg - 100);
      expect(r.end === 'td').toBe(r.yards === ytg);
      expect(r.seconds).toBeLessThanOrEqual(16.1);
    }
  });

  it('averages like real football, and better backs do better', () => {
    const avg = mean(300, (i) => autoRun(setup(i), 0.6).yards);
    expect(avg).toBeGreaterThan(3.5);
    expect(avg).toBeLessThan(7.5);
    expect(mean(300, (i) => autoRun(setup(i, 95), 0.6).yards)).toBeGreaterThan(avg + 1);
    expect(mean(300, (i) => autoRun(setup(i, 55), 0.6).yards)).toBeLessThan(avg - 1);
  });

  it('is easier on Easy and harder on Hard', () => {
    const at = (difficulty: 'easy' | 'hard') => mean(250, (i) => autoRun(setup(i, 78, { difficulty }), 0.6).yards);
    expect(at('easy')).toBeGreaterThan(at('hard') + 1.5);
  });

  it('answers the stick: hold right and he goes right', () => {
    const go = (steer: number) => {
      const p = new RunPlay(setup(2, 80, { play: 'inside', side: 1 }));
      for (let i = 0; i < 75 && !p.result; i++) p.step({ ...NO_INPUT, steer });
      return p.x;
    };
    expect(go(1)).toBeGreaterThan(go(-1) + 6);
  });
});

describe('a game', () => {
  it('finishes with a winner and stats that add up, with or without the player', () => {
    const c = start();
    for (let seed = 0; seed < 12; seed++) {
      const g = new RbGame({ ...gameInput(c, 'normal', 'key'), seed });
      let mine = 0;
      let yards = 0;
      for (let i = 0; i < 1500 && !g.over; i++) {
        const s = g.step();
        if (s.kind !== 'carry') continue;
        mine++;
        expect(s.plays).toHaveLength(3);
        expect(s.spot.toGo).toBeLessThanOrEqual(s.spot.yardsToGoal);
        const y = Math.min(3, s.spot.yardsToGoal);
        yards += y;
        g.answer({ yards: y, end: y === s.spot.yardsToGoal ? 'td' : 'tackle', fumble: false, broken: 0, fooled: 0, seconds: 2 });
      }
      const r = g.result();
      expect(g.over).toBe(true);
      expect(r.us).not.toBe(r.them);
      expect(r.me.car).toBeGreaterThanOrEqual(mine);
      expect(mine).toBeLessThanOrEqual(13);
      expect(yards).toBeGreaterThanOrEqual(0);
    }
  });

  it('gives a hurt back no carries', () => {
    const g = new RbGame({ ...gameInput(start(), 'normal', 'every'), out: true });
    const r = g.finish();
    expect(r.me.car).toBe(0);
    expect(r.me.g).toBe(0);
  });
});

describe('the career', () => {
  it('goes from high school to the NFL to retirement', { timeout: 40000 }, () => {
    const hs = start();
    expect(hs.stage).toBe('hs');
    expect(ovr(hs.skills)).toBeLessThan(52);
    const col = advance(hs, (c) => c.stage === 'college');
    expect(col.past).toHaveLength(2);
    expect(col.schedule).toHaveLength(12);
    const nfl = advance(col, (c) => c.stage === 'nfl' && !c.pending);
    expect(nfl.contract!.years).toBeGreaterThan(0);
    expect(nfl.schedule).toHaveLength(17);
    const done = advance(nfl, (c) => c.stage === 'retired');
    expect(done.stage).toBe('retired');
    expect(typeof done.hof).toBe('boolean');
    expect(careerAt(done, 'nfl').yds).toBeGreaterThan(3000);
    // Every season's line equals the games that made it, so no carry is lost or counted twice.
    expect(done.past.reduce((a, s) => a + s.yds, 0)).toBe(careerAt(done, 'nfl').yds + careerAt(done, 'college').yds + careerAt(done, 'hs').yds);
  });

  it('does not touch the career it is given', () => {
    const c = start();
    const before = JSON.stringify(c);
    choosePrep(c, 'reps');
    simWeek(c);
    expect(JSON.stringify(c)).toBe(before);
  });

  it('lets you pick one kind of work a week', () => {
    const c = choosePrep(start(), 'reps');
    expect(choosePrep(c, 'rest')).toBe(c);
    expect(simWeek(c).career.prep).toBeNull();
  });

  it('counts a record once when it falls', () => {
    const c = start();
    const g = currentGame(c)!;
    const big = { us: 40, them: 7, ot: false, out: false, me: { g: 1, car: 20, yds: 260, td: 4, fum: 0, long: 70, broken: 5, hundred: 1 } };
    const a = applyGame(c, big);
    expect(g).toBeTruthy();
    expect(a.news.records.some((r) => r.includes('game, 260'))).toBe(true);
    const b = applyGame(a.career, { ...big, me: { ...big.me, yds: 250 } });
    expect(b.news.records.some((r) => r.includes('yards, game'))).toBe(false);
  });

  it('round-trips through a save code, and turns away anything else', () => {
    const c = start();
    expect(fromCode(toCode(c))).toEqual(c);
    expect(fromCode('RTN1:abcd')).toBeNull();
    expect(fromCode('hello')).toBeNull();
  });

  it('ages legs but not eyes', () => {
    const c = { ...start(), age: 33 };
    expect(skillCap(c, 'speed')).toBeLessThan(90);
    expect(skillCap(c, 'vision')).toBe(99);
  });
});
