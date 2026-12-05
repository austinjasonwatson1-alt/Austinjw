import { describe, expect, it } from 'vitest';
import { currentGame, gameSetup, newCareer, recordGame, resolveCamp } from '../src/career/career';
import { NFL_TEAMS } from '../src/career/data';
import { GameSim } from '../src/career/gamesim';
import { awardRaces, awardScore, buildLeague, ranked, seasonAwards } from '../src/career/league';
import { evenSkills } from '../src/career/progression';
import { careerReport } from '../src/career/report';
import type { Career, Team } from '../src/career/types';
import { kickoffGoalLineYd, resolveKickoff } from '../src/kick/physics';
import { Rng } from '../src/sim/rng';

const profile = { name: 'Austin Watson', hometown: 'Lakeview', school: 'Lakeview High', foot: 'R' as const, number: '3' };
const team = (s: number): Team => ({ name: 'T', short: 'T', primary: '#123456', secondary: '#ffffff', strength: s });
const still = () => {
  const r = new Rng(1);
  r.normal = () => 0;
  r.next = () => 0.5;
  return r;
};

function nflStarter(ovr: number, seed: number): Career {
  let c = newCareer(1, profile, seed);
  c = { ...c, stage: 'nfl', level: 'nfl', team: { ...NFL_TEAMS[3], strength: 50 }, skills: evenSkills(ovr), rival: { name: 'R', overall: 10 }, pending: { kind: 'camp', title: '', rival: { name: 'R', overall: 10 }, why: '' } };
  return resolveCamp(c, [true, true, true, true, true], [false, false, false, false, false]);
}

describe('the league', () => {
  it('has a kicker for every NFL team, with me on mine', () => {
    const c = nflStarter(80, 5);
    const lg = c.league!;
    expect(lg.kickers.length).toBe(32);
    expect(lg.kickers.filter((k) => k.me).length).toBe(1);
    expect(lg.kickers.find((k) => k.me)!.team).toBe(NFL_TEAMS[3].name);
    expect(new Set(lg.kickers.map((k) => k.conf))).toEqual(new Set(['AFC', 'NFC']));
  });

  it("a team's kicker keeps his name from one season to the next", () => {
    const c = nflStarter(80, 5);
    const again = buildLeague({ ...c, year: c.year + 1 })!;
    const same = c.league!.kickers.filter((k) => !k.me && again.kickers.find((x) => x.team === k.team)?.name === k.name).length;
    expect(same).toBeGreaterThan(18);
  });

  it('everyone kicks each week and league accuracy looks like the NFL', () => {
    let c = nflStarter(80, 9);
    while (c.inSeason && currentGame(c)) {
      const s = new GameSim(gameSetup(c, currentGame(c)!));
      s.simToEnd();
      c = recordGame(c, s).career;
    }
    const lg = c.league!;
    const others = lg.kickers.filter((k) => !k.me);
    const made = others.reduce((a, k) => a + k.fgm, 0);
    const att = others.reduce((a, k) => a + k.fga, 0);
    expect(att / others.length).toBeGreaterThan(22);
    expect(made / att).toBeGreaterThan(0.78);
    expect(made / att).toBeLessThan(0.92);
  });

  it('awards go to the top of the race', () => {
    const c = nflStarter(80, 5);
    const lg = c.league!;
    const me = lg.kickers.find((k) => k.me)!;
    Object.assign(me, { fgm: 40, fga: 40, long: 60 });
    for (const k of lg.kickers) if (!k.me) Object.assign(k, { fgm: 20, fga: 30, long: 45 });
    expect(ranked(lg)[0].me).toBe(true);
    expect(awardRaces(c).find((r) => r.award === 'Pro Bowl')!.rank).toBe(1);
    expect(seasonAwards(c)).toEqual(['Pro Bowl', 'First-team All-Pro']);
    Object.assign(me, { fgm: 5, fga: 30 });
    expect(seasonAwards(c)).toEqual([]);
    expect(awardScore(me, 'nfl')).toBeLessThan(awardScore(lg.kickers.find((k) => !k.me)!, 'nfl'));
  });

  it('the career report includes the season lines and the races', () => {
    const c = nflStarter(80, 5);
    const r = careerReport(c, 'normal');
    expect(r).toContain('CAREER REPORT');
    expect(r).toContain('Austin Watson');
    expect(r).toContain('AWARD RACES NOW');
  });
});

describe('kickoffs', () => {
  const setup = { level: 'nfl' as const, distanceYd: 75, hash: 'M' as const, windMph: 0, windToDeg: 0 };
  it('a full-power kick from a good leg is a touchback', () => {
    const r = resolveKickoff(setup, { aimXFt: 0, power: 1, accuracy: 0 }, evenSkills(80), still(), 'deep');
    expect(r.ko!.touchback).toBe(true);
    expect(r.ko!.startYd).toBe(30);
    expect(r.ko!.landYd).toBeGreaterThan(kickoffGoalLineYd('nfl'));
  });
  it('a corner kick short of the goal line pins them; too wide is out of bounds', () => {
    const pin = resolveKickoff(setup, { aimXFt: 60, power: 0.93, accuracy: 0, trajectory: 'high' }, evenSkills(80), still(), 'pin');
    expect(pin.ko!.startYd).toBeLessThan(25);
    expect(pin.ko!.good).toBe(true);
    const wide = resolveKickoff(setup, { aimXFt: 74, power: 0.9, accuracy: 0.6 }, evenSkills(80), still(), 'pin');
    expect(wide.ko!.outOfBounds).toBe(true);
    expect(wide.ko!.startYd).toBe(40);
  });
  it('an onside kick has to go ten yards, and a good one has a real chance', () => {
    const soft = resolveKickoff(setup, { aimXFt: 30, power: 0.15, accuracy: 0 }, evenSkills(80), new Rng(3), 'onside');
    expect(soft.ko!.recovered).toBe(false);
    let rec = 0;
    const rng = new Rng(11);
    for (let i = 0; i < 400; i++) if (resolveKickoff(setup, { aimXFt: 30, power: 0.43, accuracy: 0 }, evenSkills(80), rng, 'onside').ko!.recovered) rec++;
    expect(rec / 400).toBeGreaterThan(0.28);
    expect(rec / 400).toBeLessThan(0.48);
  });
  it('late and trailing, the sim stops for an onside kick, and recovering keeps the ball', () => {
    let onside = 0;
    let key = 0;
    let recLines = 0;
    for (let i = 0; i < 300; i++) {
      const g = new GameSim({ level: 'nfl', us: team(50), them: team(50), home: true, playoff: false, weather: 'clear', windMph: 0, windToDeg: 0, kicker: evenSkills(80), kickerName: 'Me', trust: 60, role: 'starter', rival: null, autoXp: true, seed: i + 1 });
      let step = g.next();
      let guard = 0;
      while (!step.done && guard++ < 3000) {
        if (step.kickoff) {
          if (step.kickoff.type === 'onside') {
            onside++;
            step = g.answerKickoff({ recovered: true });
          } else {
            key++;
            step = g.answerKickoff({ startYd: 12, quality: 'pinned' });
          }
        } else if (step.ask) step = g.answerAsk(false);
        else if (step.kick) step = g.answer(true);
        else step = g.next();
      }
      expect(step.done).toBe(true);
      recLines += g.lines.filter((l) => l.text.startsWith('RECOVERED')).length;
    }
    expect(onside).toBeGreaterThan(5);
    expect(key).toBeGreaterThan(20);
    expect(recLines).toBe(onside);
  });
});
