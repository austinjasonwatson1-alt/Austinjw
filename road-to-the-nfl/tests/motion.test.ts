import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { GameSim, type GameSetup } from '../src/career/gamesim';
import { newCareer, statContext } from '../src/career/career';
import { evenSkills } from '../src/career/progression';
import { crowdMood, sceneFigures } from '../src/kick/cast';
import { frame, linemanPose, runPose, type Pose } from '../src/kick/figures';
import type { SceneView } from '../src/kick/render';
import type { Team } from '../src/career/types';

const team = (name: string, strength: number): Team => ({ name, short: name.slice(0, 3).toUpperCase(), primary: '#123456', secondary: '#ffffff', strength });
const kit = { jersey: '#123456', trim: '#ffffff', pants: '#ffffff', socks: '#123456', helmet: '#123456' };

const finite = (p: Pose) => Object.values(p).every((v) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z));

function view(over: Partial<SceneView> = {}): SceneView {
  return {
    setup: { level: 'nfl', distanceYd: 40, hash: 'M', windMph: 0, windToDeg: 0, weather: 'clear' },
    kicker: evenSkills(80),
    accent: '#ffcc00',
    time: 3,
    phase: 'aim',
    aimX: 0,
    ball: { x: 0, y: 0, z: 0 },
    ballSpin: 0,
    ballHeld: true,
    tracer: [],
    sinceContact: null,
    sinceLock: null,
    sinceDecide: null,
    made: null,
    slowBlend: 0,
    teamKit: kit,
    oppKit: kit,
    kickerNumber: '3',
    kickerName: 'Austin Watson',
    pressure: 0.2,
    celebrateT: null,
    board: ['', ''],
    boardFlash: null,
    endzone: '',
    venue: { time: 'night', dome: false, snowField: false },
    snapT: null,
    replay: false,
    kickoff: null,
    powerBand: null,
    lookBoost: 0,
    shake: 0,
    power: 0,
    powerLocked: null,
    accuracy: 0,
    accuracyLocked: null,
    ...over,
  } as SceneView;
}

describe('player motion', () => {
  it('running and blocking poses stay well formed', () => {
    const fr = frame({ x: 0, y: 0, z: 0 }, { x: 0, y: 1 });
    for (let s = 0; s < 2; s += 0.05) expect(finite(runPose(fr, 1, s, 1))).toBe(true);
    for (let t = 0; t < 3; t += 0.1) expect(finite(linemanPose(fr, 1.1, t, 2, t))).toBe(true);
  });

  it('linemen drop into their set after the snap', () => {
    const fr = frame({ x: 0, y: 0, z: 0 }, { x: 0, y: 1 });
    const before = linemanPose(fr, 1, 1, 0, null);
    const after = linemanPose(fr, 1, 1, 0, 0.6);
    expect(after.lHip.z).toBeLessThan(before.lHip.z);
    expect(after.lHand.z).toBeGreaterThan(before.lHand.z); // hands punched out
  });

  it('kickoff coverage moves downfield once the kick is under way', () => {
    const ko = { targetY: 180, onside: false };
    const still = sceneFigures(view({ kickoff: ko, sinceLock: null }));
    const running = sceneFigures(view({ kickoff: ko, sinceLock: CONFIG.kickerAnim.contactS + 1.5, sinceContact: 1.5 }));
    const coverY = (figs: ReturnType<typeof sceneFigures>) => figs.slice(0, 10).reduce((a, f) => a + f.pose.lHip.y, 0) / 10;
    expect(coverY(running) - coverY(still)).toBeGreaterThan(20);
    for (const f of running) expect(finite(f.pose)).toBe(true);
  });
});

describe('crowd', () => {
  it('stands for long, pressure kicks and jumps for a home make', () => {
    const calm = crowdMood(view({ pressure: 0.1 }));
    const tense = crowdMood(view({ pressure: 0.9, setup: { ...view().setup, distanceYd: 55 } }));
    expect(tense.stand).toBeGreaterThan(calm.stand);
    const made = crowdMood(view({ made: true, sinceDecide: 0.5, home: true }));
    expect(made.stand).toBe(1);
    expect(made.bounce).toBeGreaterThan(0);
  });

  it('a road crowd sits down when you make it, and jumps when you miss', () => {
    const make = crowdMood(view({ made: true, sinceDecide: 2.5, home: false, pressure: 0.8 }));
    const miss = crowdMood(view({ made: false, sinceDecide: 0.5, home: false }));
    expect(make.bounce).toBe(0);
    expect(make.stand).toBeLessThan(0.5);
    expect(miss.bounce).toBeGreaterThan(0);
  });

  it('reduced motion keeps the crowd still', () => {
    expect(crowdMood(view({ made: true, sinceDecide: 0.5, celebrateT: 1, reduced: true })).bounce).toBe(0);
  });
});

describe('play-by-play', () => {
  const setup = (seed: number, over: Partial<GameSetup> = {}): GameSetup => ({
    level: 'nfl',
    us: team('Hawks', 55),
    them: team('Bears', 50),
    home: true,
    playoff: false,
    weather: 'clear',
    windMph: 4,
    windToDeg: 90,
    kicker: evenSkills(85),
    kickerName: 'Austin Watson',
    trust: 70,
    role: 'starter',
    rival: null,
    autoXp: false,
    seed,
    ...over,
  });

  it('flavour lines leave the game itself unchanged', () => {
    for (let seed = 1; seed < 30; seed++) {
      const a = new GameSim(setup(seed));
      const b = new GameSim(setup(seed, { context: { careerLong: 50, seasonLong: 40, streak: 4, seasonFgm: 10, seasonFga: 12 } }));
      a.simToEnd();
      b.simToEnd();
      expect([b.us, b.them]).toEqual([a.us, a.them]);
    }
  });

  it('calls out a new career long', () => {
    let found = false;
    for (let seed = 1; seed < 200 && !found; seed++) {
      const g = new GameSim(setup(seed, { context: { careerLong: 21, seasonLong: 21, streak: 0, seasonFgm: 0, seasonFga: 0 } }));
      g.simToEnd();
      found = g.lines.some((l) => l.text.includes('new career long'));
    }
    expect(found).toBe(true);
  });

  it('quarter breaks give the score', () => {
    const g = new GameSim(setup(3));
    g.simToEnd();
    const half = g.lines.find((l) => l.text.startsWith('Halftime'));
    expect(half?.text.length).toBeGreaterThan('Halftime.'.length);
  });

  it('stat context reads your streak from the career log', () => {
    const c = newCareer(1, { name: 'A', hometown: 'B', school: 'C', foot: 'R', number: '3' }, 5);
    c.log = [
      { d: 30, made: false, xp: false, stage: 'hs' },
      { d: 33, made: true, xp: false, stage: 'hs' },
      { d: 20, made: true, xp: true, stage: 'hs' },
      { d: 41, made: true, xp: false, stage: 'hs' },
    ];
    expect(statContext(c).streak).toBe(2);
  });
});

describe('big kicks only', () => {
  it('only stops you for long, pressure or clutch field goals', () => {
    const B = CONFIG.career.sim.bigOnly;
    let stops = 0;
    for (let seed = 1; seed < 80; seed++) {
      const g = new GameSim({
        level: 'nfl',
        us: team('Hawks', 50),
        them: team('Bears', 50),
        home: true,
        playoff: false,
        weather: 'clear',
        windMph: 4,
        windToDeg: 90,
        kicker: evenSkills(85),
        kickerName: 'Austin Watson',
        trust: 99,
        role: 'starter',
        rival: null,
        autoXp: true,
        bigOnly: true,
        seed,
      });
      for (let i = 0; i < 400; i++) {
        const step = g.next();
        if (step.kick && !step.kick.xp) {
          stops++;
          const k = step.kick;
          expect(k.distance >= B.minDistance || k.pressure >= B.minPressure || k.gw || k.hurry || k.vouched).toBe(true);
          g.answer(true);
        } else if (step.ask) g.answerAsk(true);
        else if (step.kickoff) g.answerKickoff(step.kickoff.type === 'onside' ? { recovered: false } : { startYd: CONFIG.kickoff.touchbackYd.nfl, quality: 'touchback' });
        if (step.done) break;
      }
    }
    expect(stops).toBeGreaterThan(0);
  });
});
