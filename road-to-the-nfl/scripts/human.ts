// A model of a person at the controls: reads the wind roughly, aims roughly, and stops both meters a
// little early or late. Used by humanprobe.ts to see how each difficulty plays for real people.
//
// timing: spread of the button press around the right moment, in seconds. People stopping a moving
// marker are typically 25-80 ms off, so that is the range covered here.

import { CONFIG } from '../src/config';
import { resolveKick, maxRangeYd, weatherRangeYd, rate, type KickInputs, type KickerRatings, type KickSetup } from '../src/kick/physics';
import { applyDifficulty, type Difficulty } from '../src/career/story';
import { Rng } from '../src/sim/rng';

export interface Player {
  name: string;
  timing: number; // seconds, standard deviation
  windMean: number; // share of the needed wind correction they make
  windSd: number;
  aimSdFt: number;
  snapSave: number; // how often they save a bad snap
}

export const PLAYERS: Player[] = [
  { name: 'casual', timing: 0.07, windMean: 0.55, windSd: 0.35, aimSdFt: 1.6, snapSave: 0.75 },
  { name: 'average', timing: 0.045, windMean: 0.8, windSd: 0.22, aimSdFt: 0.9, snapSave: 0.9 },
  { name: 'sharp', timing: 0.028, windMean: 0.95, windSd: 0.12, aimSdFt: 0.5, snapSave: 0.97 },
];

const quiet = { normal: () => 0, next: () => 0.999, range: (a: number, b: number) => (a + b) / 2 } as unknown as Rng;

/** Play one kick the way this person would. pressure and icing speed up and shake the meters as in KickScene. */
export function humanKick(p: Player, setup: KickSetup, base: KickerRatings, difficulty: Difficulty, rng: Rng, pressure = 0, iced = false): boolean {
  const k = applyDifficulty(base, difficulty);
  const M = CONFIG.meters;
  const cf = rate(k.composure, CONFIG.pressure.composureFactor);
  const eff = Math.min(1, pressure * cf);
  const speed = (1 + eff * CONFIG.pressure.speedGain + (iced ? CONFIG.icing.speedGain * cf : 0)) * CONFIG.difficulty[difficulty].meterSpeed;

  // Aim: where a clean kick would end up, corrected by as much of the drift as they judge.
  const x0 = resolveKick({ ...setup, windMph: 0, rush: 0 }, { aimXFt: 0, power: 1, accuracy: 0, trajectory: 'normal' }, k, quiet).crossXFt ?? 0;
  const drift = (resolveKick({ ...setup, rush: 0 }, { aimXFt: 0, power: 1, accuracy: 0, trajectory: 'normal' }, k, quiet).crossXFt ?? x0) - x0;
  const aim = -drift * (p.windMean + p.windSd * rng.normal()) + p.aimSdFt * rng.normal();

  // Power: stop on the white line, or past it when the kick is near the edge of the leg.
  const long = setup.distanceYd > weatherRangeYd(k, setup.weather) - 2;
  const power = Math.max(0.3, Math.min(M.powerMax, (long ? 1.07 : 1) + (p.timing * speed * rng.normal()) / M.powerFillS));

  // Accuracy: the marker crosses the bar in accuracySweepS.
  const wobble = eff * CONFIG.pressure.shake * (Math.sin(rng.next() * 6.28) + 0.6 * Math.sin(rng.next() * 6.28));
  let acc = p.timing * rng.normal() * (2 / M.accuracySweepS) * speed + wobble;
  let powerScale = 1;
  const S = CONFIG.story.snap;
  const wet = setup.weather === 'rain' || setup.weather === 'snow';
  if (rng.next() < (wet ? S.badWeather : S.chance)) {
    const saved = rng.next() < p.snapSave;
    acc += (rng.next() < 0.5 ? -1 : 1) * (saved ? S.recoveredShift : S.botchedShift);
    if (!saved) powerScale = 0.92;
  }
  const inputs: KickInputs = { aimXFt: aim, power: power * powerScale, accuracy: Math.max(-1, Math.min(1, acc)), trajectory: 'normal' };
  return resolveKick({ ...setup, rush: eff }, inputs, k, rng).made;
}

export { maxRangeYd };
