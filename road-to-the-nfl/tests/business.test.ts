import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { answerDeal, earnMult, endOfSeasonBusiness, fire, hire, hireCost, payStaff, staffCost } from '../src/career/business';
import { applyOffseasonCamp, newCareer, startingTrust } from '../src/career/career';
import { NFL_TEAMS } from '../src/career/data';
import { evenSkills } from '../src/career/progression';
import { easeSlump, startSlump } from '../src/career/story';
import type { Career, SeasonLine } from '../src/career/types';
import { Rng } from '../src/sim/rng';

const profile = { name: 'Austin Watson', hometown: 'Lakeview', school: 'Lakeview High', foot: 'L' as const, number: '3' };
const line = (over: Partial<SeasonLine> = {}): SeasonLine => ({ year: 2030, age: 24, stage: 'nfl', label: 'Year 2', team: 'T', teamShort: 'T', role: 'starter', games: 17, w: 10, l: 7, fgm: 28, fga: 30, xpm: 40, xpa: 40, long: 55, points: 124, honors: [], postseason: '', ...over });
function pro(money = 0): Career {
  const c = newCareer(1, profile, 77);
  return { ...c, stage: 'nfl', level: 'nfl', team: { ...NFL_TEAMS[3], strength: 50 }, skills: evenSkills(80), contract: { years: 2, salary: 1.5 }, money, history: [line()] };
}

describe('the business side', () => {
  it('banks the salary at the end of an NFL season', () => {
    const c = pro(1);
    endOfSeasonBusiness(c, new Rng(1));
    expect(c.money).toBeCloseTo(2.5);
  });

  it('a big season brings endorsement offers', () => {
    const c = pro();
    c.history = [line({ honors: ['Pro Bowl', 'All-Pro'], postseason: 'Champion' })];
    endOfSeasonBusiness(c, new Rng(2));
    expect(c.deals!.length).toBe(2);
    expect(c.deals!.every((d) => d.pay > 0)).toBe(true);
  });

  it('hiring costs money up front and a kicking coach speeds up skill points', () => {
    const c = pro(1);
    expect(earnMult(c)).toBeCloseTo(CONFIG.career.points.earnMult);
    const h = hire(c, 'coach', 2);
    expect(h.money).toBeCloseTo(1 - CONFIG.business.coach[1].cost);
    expect(earnMult(h)).toBeCloseTo(CONFIG.career.points.earnMult * (1 + CONFIG.business.coach[1].bonus));
    // Upgrading only charges the difference
    expect(hireCost(h, 'coach', 3)).toBeCloseTo(CONFIG.business.coach[2].cost - CONFIG.business.coach[1].cost);
    // Can't hire what you can't afford
    expect(hire(pro(0.05), 'coach', 1).staff?.coach ?? 0).toBe(0);
    expect(fire(h, 'coach').staff!.coach).toBe(0);
  });

  it('staff hired this offseason are not charged twice, then renew each season', () => {
    const h = hire(hire(pro(3), 'psych'), 'trainer');
    const paid = h.money!;
    payStaff(h);
    expect(h.money).toBeCloseTo(paid);
    payStaff(h);
    expect(h.money).toBeCloseTo(paid - staffCost(h.staff!));
    h.money = 0;
    payStaff(h);
    expect(h.staff!.psych).toBe(false);
  });

  it('a camp deal pays more but costs you camp, and is gone once camp is done', () => {
    const c = pro();
    c.pending = { kind: 'offseason', campDone: false };
    c.deals = [{ id: 'd', brand: 'B', pay: 0.5, catch: 'camp', text: '' }];
    const yes = answerDeal(c, 'd', true);
    expect(yes.money).toBeCloseTo(0.5);
    expect(yes.pending).toEqual({ kind: 'offseason', campDone: true });
    const camped = applyOffseasonCamp(c, [true, true, true, true, true]);
    expect(answerDeal(camped, 'd', true).money ?? 0).toBe(0);
  });

  it('a sports psychologist shortens slumps', () => {
    const a = pro();
    const b = { ...pro(), staff: { coach: 0, psych: true, trainer: false } };
    startSlump(a, 'x');
    startSlump(b, 'x');
    expect(b.slump!.level).toBeLessThan(a.slump!.level);
    const before = b.slump!.level;
    easeSlump(b, false);
    expect(before - (b.slump?.level ?? 0)).toBeGreaterThan(CONFIG.story.slump.decayPerGame * 1.5);
  });

  it('a better kicker starts with more coach trust at a new team', () => {
    const good = { ...pro(), skills: evenSkills(92) };
    const raw = { ...pro(), skills: evenSkills(70) };
    expect(startingTrust(good, 'nfl')).toBeGreaterThan(CONFIG.career.trust.start.nfl);
    expect(startingTrust(raw, 'nfl')).toBeLessThan(CONFIG.career.trust.start.nfl);
  });
});
