import { describe, expect, it } from 'vitest';
import { currentGame, gameSetup, migrateCareer, newCareer, recordGame, resolveCamp, rivalCampResults } from '../src/career/career';
import { GameSim } from '../src/career/gamesim';
import { addHighlights, highlightScore, MAX_HIGHLIGHTS } from '../src/career/highlights';
import { backfillTimeline, classifyNews, tidy } from '../src/career/timeline';
import type { Career, Highlight } from '../src/career/types';
import { resolveKick, type KickInputs, type KickSetup } from '../src/kick/physics';
import { Rng } from '../src/sim/rng';
import { honorCounts, recordsSet, shelf } from '../src/screens/career/Trophies';

const profile = { name: 'Austin Watson', hometown: 'Lakeview', school: 'Lakeview High', foot: 'R' as const, number: '3' };

function playSeason(seed: number, games = 6): Career {
  let c = newCareer(1, profile, seed);
  if (c.pending?.kind === 'camp') c = resolveCamp(c, [true, true, true, true, true], rivalCampResults(c, c.pending.rival));
  for (let i = 0; i < games; i++) {
    const g = currentGame(c);
    if (!g) break;
    const s = new GameSim(gameSetup(c, g));
    s.simToEnd();
    c = recordGame(c, s).career;
  }
  return c;
}

describe('career timeline', () => {
  it('starts with the kicker joining the school', () => {
    const c = newCareer(1, profile, 5);
    expect(c.timeline?.[0].kind).toBe('start');
    expect(c.timeline?.[0].text).toMatch(/joins the .+ as a junior/);
  });

  it('sorts news lines into kinds', () => {
    expect(classifyNews('NEW SCHOOL RECORD: longest field goal (52 yards), passing 48.')).toBe('record');
    expect(classifyNews('Lakeview High Lions win the State Championship!')).toBe('title');
    expect(classifyNews('Austin Watson named All-State.')).toBe('honor');
    expect(classifyNews('Austin Watson drafted by the Bears in round 5.')).toBe('draft');
    expect(classifyNews('Week 3: Beat Eastgate 21-7 · 1/1 FG.')).toBeNull();
  });

  it('tidies record callouts', () => {
    expect(tidy('NEW BIG TEN RECORD: longest field goal (61 yards), passing 59.')).toBe('New Big Ten record: longest field goal (61 yards), passing 59');
    expect(tidy('NEW SCHOOL RECORD: longest field goal (52 yards), passing 48.')).toBe('New school record: longest field goal (52 yards), passing 48');
    expect(tidy('NEW COLLEGE FOOTBALL RECORD: field goals in a game (7), passing 6.')).toMatch(/^New college football record/);
    expect(tidy('NEW FBS RECORD: field goals in a game (7), passing 6.')).toBe('New FBS record: field goals in a game (7), passing 6');
  });

  it('records the first field goal and wins the camp job on the timeline', () => {
    const c = playSeason(11);
    const kinds = (c.timeline ?? []).map((e) => e.kind);
    expect(kinds).toContain('debut');
    if (c.log.some((k) => k.made && !k.xp)) expect(kinds).toContain('firstFg');
  });

  it('rebuilds a timeline for older saves', () => {
    const c = playSeason(12);
    const old: Career = { ...c, timeline: undefined };
    old.history = [{ ...c.season!, honors: ['All-State'], postseason: 'State Champion' }];
    const t = backfillTimeline(old);
    expect(t[0].kind).toBe('start');
    expect(t.some((e) => e.kind === 'title')).toBe(true);
    expect(t.some((e) => e.kind === 'honor')).toBe(true);
    const m = migrateCareer(old);
    expect(m.timeline?.length).toBeGreaterThan(0);
    expect(m.highlights).toEqual([]);
  });
});

describe('highlights', () => {
  it('a saved shot replays to exactly the same flight', () => {
    const setup: KickSetup = { level: 'nfl', distanceYd: 52, hash: 'L', windMph: 12, windToDeg: 135, weather: 'clear', rush: 0.4 };
    const inputs: KickInputs = { aimXFt: 1.5, power: 0.97, accuracy: 0.04, trajectory: 'normal' };
    const kicker = { power: 85, accuracy: 80, composure: 75, windControl: 70, consistency: 72 };
    const seed = 4242;
    const a = resolveKick(setup, inputs, kicker, new Rng(seed * 7919 + 17));
    const b = resolveKick(JSON.parse(JSON.stringify(setup)), JSON.parse(JSON.stringify(inputs)), { ...kicker }, new Rng(seed * 7919 + 17));
    expect(b.outcome).toBe(a.outcome);
    expect(b.path.length).toBe(a.path.length);
    expect(b.path[b.path.length - 1]).toEqual(a.path[a.path.length - 1]);
  });

  it('keeps only big makes and the biggest moments', () => {
    const base = { made: true, record: false, clutch: null, titleGame: false, playoff: false } as const;
    expect(highlightScore({ ...base, distance: 34 })).toBe(0);
    expect(highlightScore({ ...base, distance: 34, made: false, clutch: 'winner' })).toBe(0);
    expect(highlightScore({ ...base, distance: 34, clutch: 'winner' })).toBeGreaterThan(highlightScore({ ...base, distance: 51 }));
    expect(highlightScore({ ...base, distance: 58, record: true })).toBeGreaterThan(highlightScore({ ...base, distance: 58 }));

    const c = newCareer(1, profile, 3);
    const mk = (i: number): Highlight => ({ id: `h${i}`, score: i, year: 2026 } as unknown as Highlight);
    addHighlights(c, Array.from({ length: MAX_HIGHLIGHTS + 5 }, (_, i) => mk(i)));
    expect(c.highlights!.length).toBe(MAX_HIGHLIGHTS);
    expect(c.highlights![0].score).toBe(MAX_HIGHLIGHTS + 4);
    expect(c.highlights!.some((h) => h.score === 0)).toBe(false);
  });
});

describe('trophy room', () => {
  it('reads titles, honors and records', () => {
    const c = newCareer(1, profile, 3);
    c.titles = ['2026 State Champion', '2031 Super Bowl Champion'];
    c.history = [
      { ...(c.season ?? ({} as never)), year: 2026, team: 'Lakeview High', honors: ['All-State'] } as never,
      { year: 2031, team: 'Chicago', honors: ['All-Pro', 'Pro Bowl'] } as never,
      { year: 2032, team: 'Chicago', honors: ['All-Pro'] } as never,
    ];
    c.recordsBroken = ['2026 NEW SCHOOL RECORD: longest field goal (52 yards), passing 48.', '2026 NEW SCHOOL RECORD: longest field goal (55 yards), passing your own 52.'];
    const s = shelf(c);
    expect(s.map((t) => t.level)).toEqual(['hs', 'nfl']);
    expect(s[1].team).toBe('Chicago');
    expect(honorCounts(c)[0]).toEqual({ name: 'All-Pro', years: [2031, 2032] });
    const r = recordsSet(c);
    expect(r.length).toBe(1);
    expect(r[0].text).toMatch(/55 yards/);
  });
});
