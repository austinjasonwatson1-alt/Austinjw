import { beforeEach, describe, expect, it } from 'vitest';
import { backupReason, careerFile, exportAll, markBackup, mergeBests, parseBackup, restoreAll } from '../src/career/backup';
import { accurateRun, awardCareer, BADGES, badgeById, earnedByCareer, earnedByChallenges, readBadges } from '../src/career/badges';
import { careerTotals, marketOverall, newCareer, retire } from '../src/career/career';
import { careerFilm, classYear, farewell, isHallOfFamer, jerseyHonors, speech } from '../src/career/ceremony';
import { CELEBRATIONS, CLEATS, howTo, newlyUnlocked, readLook, TEES, writeLook } from '../src/career/cosmetics';
import { applyDifficulty } from '../src/career/story';
import { evenSkills } from '../src/career/progression';
import { exportCode, loadCareer, saveCareer } from '../src/career/save';
import type { Career, SchedGame, SeasonLine } from '../src/career/types';
import { kickerPose, frame } from '../src/kick/figures';
import { sceneFigures } from '../src/kick/cast';
import { buildCelebrationCamera, type SceneView } from '../src/kick/render';

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
} as unknown as Storage;
beforeEach(() => store.clear());

const profile = { name: 'Austin Watson', hometown: 'Lakeview', school: 'Lakeview High', foot: 'R' as const, number: '3' };
const fresh = (slot = 1, seed = 5) => ({ ...newCareer(slot, profile, seed), createdAt: 1000 + slot });
const line = (o: Partial<SeasonLine>): SeasonLine => ({ year: 2030, age: 25, stage: 'nfl', label: 'Year 3', team: 'Chicago Bears', teamShort: 'CHI', role: 'starter', games: 17, w: 10, l: 7, fgm: 28, fga: 30, xpm: 30, xpa: 30, long: 55, points: 114, honors: [], postseason: '', ...o });
const game = (o: Partial<SchedGame>, kick: { d: number; made?: boolean; gw?: boolean; q?: number }, score: [number, number] = [20, 17]): SchedGame => ({
  week: 1, opp: { name: 'X', short: 'X', primary: '#000000', secondary: '#ffffff', strength: 50 }, home: true, playoff: false, weather: 'clear', windMph: 0, windToDeg: 0, tempF: 60, ...o,
  result: { us: score[0], them: score[1], kicks: [{ d: kick.d, made: kick.made ?? true, xp: false, pressure: 0.5, gw: !!kick.gw, q: kick.q ?? 4, clock: '0:02', by: 'me' }], pointsEarned: 0, trustBefore: 0, trustAfter: 0, notes: [], ot: false },
});

describe('backups', () => {
  it('a career file reads back as the same career', () => {
    const c = fresh();
    const p = parseBackup(`\n${exportCode(c)}\n`);
    expect(p?.kind).toBe('career');
    expect(p?.kind === 'career' && p.career.kicker.name).toBe('Austin Watson');
    expect(careerFile(c)).toBe(`road-to-the-nfl-austin-watson-${c.year}.txt`);
  });

  it('a full backup restores every slot, badges, bests and the legacy wall', () => {
    saveCareer(fresh(1));
    saveCareer(fresh(3, 9));
    store.set('rtn.badges', JSON.stringify({ d50: { at: 1, by: 'A', year: 2030 } }));
    store.set('rtn.challenges', JSON.stringify({ daily: { '2030-01-01': 500 }, ladder: { rungs: 6, long: 58, name: 'A', date: 'x' } }));
    store.set('rtn.legacy', JSON.stringify([{ name: 'Old', years: '2020-2030', verdict: 'x', points: 1, nflPoints: 1, longest: 1, titles: 0, honors: 0 }]));
    const text = exportAll();
    store.clear();
    store.set('rtn.badges', JSON.stringify({ snow: { at: 2, by: 'B', year: 2031 } }));
    const p = parseBackup(text);
    expect(p?.kind).toBe('all');
    if (p?.kind !== 'all') return;
    expect(restoreAll(p.backup)).toBe(true);
    expect(loadCareer(1)?.kicker.name).toBe('Austin Watson');
    expect(loadCareer(2)).toBeNull();
    expect(loadCareer(3)).not.toBeNull();
    expect(Object.keys(readBadges()).sort()).toEqual(['d50', 'snow']);
    expect(JSON.parse(store.get('rtn.challenges')!).ladder.rungs).toBe(6);
    expect(JSON.parse(store.get('rtn.legacy')!)).toHaveLength(1);
  });

  it('refuses anything that is not a save', () => {
    for (const bad of ['', 'hello', 'RTN1:!!!', 'RTNALL1:e30=', 'RTN1:e30=']) expect(parseBackup(bad)).toBeNull();
  });

  it('merging bests never lowers a score', () => {
    const base = { daily: { a: 10 }, dailyKicks: {}, ladder: { rungs: 5, long: 52, name: 'x', date: '' }, h2h: { Sam: 4 } };
    const m = mergeBests(base, { daily: { a: 5, b: 7 }, dailyKicks: {}, ladder: { rungs: 3, long: 46, name: 'y', date: '' }, h2h: { Sam: 2, Al: 1 } });
    expect(m.daily).toEqual({ a: 10, b: 7 });
    expect(m.ladder?.rungs).toBe(5);
    expect(m.h2h).toEqual({ Sam: 4, Al: 1 });
  });

  it('reminds you after a title and the jump to the NFL, then goes quiet once backed up', () => {
    const c = fresh();
    expect(backupReason(c)).toBeNull();
    const t = { ...c, titles: ['2027 State Champion'] };
    expect(backupReason(t)).toMatch(/State Champion/);
    markBackup(t);
    expect(backupReason(t)).toBeNull();
    expect(backupReason({ ...t, stage: 'nfl' })).toMatch(/NFL/);
    expect(backupReason({ ...t, history: [line({}), line({}), line({})].map((l) => ({ ...l, stage: 'college' as const })) })).toMatch(/3 seasons/);
  });
});

describe('badges', () => {
  it('has unique ids and a check for every badge', () => {
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
    for (const b of BADGES) expect(!!b.career !== !!b.challenge).toBe(true);
    expect(BADGES.length).toBeGreaterThanOrEqual(40);
  });

  it('a new career has none', () => expect(earnedByCareer(fresh())).toEqual([]));

  it('reads the weather, the stage and the moment from this season', () => {
    const c: Career = { ...fresh(), schedule: [game({ weather: 'snow', home: false }, { d: 61, gw: true, q: 5 }), game({ playoff: true, label: 'Super Bowl' }, { d: 51, gw: true })] };
    const got = earnedByCareer(c);
    for (const id of ['snow', 'snow60', 'gw', 'roadWinner', 'overtime', 'playoff50', 'sbWinner']) expect(got).toContain(id);
    // A miss, or a late kick in a loss, earns nothing.
    const lost: Career = { ...fresh(), schedule: [game({ weather: 'snow' }, { d: 61, made: false }), game({ home: false }, { d: 40, gw: true }, [17, 20])] };
    expect(earnedByCareer(lost)).toEqual([]);
  });

  it('counts ten straight 90% seasons, and one bad year breaks the run', () => {
    const good = Array.from({ length: 10 }, (_, i) => line({ year: 2030 + i }));
    expect(accurateRun({ ...fresh(), history: good }, 0.9)).toBe(10);
    expect(accurateRun({ ...fresh(), history: good.map((l, i) => (i === 4 ? { ...l, fgm: 20 } : l)) }, 0.9)).toBe(5);
  });

  it('awards each badge once and keeps it', () => {
    const c: Career = { ...fresh(), titles: ['2027 State Champion'] };
    expect(awardCareer(c).map((b) => b.id)).toEqual(['state']);
    expect(awardCareer(c)).toEqual([]);
    expect(readBadges().state.by).toBe('Austin Watson');
  });

  it('challenge badges come from the bests', () => {
    const kicks = Array.from({ length: 10 }, () => ({ d: 40, made: true, pure: true }));
    expect(earnedByChallenges({ daily: {}, dailyKicks: { x: kicks }, ladder: { rungs: 7, long: 58, name: '', date: '' }, h2h: {} })).toEqual(['daily10', 'ladder58']);
  });
});

describe('looks', () => {
  it('every lock points at a real badge or a reachable count', () => {
    for (const i of [...CLEATS, ...TEES, ...CELEBRATIONS]) {
      if (typeof i.needs === 'string') expect(badgeById(i.needs)).not.toBeNull();
      if (typeof i.needs === 'number') expect(i.needs).toBeLessThanOrEqual(BADGES.length);
      if (i.needs !== undefined) expect(howTo(i)).not.toBe('');
    }
  });

  it('a locked look falls back to the plain one until it is earned', () => {
    writeLook({ cleats: 'gold' });
    expect(readLook().cleats).toBe('black');
    const ring = { ring: { at: 1, by: 'A', year: 2030 } };
    store.set('rtn.badges', JSON.stringify(ring));
    writeLook({ cleats: 'gold' });
    expect(readLook().cleats).toBe('gold');
    expect(newlyUnlocked({}, ring)).toEqual(['Gold cleats']);
  });

  it('every celebration gives a sane pose from the first frame to the last', () => {
    const fr = frame({ x: 0, y: 0, z: 0 }, { x: 0, y: 1 });
    for (const s of CELEBRATIONS) for (let t = 0; t < 6; t += 0.1) {
      const p = kickerPose(fr, t, 3 + t, { made: true }, t, s.id);
      for (const v of Object.values(p)) {
        if (!v) continue;
        expect(Number.isFinite(v.x + v.y + v.z)).toBe(true);
        expect(v.z).toBeGreaterThan(-0.3);
        expect(v.z).toBeLessThan(10);
      }
    }
  });
});

describe('ceremony', () => {
  const legend = (): Career => {
    const nfl = Array.from({ length: 14 }, (_, i) => line({ year: 2030 + i, age: 23 + i, honors: i < 12 ? ['Pro Bowl', 'First-team All-Pro'] : [], postseason: i === 3 ? 'Super Bowl Champion' : '' }));
    const hs = line({ year: 2025, stage: 'hs', label: 'Junior', team: 'Lakeview Lions', postseason: 'State Champion' });
    return retire({ ...fresh(), stage: 'nfl', year: 2043, season: null, inSeason: false, history: [hs, ...nfl], honors: nfl.flatMap((l) => l.honors.map((h) => `${l.year} ${h}`)), titles: ['2025 State Champion', '2033 Super Bowl Champion'], longest: 62, draftNote: 'Undrafted' });
  };

  it('a legend gets a bust, jerseys and a speech that fits the career', () => {
    const c = legend();
    expect(isHallOfFamer(c.summary?.verdict)).toBe(true);
    expect(classYear(c)).toBe(2048);
    expect(jerseyHonors(c).map((j) => j.level)).toEqual(['hs', 'nfl']);
    expect(jerseyHonors(c)[1].why).toBe('14 seasons, a Super Bowl, 12 All-Pro honors and 12 Pro Bowls');
    const s = speech(c, 'coach').join(' ');
    expect(s).toContain('Lakeview High');
    expect(s).toContain(`${careerTotals(c).nflFgm} NFL field goals`);
    expect(s).toMatch(/draft weekend/);
    expect(earnedByCareer(c)).toContain('hof');
  });

  it('a short career still gets its press conference, with no film and no jerseys', () => {
    const c = retire({ ...fresh(), season: null, inSeason: false });
    expect(isHallOfFamer(c.summary?.verdict)).toBe(false);
    expect(jerseyHonors(c)).toEqual([]);
    expect(careerFilm(c)).toEqual([]);
    expect(farewell(c).choices).toHaveLength(3);
  });

  it('finalists are not Hall of Famers', () => expect(isHallOfFamer('Hall of Fame finalist')).toBe(false));
});

describe('difficulty and the job market', () => {
  it('Hard takes more from an elite kicker than from a beginner', () => {
    const drop = (n: number) => n - applyDifficulty(evenSkills(n), 'hard').accuracy;
    expect(drop(99)).toBeGreaterThan(drop(45));
    expect(drop(45)).toBeGreaterThan(0);
  });

  it('teams mark down a kicker who keeps missing', () => {
    const c: Career = { ...fresh(), stage: 'nfl', history: [line({}), line({})] };
    const bad: Career = { ...c, history: [line({ fgm: 20 }), line({ fgm: 20 })] };
    expect(marketOverall(bad)).toBeLessThan(marketOverall(c) - 10);
  });
});

describe('celebration camera', () => {
  it('keeps teammates out of the way: nobody stands between the lens and the kicker', () => {
    const setup = { level: 'nfl' as const, distanceYd: 52, hash: 'L' as const, windMph: 0, windToDeg: 0, weather: 'clear' as const };
    const kit = { jersey: '#222222', trim: '#ffffff', pants: '#cccccc', socks: '#222222', helmet: '#222222' };
    for (const c of CELEBRATIONS) for (let t = 0; t < 4.4; t += 0.2) {
      const view = { setup, time: t, phase: 'result', sinceLock: 5 + t, sinceContact: 4 + t, sinceDecide: t, made: true, front: true, celebrateT: null, kickoff: null, teamKit: kit, oppKit: kit, kickerName: 'A W', kickerNumber: '3', leftFoot: false, look: { cleats: '#fff', tee: '#fff', celebration: c.id } } as unknown as SceneView;
      const figs = sceneFigures(view);
      const mid = (f: (typeof figs)[number]) => ({ x: (f.pose.lHip.x + f.pose.rHip.x) / 2, y: (f.pose.lHip.y + f.pose.rHip.y) / 2, z: 0 });
      const who = mid(figs[figs.length - 1]);
      const cam = buildCelebrationCamera(1280, 800, setup, who, t / 4.4, false);
      const depth = cam.toCam(who).y;
      for (const f of figs.slice(0, -1)) {
        const p = cam.toCam(mid(f));
        // In front of him and close to the middle of the picture would block the shot.
        if (p.y > 0.6 && p.y < depth - 0.5) expect(Math.abs(p.x / p.y)).toBeGreaterThan(0.1);
      }
    }
  });
});
