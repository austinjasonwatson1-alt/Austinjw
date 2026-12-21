import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { earnMult, topTaper } from '../src/career/business';
import { newCareer } from '../src/career/career';
import { checkMilestones, nextMilestones, seedMilestones } from '../src/career/milestones';
import { evenSkills, softGain } from '../src/career/progression';
import type { Career, SeasonLine } from '../src/career/types';

const profile = { name: 'Austin Watson', hometown: 'Lakeview', school: 'Lakeview High', foot: 'R' as const, number: '3' };
const line = (over: Partial<SeasonLine> = {}): SeasonLine => ({ year: 2030, age: 24, stage: 'nfl', label: 'Year 2', team: 'T', teamShort: 'T', role: 'starter', games: 17, w: 10, l: 7, fgm: 30, fga: 34, xpm: 40, xpa: 40, long: 55, points: 130, honors: [], postseason: '', ...over });
const pro = (over: Partial<Career> = {}): Career => ({ ...newCareer(1, profile, 5), stage: 'nfl', level: 'nfl', inSeason: false, ...over });

describe('the climb near the top', () => {
  it('points come at the full rate until the 80s, then taper', () => {
    expect(topTaper(pro({ skills: evenSkills(70) }))).toBe(1);
    expect(topTaper(pro({ skills: evenSkills(90) }))).toBeLessThan(0.5);
    expect(topTaper(pro({ skills: evenSkills(99) }))).toBe(CONFIG.career.points.topTaper.floor);
    expect(earnMult(pro({ skills: evenSkills(95) }))).toBeLessThan(earnMult(pro({ skills: evenSkills(75) })));
  });

  it('coach trust is slower to earn near 100, and losses are not softened', () => {
    expect(softGain(50, 4)).toBe(4);
    expect(softGain(100, 4)).toBeCloseTo(2);
    expect(softGain(95, -6)).toBe(-6);
  });
});

describe('milestones', () => {
  it('fire once when reached and pay points', () => {
    const c = pro({ history: Array.from({ length: 4 }, () => line()) });
    const fresh = checkMilestones(c);
    expect(fresh).toContain('100 NFL field goals');
    expect(fresh).toContain('A 100-point NFL season');
    expect(checkMilestones(c)).toEqual([]);
  });

  it('old saves count what they already reached without calling it out', () => {
    const c = pro({ history: Array.from({ length: 4 }, () => line()), milestones: undefined });
    seedMilestones(c);
    expect(c.milestones!.length).toBeGreaterThan(0);
    expect(checkMilestones(c)).toEqual([]);
  });

  it('show the closest next steps, and hide NFL ones before the draft', () => {
    const c = pro({ history: [line({ fgm: 90 })] });
    checkMilestones(c);
    const next = nextMilestones(c, 3);
    expect(next[0].label).toBe('100 NFL field goals');
    expect(next[0].now).toBe(90);
    const kid = newCareer(1, profile, 5);
    expect(nextMilestones(kid, 9).every((m) => !/NFL/.test(m.label))).toBe(true);
  });
});

describe('aging and the Hall of Fame', () => {
  it('age sets a ceiling: Power first, then the touch skills; composure never fades', async () => {
    const { skillCap } = await import('../src/career/progression');
    const A = CONFIG.career.ageCap;
    expect(skillCap('power', A.powerFrom)).toBe(99);
    expect(skillCap('power', A.powerFrom + 6)).toBeLessThan(85);
    expect(skillCap('accuracy', A.powerFrom + 1)).toBe(99);
    expect(skillCap('accuracy', A.touchFrom + 6)).toBeLessThan(skillCap('accuracy', A.touchFrom + 2));
    expect(skillCap('composure', 44)).toBe(99);
  });

  it('points cannot buy past the ceiling, and the offseason trims skills down to it', async () => {
    const { afterReview, spendPoint } = await import('../src/career/career');
    const { skillCap } = await import('../src/career/progression');
    const old = pro({ age: 39, points: 500, skills: evenSkills(70) });
    let c = old;
    for (let i = 0; i < 200; i++) c = spendPoint(c, 'power');
    expect(c.skills.power).toBe(skillCap('power', 39));
    const aged = afterReview({ ...pro({ age: 40, skills: evenSkills(99) }), pending: { kind: 'review', line: line(), notes: [] } });
    expect(aged.skills.power).toBeLessThanOrEqual(skillCap('power', 41));
    expect(aged.skills.accuracy).toBeLessThanOrEqual(skillCap('accuracy', 41));
    expect(aged.skills.composure).toBe(99);
  });

  it('the Hall of Fame weighs honors and accuracy, not just a long career', async () => {
    const { hallOfFameVerdict } = await import('../src/career/career');
    const long = pro({ history: Array.from({ length: 20 }, () => line({ fgm: 26, fga: 32, points: 110 })), honors: [] });
    expect(hallOfFameVerdict(long).verdict).toBe('Respected veteran');
    // In the game an All-Pro year is a Pro Bowl year too.
    const honors = Array.from({ length: 12 }, (_, i) => `${2030 + i} Pro Bowl`).concat(Array.from({ length: 6 }, (_, i) => `${2030 + i} First-team All-Pro`));
    const great = pro({ history: Array.from({ length: 14 }, () => line({ fgm: 33, fga: 36, points: 140 })), honors, longest: 62 });
    expect(hallOfFameVerdict(great).verdict).toMatch(/Hall of Famer/);
  });
});

describe('postgame skill points', () => {
  it('Earned counts every bonus, not just the kicks', async () => {
    const { currentGame, gameSetup, recordGame } = await import('../src/career/career');
    const { GameSim } = await import('../src/career/gamesim');
    let c = { ...newCareer(1, profile, 77), pending: null };
    for (let i = 0; i < 12; i++) {
      const g = currentGame(c);
      if (!g) break;
      const s = new GameSim(gameSetup(c, g));
      s.simToEnd();
      const before = c.points;
      const out = recordGame(c, s);
      expect(out.summary.pointsEarned).toBeCloseTo(Math.max(0, out.career.points - before), 5);
      expect(out.summary.pointsEarned).toBeGreaterThanOrEqual(out.summary.kickPoints - 1e-9);
      c = { ...out.career, pending: null };
    }
  });
});
