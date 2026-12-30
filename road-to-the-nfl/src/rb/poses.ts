// How runners, blockers and tacklers move. Poses only; the simulation decides where everyone is.

import { at, build, clamp01, ease, frame, lerp, linemanPose, runPose, rusherPose, type Frame, type Pose } from '../kick/figures';
import type { Vec3 } from '../kick/physics';
import type { Agent } from './run';

export interface Carry {
  pose: Pose;
  ball: Vec3;
  yaw: number;
}

/** The runner with the ball tucked away. side: which arm has it. */
export function carryPose(o: { x: number; y: number }, face: { x: number; y: number }, stride: number, speed: number, side: 1 | -1, hasBall: boolean): Carry {
  const fr = frame({ ...o, z: 0 }, face);
  const pose = runPose(fr, 0.96, stride, speed);
  return tuck(fr, pose, side, hasBall);
}

function tuck(fr: Frame, pose: Pose, side: 1 | -1, hasBall: boolean): Carry {
  const mid = (pose.lSh.z + pose.rSh.z) / 2;
  const lean = (pose.lSh.x + pose.rSh.x) / 2 - fr.origin.x;
  const leanY = (pose.lSh.y + pose.rSh.y) / 2 - fr.origin.y;
  const off = (u: number, v: number, z: number) => {
    const p = at(fr, u, v, 0);
    return { x: p.x + lean, y: p.y + leanY, z };
  };
  const hand = off(side * 0.62, 0.62, mid - 0.95);
  const elbow = off(side * 1.3, -0.25, mid - 1.0);
  if (hasBall) {
    if (side > 0) {
      pose.rHand = hand;
      pose.rElbow = elbow;
    } else {
      pose.lHand = hand;
      pose.lElbow = elbow;
    }
  }
  return { pose, ball: off(side * 0.82, 0.5, mid - 0.82), yaw: Math.atan2(fr.f.y, fr.f.x) - Math.PI / 2 + side * 0.5 };
}

/** Juke: hips low, a hard plant on the outside foot. t 0..1, dir: which way he goes. */
export function jukePose(o: { x: number; y: number }, face: { x: number; y: number }, t: number, dir: number, side: 1 | -1): Carry {
  const fr = frame({ ...o, z: 0 }, face);
  const k = Math.sin(clamp01(t) * Math.PI);
  const pose = build(fr, {
    pelvisU: 0,
    pelvisV: 0,
    pelvisZ: 2.8 - 0.55 * k,
    leanV: 0.6,
    torso: 1.8,
    lFoot: [-0.6 - (dir > 0 ? 1.5 * k : 0), dir > 0 ? 0.2 : 0.9, dir > 0 ? 0 : 0.7 * k],
    rFoot: [0.6 + (dir < 0 ? 1.5 * k : 0), dir < 0 ? 0.2 : 0.9, dir < 0 ? 0 : 0.7 * k],
    lHand: [-1.7, 0.6, 3.6],
    rHand: [1.7, 0.6, 3.6],
    kneeBendL: 0.75,
    kneeBendR: 0.75,
    width: 0.96,
  });
  return tuck(fr, pose, side, true);
}

/** Shoulder down, driving through contact. */
export function truckPose(o: { x: number; y: number }, face: { x: number; y: number }, stride: number, side: 1 | -1): Carry {
  const fr = frame({ ...o, z: 0 }, face);
  const a = stride * Math.PI * 2;
  const pose = build(fr, {
    pelvisU: 0,
    pelvisV: 0,
    pelvisZ: 2.45,
    leanV: 1.5,
    torso: 1.25,
    lFoot: [-0.5, Math.cos(a) * 1.2, Math.max(0, Math.sin(a)) * 0.8],
    rFoot: [0.5, -Math.cos(a) * 1.2, Math.max(0, -Math.sin(a)) * 0.8],
    lHand: [-0.9, 2.3, 3.4],
    rHand: [0.9, 2.3, 3.4],
    kneeBendL: 0.7,
    kneeBendR: 0.7,
    width: 1,
  });
  return tuck(fr, pose, side, true);
}

/** Going to the ground face down. k 0..1. */
export function fallPose(o: { x: number; y: number }, face: { x: number; y: number }, k: number, bulk: number): Pose {
  const fr = frame({ ...o, z: 0 }, face);
  const e = ease(clamp01(k));
  return build(fr, {
    pelvisU: 0,
    pelvisV: 0,
    pelvisZ: lerp(2.5, 0.75, e),
    leanV: lerp(0.8, 1.85, e),
    torso: lerp(1.7, 0.12, e),
    lFoot: [-0.55 * bulk, lerp(-0.6, -2.7, e), lerp(0, 0.35, e)],
    rFoot: [0.6 * bulk, lerp(-1.4, -2.4, e), lerp(0.4, 0.3, e)],
    lHand: [-1.1 * bulk, lerp(1.2, 2.9, e), lerp(3, 0.4, e)],
    rHand: [1.0 * bulk, lerp(1.2, 3.1, e), lerp(3, 0.4, e)],
    kneeBendL: lerp(0.5, 0.05, e),
    kneeBendR: lerp(0.5, 0.05, e),
    width: bulk,
  });
}

/** A diving tackle: off his feet, arms out. */
export function divePose(o: { x: number; y: number }, face: { x: number; y: number }, k: number, bulk: number): Pose {
  const fr = frame({ ...o, z: 0 }, face);
  const e = clamp01(k);
  const z = lerp(2.2, 1.0, e * e);
  return build(fr, {
    pelvisU: 0,
    pelvisV: 0.4,
    pelvisZ: z,
    leanV: 1.75,
    torso: 0.55,
    lFoot: [-0.45 * bulk, -2.4, z * 0.7],
    rFoot: [0.45 * bulk, -2.1, z * 0.45],
    lHand: [-0.55 * bulk, 3.4, z + 0.5],
    rHand: [0.55 * bulk, 3.5, z + 0.3],
    kneeBendL: 0.15,
    kneeBendR: 0.3,
    width: bulk,
  });
}

/** Everyone else, from what the simulation says he is doing. */
export function agentPose(a: Agent, mate: Agent | null, t: number, ballX: number, ballY: number, live: boolean): Pose {
  const sp = Math.hypot(a.vx, a.vy);
  const toBall = { x: ballX - a.x, y: ballY - a.y || 0.01 };
  const o = { x: a.x, y: a.y, z: 0 };
  if (a.state === 'block' && mate) {
    const f = frame(o, { x: mate.x - a.x, y: mate.y - a.y || 0.01 });
    return a.off ? linemanPose(f, a.bulk, t, a.id, 0.7) : rusherPose(f, a.bulk, t, a.id, 0.3, true);
  }
  if (a.state === 'dive') return divePose(o, sp > 1 ? { x: a.vx, y: a.vy } : toBall, 1 - a.timer / 0.35, a.bulk);
  if (a.state === 'down') {
    if (a.off) return runPose(frame(o, toBall), a.bulk, a.stride, 0.15);
    return fallPose(o, sp > 1 ? { x: a.vx, y: a.vy } : toBall, Math.min(1, a.timer * 3 + 0.2), a.bulk);
  }
  if (!live) {
    // Set, waiting on the snap.
    if (a.role === 'QB') return build(frame(o, { x: 0, y: 1 }), { pelvisU: 0, pelvisV: 0, pelvisZ: 2.6, leanV: 0.8, torso: 1.8, lFoot: [-0.6, 0, 0], rFoot: [0.6, -0.3, 0], lHand: [-0.2, 1.3, 2.5], rHand: [0.2, 1.3, 2.3], kneeBendL: 0.5, kneeBendR: 0.5, width: 0.95 });
    if (a.off) return a.role === 'OL' || a.role === 'TE' || a.role === 'FB' ? stance(frame(o, { x: 0, y: 1 }), a.bulk, t, a.id) : runPose(frame(o, { x: 0, y: 1 }), a.bulk, 0.15, 0.25);
    return a.role === 'DL' ? stance(frame(o, { x: 0, y: -1 }), a.bulk, t, a.id) : rusherPose(frame(o, { x: 0, y: -1 }), a.bulk, t, a.id, null);
  }
  return runPose(frame(o, sp > 2 ? { x: a.vx * 0.75 + toBall.x * 0.1, y: a.vy * 0.75 + toBall.y * 0.1 } : toBall), a.bulk, a.stride, Math.min(1, sp / 20));
}

/** Three-point stance. */
function stance(fr: Frame, bulk: number, t: number, seed: number): Pose {
  const b = Math.sin(t * 2 + seed) * 0.03;
  return build(fr, {
    pelvisU: 0,
    pelvisV: -0.6,
    pelvisZ: 2.35 + b,
    leanV: 1.75,
    torso: 0.75,
    lFoot: [-0.85 * bulk, -0.6, 0],
    rFoot: [0.85 * bulk, -1.2, 0],
    lHand: [-0.7 * bulk, 0.4, 1.9],
    rHand: [0.45 * bulk, 1.6, 0.15],
    kneeBendL: 0.7,
    kneeBendR: 0.7,
    width: bulk,
  });
}
