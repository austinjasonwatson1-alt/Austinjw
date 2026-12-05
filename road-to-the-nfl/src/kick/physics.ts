// Kick physics: turns a setup, the player's three inputs and the kicker's ratings
// into a full ball path and a result. No UI code here.
//
// World coordinates, in feet: x is across the field (+ is right, from the kicker's view),
// y is downfield from the holder's spot, z is up. The goalposts stand at y = distance * 3.

import { CONFIG, type LevelKey, type RatingSpec, type Weather } from '../config';
import { Rng } from '../sim/rng';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type Hash = 'L' | 'M' | 'R';

export interface KickSetup {
  level: LevelKey;
  distanceYd: number;
  hash: Hash;
  windMph: number;
  /** Direction the wind blows TOWARD, relative to the field: 0 = at the kicker's back, 90 = left to right, 180 = in the face, 270 = right to left. */
  windToDeg: number;
  weather?: Weather;
  /** Swirling stadium: the wind shifts between your read and the kick. */
  swirl?: boolean;
  /** 0..1 pressure of the moment: the edge rush comes harder. */
  rush?: number;
}

export type Trajectory = 'normal' | 'high' | 'low';

export interface KickerRatings {
  power: number;
  accuracy: number;
  composure: number;
  windControl: number;
  consistency: number;
}

export interface KickInputs {
  /** Where the aim marker sits on the goal line plane, feet from the centre of the uprights. */
  aimXFt: number;
  /** Power meter stop: 0..powerMax, where 1 is the top. */
  power: number;
  /** Accuracy meter stop: -1 (left edge) .. +1 (right edge); 0 is dead centre. */
  accuracy: number;
  /** High kicks clear the rush but hang in the wind; low kicks cut the wind but can be tipped. */
  trajectory?: Trajectory;
}

export type Outcome =
  | 'GOOD'
  | 'GOOD_UPRIGHT'
  | 'GOOD_CROSSBAR'
  | 'WIDE_LEFT'
  | 'WIDE_RIGHT'
  | 'SHORT'
  | 'UPRIGHT_NO'
  | 'CROSSBAR_NO'
  | 'BLOCKED';

export interface KickResult {
  outcome: Outcome;
  made: boolean;
  /** Ball positions sampled at 60 Hz, from contact until it comes to rest. */
  path: Vec3[];
  /** Index into path at which the result is decided (ball reaches the posts, lands, or is blocked). */
  decideIndex: number;
  /** Where the ball crossed the goal plane, if it got there in the air. */
  crossXFt: number | null;
  crossZFt: number | null;
  /** How far the kick would have been good from: where it came down through crossbar height, in yards from the spot. */
  carryYd: number;
  /** For wide kicks, feet outside the upright. */
  missByFt: number;
  /** For short kicks, yards short. */
  shortByYd: number;
  inSweetSpot: boolean;
  /** Close call at the posts: worth slow motion. */
  slowMo: boolean;
  /** Signed meter units beyond the sweet spot (negative = left). 0 when inside. */
  strikeMiss: number;
  windActualMph: number;
  /** Set when this was a kickoff or onside kick. */
  ko?: KickoffInfo;
}

export type KickoffType = 'deep' | 'pin' | 'onside';

export interface KickoffInfo {
  type: KickoffType;
  landYd: number; // yards downfield from the tee
  landXFt: number;
  hangS: number;
  outOfBounds: boolean;
  touchback: boolean;
  startYd: number; // the receiving team's own yard line after the play
  recovered: boolean; // onside kicks
  good: boolean; // a good result for the kicking team
  call: string;
  sub: string;
}

export const MPH_TO_FTS = 5280 / 3600;
const SAMPLE_EVERY = Math.round(1 / 60 / CONFIG.physics.dtS); // 240 Hz sim → 60 Hz path

export function rate(rating: number, spec: RatingSpec): number {
  const r = Math.max(1, Math.min(99, rating));
  return spec.r40 + ((spec.r99 - spec.r40) * (r - 40)) / 59;
}

export const goalPlaneY = (distanceYd: number) => distanceYd * 3;

export function kickSpotX(level: LevelKey, hash: Hash): number {
  const half = CONFIG.levels[level].hashWidthFt / 2;
  return hash === 'L' ? -half : hash === 'R' ? half : 0;
}

export function windVectorFtS(mph: number, toDeg: number): { x: number; y: number } {
  const a = (toDeg * Math.PI) / 180;
  return { x: Math.sin(a) * mph * MPH_TO_FTS, y: Math.cos(a) * mph * MPH_TO_FTS };
}

export const maxRangeYd = (k: KickerRatings) => rate(k.power, CONFIG.ratings.maxRangeYd);

/** Calm-day range after the weather takes its cut (Power shields part of it). */
export function weatherRangeYd(k: KickerRatings, weather: Weather = 'clear'): number {
  const loss = 1 - CONFIG.weather[weather].range;
  return maxRangeYd(k) * (1 - loss * rate(k.power, CONFIG.weather.powerShield));
}

export function sweetSpotHalf(k: KickerRatings, power: number, weather: Weather = 'clear'): number {
  const m = CONFIG.meters;
  const base = Math.max(0.02, rate(k.accuracy, CONFIG.ratings.sweetSpotHalf) * CONFIG.weather[weather].sweet);
  const over = Math.max(0, Math.min(1, (power - 1) / (m.powerMax - 1)));
  return base * (1 - m.overdriveSweetSpotShrink * over);
}

export function powerSpeedFrac(power: number): number {
  const m = CONFIG.meters;
  const p = Math.max(0, Math.min(m.powerMax, power));
  if (p <= 1) return m.powerMinSpeedFrac + (1 - m.powerMinSpeedFrac) * p;
  return 1 + (p - 1) * m.overdriveSpeedGain;
}

// ---------------------------------------------------------------------------
// Integrator

interface State {
  t: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

interface FlightOpts {
  windX: number;
  windY: number;
  hookAccel: number; // + curves right
  v0: number; // for scaling the hook with speed
  bounce: boolean; // keep going through ground bounces
  stopAtY?: number; // stop as soon as the ball reaches this y
  maxT: number;
}

interface FlightRun {
  samples: State[]; // at dtS
  firstGroundIndex: number; // index of the first sample at/below ground, or -1
}

function integrate(start: State, o: FlightOpts): FlightRun {
  const P = CONFIG.physics;
  const dt = P.dtS;
  const out: State[] = [start];
  let s = { ...start };
  let bounces = 0;
  let firstGroundIndex = -1;
  let resting = false;

  while (s.t < o.maxT) {
    if (resting) {
      s = { ...s, t: s.t + dt };
      out.push(s);
      if (s.t - out[firstGroundIndex].t > 1.2) break;
      continue;
    }
    const rx = s.vx - o.windX;
    const ry = s.vy - o.windY;
    const rz = s.vz;
    const rs = Math.hypot(rx, ry, rz);
    let ax = -P.dragK * rs * rx;
    let ay = -P.dragK * rs * ry;
    const az = -P.gravityFtS2 - P.dragK * rs * rz;
    if (o.hookAccel !== 0) {
      const h = Math.hypot(s.vx, s.vy) || 1;
      const sp = Math.hypot(s.vx, s.vy, s.vz) / o.v0;
      ax += o.hookAccel * sp * (s.vy / h);
      ay += o.hookAccel * sp * (-s.vx / h);
    }
    const vx = s.vx + ax * dt;
    const vy = s.vy + ay * dt;
    const vz = s.vz + az * dt;
    s = { t: s.t + dt, x: s.x + vx * dt, y: s.y + vy * dt, z: s.z + vz * dt, vx, vy, vz };

    if (s.z <= 0 && s.vz < 0) {
      if (firstGroundIndex < 0) firstGroundIndex = out.length;
      if (!o.bounce) {
        out.push({ ...s, z: 0 });
        break;
      }
      bounces++;
      const fr = P.groundFriction;
      s = { ...s, z: 0, vz: -s.vz * P.groundRestitution, vx: s.vx * fr, vy: s.vy * fr };
      o = { ...o, hookAccel: 0 };
      if (bounces > P.maxGroundBounces || Math.hypot(s.vx, s.vy, s.vz) < 4) {
        s = { ...s, vx: 0, vy: 0, vz: 0 };
        resting = true;
      }
    }
    out.push(s);
    if (o.stopAtY !== undefined && s.y >= o.stopAtY) break;
  }
  return { samples: out, firstGroundIndex };
}

function launchState(x0: number, dirRad: number, v0: number, angleDeg = CONFIG.physics.launchAngleDeg): State {
  const e = (angleDeg * Math.PI) / 180;
  const h = v0 * Math.cos(e);
  return { t: 0, x: x0, y: 0, z: 0, vx: h * Math.sin(dirRad), vy: h * Math.cos(dirRad), vz: v0 * Math.sin(e) };
}

/** Height (ft) at which a straight, calm, full-speed kick passes y = planeY; very negative if it lands first. */
function heightAtPlane(v0: number, planeY: number): number {
  const run = integrate(launchState(0, 0, v0), {
    windX: 0,
    windY: 0,
    hookAccel: 0,
    v0,
    bounce: false,
    stopAtY: planeY,
    maxT: CONFIG.physics.maxFlightS,
  });
  const n = run.samples.length;
  const last = run.samples[n - 1];
  if (last.y < planeY) return -1000 + last.y;
  const prev = run.samples[n - 2];
  const f = (planeY - prev.y) / (last.y - prev.y);
  return prev.z + (last.z - prev.z) * f;
}

const speedCache = new Map<number, number>();

/** Launch speed (ft/s) at which a calm, dead-straight kick just clears the crossbar from rangeYd. */
export function launchSpeedForRange(rangeYd: number): number {
  const key = Math.round(rangeYd * 100);
  const hit = speedCache.get(key);
  if (hit !== undefined) return hit;
  let lo = 20;
  let hi = 300;
  const plane = rangeYd * 3;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (heightAtPlane(mid, plane) > CONFIG.field.crossbarHeightFt) hi = mid;
    else lo = mid;
  }
  const v = (lo + hi) / 2;
  speedCache.set(key, v);
  return v;
}

function interpAt(a: State, b: State, f: number): State {
  const l = (p: number, q: number) => p + (q - p) * f;
  return { t: l(a.t, b.t), x: l(a.x, b.x), y: l(a.y, b.y), z: l(a.z, b.z), vx: l(a.vx, b.vx), vy: l(a.vy, b.vy), vz: l(a.vz, b.vz) };
}

function toPath(samples: State[]): Vec3[] {
  const path: Vec3[] = [];
  for (let i = 0; i < samples.length; i += SAMPLE_EVERY) {
    const s = samples[i];
    path.push({ x: s.x, y: s.y, z: s.z });
  }
  const last = samples[samples.length - 1];
  path.push({ x: last.x, y: last.y, z: last.z });
  return path;
}

// ---------------------------------------------------------------------------
// Resolving a kick

export function resolveKick(setup: KickSetup, input: KickInputs, kicker: KickerRatings, rng: Rng): KickResult {
  const P = CONFIG.physics;
  const S = CONFIG.strike;
  const level = CONFIG.levels[setup.level];
  const crossbar = CONFIG.field.crossbarHeightFt;
  const planeY = goalPlaneY(setup.distanceYd);
  const half = level.uprightWidthFt / 2;
  const cr = P.ballContactRadiusFt;
  const x0 = kickSpotX(setup.level, setup.hash);

  // Wind: the displayed number is close, not exact.
  const T = CONFIG.trajectory[input.trajectory ?? 'normal'];
  const swirl = setup.swirl ? CONFIG.wind.swirl : null;
  const windActualMph = Math.max(0, setup.windMph * (1 + (swirl ? swirl.gustSigma : CONFIG.wind.gustSigma) * rng.normal()));
  const windDir = setup.windToDeg + (swirl ? swirl.dirJitterDeg : CONFIG.wind.dirJitterDeg) * rng.normal();
  const windPush = CONFIG.wind.effectScale * rate(kicker.windControl, CONFIG.ratings.windEffect) * T.windMult;
  const w = windVectorFtS(windActualMph * windPush, windDir);

  // Strike quality from the accuracy meter.
  const s = sweetSpotHalf(kicker, input.power, setup.weather);
  const e = Math.max(-1, Math.min(1, input.accuracy));
  const inSweetSpot = Math.abs(e) <= s;
  const beyond = inSweetSpot ? 0 : Math.sign(e) * (Math.abs(e) - s);
  let errDeg = inSweetSpot ? (e / s) * S.insideMaxErrDeg : Math.sign(e) * S.insideMaxErrDeg + beyond * S.outsideErrDegPerUnit;
  errDeg += rng.normal() * rate(kicker.consistency, CONFIG.ratings.driftSigmaDeg);
  const hookAccel = beyond * S.hookAccelPerUnit;

  const v0 = launchSpeedForRange(weatherRangeYd(kicker, setup.weather)) * powerSpeedFrac(input.power) * (CONFIG.trajectory[input.trajectory ?? 'normal'].speedMult);
  const aimDir = Math.atan2(input.aimXFt - x0, planeY);
  const dir = aimDir + (errDeg * Math.PI) / 180;

  const blockChance = (CONFIG.block.baseChance + Math.max(0, setup.distanceYd - 40) * CONFIG.block.perYardOver40) * T.blockMult * (1 + (setup.rush ?? 0) * CONFIG.block.rushMult);
  const angle = T.angleDeg;
  const blocked = rng.next() < blockChance;

  const common = { windActualMph, inSweetSpot, strikeMiss: beyond, slowMo: false };

  if (blocked) {
    const blockY = CONFIG.field.snapDepthYd * 3 - 6;
    const up = integrate(launchState(x0, dir, v0, angle), { windX: w.x, windY: w.y, hookAccel: 0, v0, bounce: false, stopAtY: blockY, maxT: 1 });
    const at = up.samples[up.samples.length - 1];
    const deflect: State = { ...at, vx: rng.range(-14, 14), vy: -rng.range(6, 16), vz: rng.range(4, 14) };
    const down = integrate(deflect, { windX: 0, windY: 0, hookAccel: 0, v0, bounce: true, maxT: at.t + 4 });
    const samples = up.samples.concat(down.samples.slice(1));
    return {
      ...common,
      outcome: 'BLOCKED',
      made: false,
      path: toPath(samples),
      decideIndex: Math.floor((up.samples.length - 1) / SAMPLE_EVERY),
      crossXFt: null,
      crossZFt: null,
      carryYd: 0,
      missByFt: 0,
      shortByYd: setup.distanceYd,
    };
  }

  const flight = integrate(launchState(x0, dir, v0, angle), {
    windX: w.x,
    windY: w.y,
    hookAccel,
    v0,
    bounce: true,
    maxT: P.maxFlightS,
  });
  const smp = flight.samples;
  const airEnd = flight.firstGroundIndex < 0 ? smp.length - 1 : flight.firstGroundIndex;

  // Carry: where the ball comes back down through crossbar height.
  let carryYd = 0;
  for (let i = 1; i <= airEnd; i++) {
    if (smp[i - 1].z >= crossbar && smp[i].z < crossbar && smp[i].vz < 0) {
      const f = (smp[i - 1].z - crossbar) / (smp[i - 1].z - smp[i].z);
      carryYd = (smp[i - 1].y + (smp[i].y - smp[i - 1].y) * f) / 3;
      break;
    }
  }
  if (carryYd === 0 && smp[airEnd].z >= crossbar) carryYd = smp[airEnd].y / 3;

  // Crossing of the goal plane while airborne.
  let crossI = -1;
  for (let i = 1; i <= airEnd; i++) {
    if (smp[i].y >= planeY) {
      crossI = i;
      break;
    }
  }

  const base = { ...common, carryYd };

  if (crossI < 0) {
    return {
      ...base,
      outcome: 'SHORT',
      made: false,
      path: toPath(smp),
      decideIndex: Math.floor(airEnd / SAMPLE_EVERY),
      crossXFt: null,
      crossZFt: null,
      missByFt: 0,
      shortByYd: Math.max(0.5, setup.distanceYd - carryYd),
    };
  }

  const a = smp[crossI - 1];
  const b = smp[crossI];
  const at = interpAt(a, b, (planeY - a.y) / (b.y - a.y));
  const ax = Math.abs(at.x);
  const decideIndex = Math.floor(crossI / SAMPLE_EVERY);

  let outcome: Outcome;
  let contact: 'upright' | 'crossbar' | null = null;
  if (at.z < crossbar - cr) {
    outcome = ax > half + 3 ? (at.x < 0 ? 'WIDE_LEFT' : 'WIDE_RIGHT') : 'SHORT';
  } else if (Math.abs(ax - half) <= cr) {
    contact = 'upright';
    const pIn = Math.max(0, Math.min(1, 0.5 + (0.5 * (half - ax)) / cr));
    outcome = rng.next() < pIn ? 'GOOD_UPRIGHT' : 'UPRIGHT_NO';
  } else if (Math.abs(at.z - crossbar) <= cr && ax < half) {
    contact = 'crossbar';
    const pOver = Math.max(0, Math.min(1, 0.5 + (0.5 * (at.z - crossbar)) / cr));
    outcome = rng.next() < pOver ? 'GOOD_CROSSBAR' : 'CROSSBAR_NO';
  } else if (ax < half) {
    outcome = 'GOOD';
  } else {
    outcome = at.x < 0 ? 'WIDE_LEFT' : 'WIDE_RIGHT';
  }

  let samples = smp;
  if (contact) {
    const side = Math.sign(at.x) || 1;
    const vy = Math.abs(at.vy);
    let v: Pick<State, 'vx' | 'vy' | 'vz'>;
    if (outcome === 'GOOD_UPRIGHT') v = { vx: -side * vy * 0.25, vy: vy * 0.35, vz: at.vz * 0.5 };
    else if (outcome === 'UPRIGHT_NO') v = { vx: side * vy * 0.3, vy: -vy * 0.3, vz: at.vz * 0.5 };
    else if (outcome === 'GOOD_CROSSBAR') v = { vx: at.vx * 0.5, vy: vy * 0.35, vz: Math.abs(at.vz) * 0.4 + 4 };
    else v = { vx: at.vx * 0.5, vy: -vy * 0.35, vz: Math.abs(at.vz) * 0.5 + 3 };
    const after = integrate({ ...at, ...v }, { windX: w.x, windY: w.y, hookAccel: 0, v0, bounce: true, maxT: at.t + 4 });
    samples = smp.slice(0, crossI).concat(after.samples);
  }

  let margin = Infinity;
  if (at.z > crossbar - cr) margin = Math.abs(ax - half);
  if (ax < half + cr) margin = Math.min(margin, Math.abs(at.z - crossbar));
  const slowMo = contact !== null || margin < CONFIG.slowMo.marginFt;

  const made = outcome === 'GOOD' || outcome === 'GOOD_UPRIGHT' || outcome === 'GOOD_CROSSBAR';
  return {
    ...base,
    slowMo,
    outcome,
    made,
    path: toPath(samples),
    decideIndex,
    crossXFt: at.x,
    crossZFt: at.z,
    missByFt: outcome === 'WIDE_LEFT' || outcome === 'WIDE_RIGHT' ? Math.max(0.1, ax - half) : 0,
    shortByYd: outcome === 'SHORT' ? Math.max(0.5, setup.distanceYd - carryYd) : 0,
  };
}

export function describeWind(mph: number, toDeg: number): string {
  if (mph < 1) return 'Calm';
  const a = (toDeg * Math.PI) / 180;
  const along = Math.cos(a);
  const cross = Math.sin(a);
  const parts: string[] = [];
  if (along < -0.38) parts.push('In your face');
  if (along > 0.38) parts.push('At your back');
  if (cross > 0.38) parts.push('left to right');
  if (cross < -0.38) parts.push('right to left');
  const txt = parts.join(', ');
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

// ---------------------------------------------------------------------------
// Kickoffs and onside kicks. The ball is on a tee at y = 0 (your own 35 or 40).

export function kickoffGoalLineYd(level: LevelKey): number {
  return 100 - CONFIG.kickoff.spotYd[level];
}

export function resolveKickoff(setup: KickSetup, input: KickInputs, kicker: KickerRatings, rng: Rng, type: KickoffType): KickResult {
  const K = CONFIG.kickoff;
  const S = CONFIG.strike;
  const goalLine = kickoffGoalLineYd(setup.level);
  const T = CONFIG.trajectory[input.trajectory ?? 'normal'];
  const windActualMph = Math.max(0, setup.windMph * (1 + CONFIG.wind.gustSigma * rng.normal()));
  const windPush = CONFIG.wind.effectScale * rate(kicker.windControl, CONFIG.ratings.windEffect) * T.windMult;
  const w = windVectorFtS(windActualMph * windPush, setup.windToDeg + CONFIG.wind.dirJitterDeg * rng.normal());

  const sHalf = sweetSpotHalf(kicker, input.power, setup.weather);
  const e = Math.max(-1, Math.min(1, input.accuracy));
  const inSweetSpot = Math.abs(e) <= sHalf;
  const beyond = inSweetSpot ? 0 : Math.sign(e) * (Math.abs(e) - sHalf);
  let errDeg = inSweetSpot ? (e / sHalf) * S.insideMaxErrDeg : Math.sign(e) * S.insideMaxErrDeg + beyond * S.outsideErrDegPerUnit;
  errDeg += rng.normal() * rate(kicker.consistency, CONFIG.ratings.driftSigmaDeg);
  const dir = Math.atan2(input.aimXFt, (type === 'onside' ? 12 : goalLine) * 3) + (errDeg * Math.PI) / 180;
  const full = launchSpeedForRange(weatherRangeYd(kicker, setup.weather));
  const half = CONFIG.field.halfWidthFt;

  if (type === 'onside') {
    const O = K.onside;
    // A soft, bouncing ball: it has to go 10 yards, and not much more.
    const v0 = 42 + 62 * Math.min(1, input.power);
    const run = integrate(launchState(0, dir, v0, 9), { windX: 0, windY: 0, hookAccel: 0, v0, bounce: true, maxT: 4 });
    const end = run.samples[run.samples.length - 1];
    const inBand = input.power >= O.powerBand[0] && input.power <= O.powerBand[1];
    const tooShort = input.power < O.powerBand[0] - 0.08;
    const oob = Math.abs(end.x) > half;
    const p = tooShort || oob ? 0 : O.base + (inBand ? O.bandBonus : 0) + (inSweetSpot ? O.strikeBonus : 0);
    const recovered = rng.next() < p;
    const call = recovered ? 'RECOVERED!' : tooShort ? "DIDN'T GO TEN YARDS" : oob ? 'OUT OF BOUNDS' : 'THEY FALL ON IT';
    const sub = recovered
      ? 'A perfect hop, and your team comes up with it'
      : tooShort
        ? 'Too soft. It has to travel ten yards'
        : `${inBand ? 'Good pace' : input.power > O.powerBand[1] ? 'Hit it too hard' : 'A little soft'} · ${inSweetSpot ? 'clean strike' : 'mishit'} · ${Math.round(p * 100)}% chance`;
    const path = toPath(run.samples);
    return {
      outcome: recovered ? 'GOOD' : 'SHORT',
      made: recovered,
      path,
      decideIndex: Math.min(path.length - 1, Math.floor(path.length * 0.75)),
      crossXFt: null,
      crossZFt: null,
      carryYd: end.y / 3,
      missByFt: 0,
      shortByYd: 0,
      inSweetSpot,
      strikeMiss: beyond,
      slowMo: false,
      windActualMph,
      ko: { type, landYd: end.y / 3, landXFt: end.x, hangS: 0, outOfBounds: oob, touchback: false, startYd: K.onside.lostStartYd, recovered, good: recovered, call, sub },
    };
  }

  const v0 = full * powerSpeedFrac(input.power) * K.speedMult * T.speedMult;
  const run = integrate(launchState(0, dir, v0, T.angleDeg + K.angleBonusDeg), { windX: w.x, windY: w.y, hookAccel: beyond * S.hookAccelPerUnit, v0, bounce: true, maxT: 9 });
  const gi = run.firstGroundIndex < 0 ? run.samples.length - 1 : run.firstGroundIndex;
  const land = run.samples[gi];
  const landYd = land.y / 3;
  const oob = Math.abs(land.x) > half && landYd < goalLine + 10;
  const touchback = !oob && landYd >= goalLine;
  let startYd: number;
  let call: string;
  let sub: string;
  let good: boolean;
  if (oob) {
    startYd = K.outOfBoundsYd[setup.level];
    call = 'OUT OF BOUNDS';
    sub = `Penalty. They start at their own ${startYd}`;
    good = false;
  } else if (touchback) {
    startYd = K.touchbackYd[setup.level];
    call = 'TOUCHBACK';
    sub = `Into the end zone. They start at their own ${startYd}`;
    good = true;
  } else {
    const corner = Math.abs(land.x) >= half - K.cornerFt;
    let ret = rng.range(K.returnYd[0], K.returnYd[1]) - (corner ? K.cornerSave : 0) - Math.max(0, land.t - 3.6) * K.hangSavePerS;
    const big = rng.next() < K.bigReturnChance * (corner ? 0.4 : 1);
    if (big) ret += rng.range(18, 40);
    ret = Math.max(2, ret);
    startYd = Math.round(Math.min(95, goalLine - landYd + ret));
    const tb = K.touchbackYd[setup.level];
    good = startYd < tb;
    call = startYd <= tb - 8 ? `PINNED AT THE ${startYd}!` : big ? `BIG RETURN TO THE ${startYd}` : `RETURNED TO THE ${startYd}`;
    sub = `Landed at the ${Math.max(1, Math.round(goalLine - landYd))}${corner ? ', in the corner' : ''} · ${land.t.toFixed(1)}s hang time`;
  }
  const path = toPath(run.samples);
  return {
    outcome: good ? 'GOOD' : 'SHORT',
    made: good,
    path,
    decideIndex: Math.min(path.length - 1, Math.floor(gi / SAMPLE_EVERY)),
    crossXFt: null,
    crossZFt: null,
    carryYd: landYd,
    missByFt: 0,
    shortByYd: 0,
    inSweetSpot,
    strikeMiss: beyond,
    slowMo: false,
    windActualMph,
    ko: { type, landYd, landXFt: land.x, hangS: land.t, outOfBounds: oob, touchback, startYd, recovered: false, good, call, sub },
  };
}
