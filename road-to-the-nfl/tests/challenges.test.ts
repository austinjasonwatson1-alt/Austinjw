import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { dailyScore, dailyShare, dailySpots, dailyStreak, h2hKick, h2hSpot, h2hWinner, ladderSpot, newMatch, todayKey, type ChallengeBests, type H2HState } from '../src/challenges/challenges';

const R = CONFIG.challenges.h2h.rounds;
function play(seq: [boolean, boolean][]): H2HState {
  let s = newMatch();
  for (const [a, b] of seq) {
    s = h2hKick(s, a);
    if (h2hWinner(s) !== null) return s;
    s = h2hKick(s, b);
    if (h2hWinner(s) !== null) return s;
  }
  return s;
}

describe('daily kick', () => {
  it('gives everyone the same kicks on the same day and new ones the next day', () => {
    const a = dailySpots('2026-12-21');
    const b = dailySpots('2026-12-21');
    const c = dailySpots('2026-12-22');
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a.length).toBe(CONFIG.challenges.daily.kicks);
    expect(a[a.length - 1].setup.distanceYd).toBeGreaterThan(a[0].setup.distanceYd);
  });

  it('scores yards plus bonuses', () => {
    const D = CONFIG.challenges.daily;
    expect(dailyScore([{ d: 30, made: true, pure: false }])).toBe(30 + D.makeBonus);
    expect(dailyScore([{ d: 30, made: true, pure: true }, { d: 40, made: true, pure: false }, { d: 50, made: false, pure: false }])).toBe(30 + D.makeBonus + D.pureBonus + 40 + D.makeBonus + D.streakBonus);
    expect(dailyShare('2026-12-21', [{ d: 30, made: true, pure: false }, { d: 40, made: false, pure: false }])).toContain('🟩🟥');
  });

  it('counts a streak of days', () => {
    const today = new Date(2026, 11, 21);
    const y = new Date(2026, 11, 20);
    const b: ChallengeBests = { daily: { [todayKey(today)]: 100, [todayKey(y)]: 90 }, dailyKicks: {}, ladder: null, h2h: {} };
    expect(dailyStreak(b, today)).toBe(2);
    // Not played yet today: yesterday's run still counts.
    expect(dailyStreak({ ...b, daily: { [todayKey(y)]: 90 } }, today)).toBe(1);
    expect(dailyStreak({ ...b, daily: {} }, today)).toBe(0);
  });
});

describe('distance ladder', () => {
  it('moves back three yards a rung and the spot is stable for a run', () => {
    const L = CONFIG.challenges.ladder;
    expect(ladderSpot(7, 0).setup.distanceYd).toBe(L.startYd);
    expect(ladderSpot(7, 4).setup.distanceYd).toBe(L.startYd + 4 * L.stepYd);
    expect(ladderSpot(7, 4)).toEqual(ladderSpot(7, 4));
  });
});

describe('head-to-head', () => {
  it('both players kick from the same spot each round', () => {
    expect(h2hSpot(9, 2)).toEqual(h2hSpot(9, 2));
    expect(h2hSpot(9, R).setup.distanceYd).toBeGreaterThan(h2hSpot(9, R - 1).setup.distanceYd - 3);
  });

  it('ends early when one player cannot be caught', () => {
    const s = play([
      [true, false],
      [true, false],
      [true, false],
    ]);
    // After A's third make and B's third miss, B has two left and trails by three.
    expect(h2hWinner(s)).toBe(0);
    expect(s.makes[1].length).toBe(3);
  });

  it('goes to sudden death when tied, and the first split round decides it', () => {
    const reg: [boolean, boolean][] = Array.from({ length: R }, () => [true, true]);
    let s = play(reg);
    expect(h2hWinner(s)).toBeNull();
    expect(s.round).toBe(R);
    s = h2hKick(s, true);
    expect(h2hWinner(s)).toBeNull(); // B still gets to answer
    s = h2hKick(s, true);
    expect(h2hWinner(s)).toBeNull();
    s = h2hKick(h2hKick(s, false), true);
    expect(h2hWinner(s)).toBe(1);
  });
});

describe('daily streak bonus', () => {
  it('grows with each make in a row, so a clean round stands out', () => {
    const D = CONFIG.challenges.daily;
    const k = (made: boolean) => ({ d: 40, made, pure: false });
    const clean = dailyScore(Array.from({ length: 10 }, () => k(true)));
    const broken = dailyScore([...Array.from({ length: 5 }, () => k(true)), k(false), ...Array.from({ length: 4 }, () => k(true))]);
    expect(clean - broken).toBeGreaterThan(40 + D.makeBonus);
    expect(dailyScore([k(true), k(true), k(true)])).toBe(3 * (40 + D.makeBonus) + D.streakBonus * (1 + 2));
  });
});
