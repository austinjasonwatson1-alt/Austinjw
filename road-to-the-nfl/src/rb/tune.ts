// Every number worth tuning in the running back game.

import type { LevelKey } from '../config';

export const RB = {
  run: {
    dt: 1 / 60,
    backfieldY: -21, // the back lines up seven yards deep
    handoffS: 0.55,
    handoffY: -11,
    maxS: 16,
    pace: 0.78, // how fast the clock on a play runs for a person; simmed runs don't care
    fieldHalf: 80,
    // The runner, by rating (40 → 99)
    topSpeed: { r40: 25.0, r99: 30.6 }, // ft/s on a burst
    cruise: 0.86, // share of top speed without a burst
    accel: { r40: 21, r99: 34 },
    lateral: { r40: 13, r99: 20 }, // sideways speed when steering hard
    lateralAccel: { r40: 46, r99: 92 },
    burstS: { r40: 1.5, r99: 2.7 }, // seconds of burst in the tank
    burstRefill: 0.22,
    patience: 0.42, // share of top speed while holding back
    // Moves
    moveCooldown: 1.0,
    jukeFt: 7.5,
    jukeS: 0.28,
    jukeRange: 11,
    jukeOdds: { r40: 0.24, r99: 0.66 },
    spinS: 0.5,
    spinMult: { r40: 0.72, r99: 0.4 }, // tackle odds while spinning
    truckS: 0.6,
    truckMult: { r40: 0.86, r99: 0.44 },
    repeat: 0.8, // each extra move in one run works this much as well
    // Contact
    reach: 3,
    tackle: 1.0, // a free defender, square on, against a 40-power back
    breakPower: 0.33, // taken off by 99 power
    breakSpeed: 0.12, // taken off at full speed
    armTackle: 0.42, // reaching out of a block
    chase: 0.86, // from behind
    stumble: 0.55, // speed kept after breaking one
    fallFwd: [0.6, 3.6], // feet gained falling forward, by power
    fumble: { r40: 0.02, r99: 0.0035 }, // per carry that ends in a tackle
  },
  // How good the other ten and the eleven across are, by level. College is by team strength too.
  level: {
    hs: { def: 44, spread: 8, line: 50 },
    college: { def: 63, spread: 8, line: 63 },
    nfl: { def: 78, spread: 7, line: 77 },
  } satisfies Record<LevelKey, { def: number; spread: number; line: number }>,
  def: {
    speed: { DL: [20.5, 25.5], LB: [24.5, 29.3], CB: [27.5, 32.2], S: [26.8, 31.6] } as Record<string, [number, number]>,
    accel: 34,
    breakDown: 40, // extra change of direction when he squares you up
    fillY: 5, // where linebackers meet you if you haven't hit the line yet
    leverage: 0.45,
    cushion: 18, // how far the deep safety stays over the top
    react: [0.42, 0.2], // seconds before a linebacker reads the play (rating 40, 99)
    blockHold: 1.45,
    blown: 0.13, // chance a block on the line is beaten at once // seconds an even block lasts, on average
    shedSd: 0.55,
    spaceHold: 0.38, // blocks on linebackers and defensive backs last this share as long
  },
  attention: { hs: 0.3, college: 0.5, nfl: 1.0 } as Record<LevelKey, number>, // how hard defenses load up when you're better than the level
  game: {
    keyCarries: 8, // carries a game that come to you (big moments can add a few)
    runShare: { hs: 0.56, college: 0.46, nfl: 0.41 } as Record<LevelKey, number>,
    passMean: { hs: 9.4, college: 9, nfl: 8.6 } as Record<LevelKey, number>,
    oppTd: { hs: 0.18, college: 0.2, nfl: 0.18 } as Record<LevelKey, number>,
  },
  difficulty: {
    easy: { label: 'Easy', blurb: 'Blocks last longer and defenders are a step slower.', def: -9, hold: 1.2, speed: 0.95 },
    normal: { label: 'Normal', blurb: 'The game as designed.', def: 0, hold: 1, speed: 1 },
    hard: { label: 'Hard', blurb: 'Defenders read it faster, hit harder and shed blocks sooner.', def: 9, hold: 0.86, speed: 1.035 },
  },
  career: {
    games: { hs: 10, college: 12, nfl: 17 } as Record<LevelKey, number>,
    playoffWins: { hs: 7, college: 10 },
    bowlWins: 6,
    seeds: 7,
    rounds: {
      hs: ['State Quarterfinal', 'State Semifinal', 'State Championship'],
      college: ['Playoff Quarterfinal', 'Playoff Semifinal', 'National Championship'],
      nfl: ['Wild Card', 'Divisional Round', 'Conference Championship', 'Super Bowl'],
    } as Record<LevelKey, string[]>,
    edge: { hs: 10, college: 10, nfl: 6 } as Record<LevelKey, number>,
    // Skill points: a base, then yards, touchdowns and wins
    pts: { base: 0.9, perYard: { hs: 1 / 46, college: 1 / 46, nfl: 1 / 62 } as Record<LevelKey, number>, td: 0.5, win: 0.3, reps: 0.7, honor: 3, title: 6, record: 3 },
    fadeAge: 28, // speed and agility start to go
    fadeMiles: 1900, // NFL carries before the tread wears faster
    injury: 0.022, // chance per 20 carries when fresh
  },
  vision: { slow: 0.55, forS: { r40: 0.35, r99: 1.5 } }, // the game slows as you reach the line
};

export type Difficulty = keyof typeof RB.difficulty;
export const rate = (r: number, s: { r40: number; r99: number }) => s.r40 + ((s.r99 - s.r40) * (Math.max(20, Math.min(99, r)) - 40)) / 59;
