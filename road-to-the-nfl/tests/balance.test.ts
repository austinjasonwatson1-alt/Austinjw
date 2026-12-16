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
