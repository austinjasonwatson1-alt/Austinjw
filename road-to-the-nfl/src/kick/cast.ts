// Who is on the field each frame and how they move: the protection, the rush, the holder, the
// kicker, kickoff coverage, teammates mobbing you, and how the crowd behaves. Shared by the 2D and
// 3D renderers.

import { CONFIG } from '../config';
import { goalPlaneY, kickSpotX } from './physics';
import { at, celebratePose, frame, holderPose, kickerPose, mirrorFrame, mirrorPose, linemanPose, rusherPose, runPose, type Figure } from './figures';
import type { SceneView } from './render';

export type SceneFigure = Figure & { id: string; close?: boolean }; // close: near the lens, draw the fine detail

/** Feet covered by a sprinter t seconds after starting: accelerates to about 27 ft/s. */
function runDistance(t: number): number {
  const top = 27;
  const acc = 0.7;
  const tt = Math.min(t, 4.5);
  return tt < acc ? (top / (2 * acc)) * tt * tt : top * (acc / 2) + top * (tt - acc);
}

/**
 * How the crowd is behaving: stand 0..1 is the share of fans on their feet, bounce 0..1 how hard
 * they are jumping. Shared by the 2D and 3D crowds.
 */
export function crowdMood(v: SceneView): { stand: number; bounce: number } {
  if (v.run) return v.run.mood;
  const home = v.home ?? true;
  const long = Math.max(0, Math.min(1, (v.setup.distanceYd - 45) / 15));
  let stand = Math.min(1, v.pressure * 0.75 + long * 0.45);
  if (v.phase === 'flight') stand = Math.min(1, stand + 0.35);
  let bounce = 0;
  if (v.made !== null && v.sinceDecide !== null && !v.kickoff) {
    const d = v.sinceDecide;
    const theirs = v.made === home; // the home crowd got what it wanted
    if (theirs) {
      stand = 1;
      bounce = (v.celebrateT !== null ? 1 : 0.6) * Math.max(0.25, 1 - d / 5);
    } else {
      // Deflate: sit back down over a couple of seconds.
      stand = stand * Math.max(0.1, 1 - d / 2);
    }
  }
  if (v.celebrateT !== null) {
    stand = 1;
    bounce = 1;
  }
  if (v.reduced) bounce = 0;
  return { stand, bounce };
}

/** Every player in the scene this frame, with poses. Shared by the 2D and 3D renderers. */
export function sceneFigures(v: SceneView): SceneFigure[] {
  if (v.run) return v.run.figs;
  const planeY = goalPlaneY(v.setup.distanceYd);
  const x0 = kickSpotX(v.setup.level, v.setup.hash);
  const los = CONFIG.field.snapDepthYd * 3;
  const dir = { x: -x0, y: planeY };
  const P = { team: v.teamKit, opponent: v.oppKit, kickerNumber: v.kickerNumber, kickerName: v.kickerName };
  const out: SceneFigure[] = [];
  const addFig = (fig: Figure) => out.push({ ...fig, id: `f${out.length}` });
  const lineFrame = (u: number, vOff: number, facing: 1 | -1) => {
    const base = frame({ x: x0, y: 0, z: 0 }, dir);
    return frame(at(base, u, los + vOff, 0), { x: dir.x * facing, y: dir.y * facing });
  };
  const rushK = v.sinceLock === null ? null : v.sinceLock - 0.25 < 0 ? null : v.sinceLock - 0.25;
  const snapT = v.sinceLock === null ? null : Math.max(0, v.sinceLock - 0.2);
  // Protection: wing, five interior linemen and the snapper, wing (we see their backs).
  // In a big moment they sprint back and mob the kicker.
  const nums = ['72', '65', '58', '61', '76', '68', '79', '88', '85', '84', '47'];
  const spot0 = frame({ x: x0, y: 0, z: 0 }, dir);
  const slides = v.look?.celebration === 'slide';
  const mobCenter = at(spot0, -0.35, v.front && slides ? 6.4 : 1.4, 0);
  const protect: { u: number; v: number; bulk: number }[] = [];
  for (let k = -4; k <= 4; k++) protect.push({ u: k * 3.05, v: -1.3 - (Math.abs(k) === 4 ? 0.6 : 0), bulk: Math.abs(k) <= 3 ? 1.18 : 1.0 });
  protect.push({ u: -15.5, v: -3.3, bulk: 1 }, { u: 15.5, v: -3.3, bulk: 1 });
  // Holder and kicker are framed on the ball spot, facing the posts
  const spot = frame({ x: x0, y: 0, z: 0 }, dir);
  const made = v.made;
  if (v.kickoff) {
    // Kickoff: our coverage team lines up across the field and takes off with the kick.
    // They start running a beat before the kick and are at full speed by contact.
    const lead = v.sinceLock === null ? null : v.sinceLock - CONFIG.kickerAnim.contactS + 0.6;
    const run = lead === null || lead < 0 ? 0 : runDistance(lead);
    [-58, -46, -34, -22, -10, 10, 22, 34, 46, 58].forEach((u, i) => {
      const fr = frame({ x: u, y: -3 + run - 0.0, z: 0 }, { x: 0, y: 1 });
      const pose = lead !== null && lead > 0 ? runPose(fr, 1, run / 11 + i * 0.37, Math.min(1, lead / 0.6)) : linemanPose(fr, 1, v.time, i);
      addFig({ pose, kit: P.team, facing: 'away', number: nums[i], bulk: 1 });
    });
    // The return team
    const front = v.kickoff.onside ? 36 : 45;
    const drop = v.kickoff.onside || v.sinceContact === null ? 0 : runDistance(v.sinceContact) * 0.7;
    [-40, -20, 0, 20, 40].forEach((u, i) => {
      if (drop > 0.5) {
        // Front line turns and runs back to set up the wall.
        const fr = frame({ x: u * (1 - Math.min(0.4, drop / 200)), y: front + drop, z: 0 }, { x: 0, y: 1 });
        addFig({ pose: runPose(fr, 1, drop / 11 + i * 0.41, Math.min(1, (v.sinceContact ?? 0) / 0.5)), kit: P.opponent, facing: 'away', number: String(40 + i * 7), bulk: 1 });
        return;
      }
      addFig({ pose: rusherPose(frame({ x: u, y: front, z: 0 }, { x: 0, y: -1 }), 1, v.time, i, null), kit: P.opponent, facing: 'toward', number: String(40 + i * 7), bulk: 1 });
    });
    if (!v.kickoff.onside) {
      for (const [u, y] of [[-30, 120], [30, 120], [0, 150], [-18, planeY - 45], [18, planeY - 45]]) {
        addFig({ pose: rusherPose(frame({ x: u, y, z: 0 }, { x: 0, y: -1 }), 1, v.time, u, null), kit: P.opponent, facing: 'toward', number: '2' + Math.abs(u % 9), bulk: 1 });
      }
    }
  } else {
    protect.forEach((pl, i) => {
      const fr = lineFrame(pl.u, pl.v, 1);
      if (v.front) {
        // Celebration camera: they come in from both sides and pile up behind him, never in front of the lens.
        const ct = v.sinceDecide ?? 0;
        const side = i % 2 ? 1 : -1;
        const row = Math.floor(i / 2);
        const prog = Math.max(0, Math.min(1, (ct - 0.35 - row * 0.12) / 1.25));
        const e = prog * prog * (3 - 2 * prog);
        const ang = side * (0.3 + row * 0.23);
        const rad = 6 + (row % 2) * 2.4;
        const c = frame(mobCenter, dir);
        const from = at(c, side * (17 + row * 2.5), -1 - row * 0.8, 0);
        const to = at(c, Math.sin(ang) * rad, -Math.cos(ang) * rad, 0);
        const pos = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, z: 0 };
        const face = { x: mobCenter.x - pos.x, y: mobCenter.y - pos.y || 0.01 };
        const pose = prog < 0.85 ? runPose(frame(pos, face), pl.bulk, ct * 2.6 + i * 0.3, 1) : celebratePose(frame(pos, face), pl.bulk, v.time, i, (prog - 0.85) / 0.15);
        addFig({ pose, kit: P.team, facing: 'toward', number: nums[i], bulk: pl.bulk });
        return;
      }
      if (v.celebrateT !== null) {
        const ct = v.celebrateT;
        const prog = Math.max(0, Math.min(1, (ct - 0.15 - (i % 5) * 0.08) / 1.3));
        const e = prog * prog * (3 - 2 * prog);
        const ang = -1.75 + (i / (protect.length - 1)) * 3.5; // an arc on the far side of the kicker
        const rad = 2.6 + (i % 3) * 1.1;
        const target = at(frame(mobCenter, dir), Math.sin(ang) * rad, Math.cos(ang) * rad, 0);
        const pos = { x: fr.origin.x + (target.x - fr.origin.x) * e, y: fr.origin.y + (target.y - fr.origin.y) * e, z: 0 };
        const face = { x: mobCenter.x - pos.x || 0.01, y: mobCenter.y - pos.y || 0.01 };
        const sprinting = prog > 0 && prog < 0.8;
        const pose = sprinting ? runPose(frame(pos, face), pl.bulk, ct * 2.6 + i * 0.3, Math.min(1, prog * 5)) : celebratePose(frame(pos, face), pl.bulk, v.time, i, e);
        addFig({ pose, kit: P.team, facing: e > 0.4 ? 'toward' : 'away', number: nums[i], bulk: pl.bulk });
        return;
      }
      addFig({ pose: linemanPose(fr, pl.bulk, v.time, i, snapT), kit: P.team, facing: 'away', number: nums[i], bulk: pl.bulk });
    });
    // The rush (facing us). Behind the lens on the celebration camera.
    const dnums = ['91', '97', '55', '93', '99', '94', '95', '52', '90', '44', '98'];
    for (let k = -4; k <= 4 && !v.front; k++) {
      const bulk = Math.abs(k) <= 2 ? 1.15 : 1.02;
      const fr = lineFrame(k * 3.3 + 1.6, 3 + Math.abs(k) * 0.25, -1);
      addFig({ pose: rusherPose(fr, bulk, v.time, k + 4, rushK, Math.abs(k) <= 2 && (k + 4) % 2 === 0), kit: P.opponent, facing: 'toward', number: dnums[k + 4], bulk });
    }
    for (const sgn of v.front ? [] : [-1, 1]) {
      const fr = lineFrame(sgn * 18.5, 2.4, -1);
      addFig({ pose: rusherPose(fr, 1, v.time, sgn + 5, rushK), kit: P.opponent, facing: 'toward', number: sgn < 0 ? '44' : '98', bulk: 1 });
    }
    addFig({
      pose: v.front ? celebratePose(frame(at(frame(mobCenter, dir), 4.6, -2.2, 0), { x: dir.x - dir.y * 0.8, y: dir.y + dir.x * 0.8 }), 0.95, v.time, 3, 1) : v.celebrateT !== null && v.celebrateT > 0.4 ? celebratePose(frame(at(spot, 1.2, 0.6, 0), dir), 0.95, v.time, 3, 1) : v.leftFoot ? mirrorPose(holderPose(mirrorFrame(spot), v.time, v.sinceContact, made)) : holderPose(spot, v.time, v.sinceContact, made),
      kit: P.team,
      facing: v.front ? 'toward' : 'away',
      number: '11',
      bulk: 0.95,
    });
  }
  addFig({
    pose: v.leftFoot
      ? mirrorPose(kickerPose(mirrorFrame(spot), v.time, v.sinceLock, made === null || v.kickoff ? null : { made }, v.sinceDecide, v.look?.celebration))
      : kickerPose(spot, v.time, v.sinceLock, made === null || v.kickoff ? null : { made }, v.sinceDecide, v.look?.celebration),
    kit: v.look ? { ...P.team, cleats: v.look.cleats } : P.team,
    facing: v.front ? 'toward' : 'away',
    number: P.kickerNumber,
    name: P.kickerName.split(' ').slice(-1)[0],
    bulk: 0.92,
  });
  return out;
}
