// One running play, simulated 60 times a second. Units are feet: x across the field (right is
// positive), y downfield from the line of scrimmage. Seeded and free of UI code, so the same code
// runs the carries you play, the ones that are simmed, and the balance checks.

import { Rng } from '../sim/rng';
import type { LevelKey } from '../config';
import { RB, rate, type Difficulty } from './tune';

export interface RbSkills {
  speed: number;
  agility: number;
  power: number;
  vision: number;
  security: number;
}

export type PlayId = 'inside' | 'power' | 'outside' | 'counter' | 'draw';
export interface PlayDef {
  id: PlayId;
  name: string;
  hole: number; // where it is meant to go, feet right of the ball (mirrored for a left call)
  note: string;
  fool: number; // extra seconds before linebackers read it
}
export const PLAYS: PlayDef[] = [
  { id: 'inside', name: 'Inside zone', hole: 4, note: 'Read the line and hit the first crease.', fool: 0 },
  { id: 'power', name: 'Power', hole: 9, note: 'A guard pulls to lead you through. Best in short yardage.', fool: 0 },
  { id: 'outside', name: 'Outside zone', hole: 20, note: 'Stretch it wide, then cut up when it opens.', fool: 0 },
  { id: 'counter', name: 'Counter', hole: 11, note: 'Step one way, go the other. Beats fast linebackers.', fool: 0.22 },
  { id: 'draw', name: 'Draw', hole: 2, note: 'Looks like a pass. Great when they expect one.', fool: 0.34 },
];
export const playById = (id: PlayId) => PLAYS.find((p) => p.id === id)!;

export interface RunSetup {
  level: LevelKey;
  play: PlayId;
  side: 1 | -1;
  yardsToGoal: number;
  toGo: number;
  startX: number; // where the ball is snapped, feet from the middle
  skills: RbSkills;
  line: number; // our blocking, 0..99
  def: number; // their defense, 0..99
  difficulty: Difficulty;
  passLook?: boolean; // third and long: a light box, linebackers dropping
  seed: number;
}

export interface Input {
  steer: number; // -1..1
  burst: boolean;
  hold: boolean; // patience
  move: 'juke' | 'spin' | 'truck' | null; // pressed this tick
}
export const NO_INPUT: Input = { steer: 0, burst: false, hold: false, move: null };

export type AgentState = 'free' | 'block' | 'down' | 'dive' | 'read';
export interface Agent {
  id: number;
  off: boolean;
  role: 'OL' | 'TE' | 'FB' | 'WR' | 'QB' | 'DL' | 'LB' | 'CB' | 'S';
  num: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bulk: number;
  skill: number;
  top: number;
  state: AgentState;
  timer: number; // time left in a state
  mate: number; // id of the man he's blocking or blocked by, -1 if none
  cool: number; // seconds before he can try another tackle
  stride: number; // running cycle, for drawing
  lane: number; // defenders: where he fits
  deep: boolean; // the last line: a safety who stays over the top
}

export type RunEnd = 'tackle' | 'td' | 'oob' | 'safety';
export interface RunEvent {
  t: number;
  kind: 'handoff' | 'juke' | 'spin' | 'truck' | 'fooled' | 'broken' | 'flattened' | 'end';
  x: number;
  y: number;
}
export interface RunResult {
  yards: number;
  end: RunEnd;
  fumble: boolean;
  broken: number;
  fooled: number;
  seconds: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class RunPlay {
  readonly agents: Agent[] = [];
  readonly events: RunEvent[] = [];
  readonly play: PlayDef;
  t = 0;
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  stride = 0;
  burstLeft: number;
  readonly burstMax: number;
  cool = 0;
  move: { kind: 'juke' | 'spin' | 'truck'; t: number; dir: number } | null = null;
  moves = 0;
  carrying = false;
  result: RunResult | null = null;
  tacklers: number[] = [];
  private broken = 0;
  private fooled = 0;
  private rng: Rng;
  private lastY = 0;
  readonly goalY: number;

  constructor(readonly s: RunSetup) {
    this.rng = new Rng(s.seed);
    this.play = playById(s.play);
    this.goalY = s.yardsToGoal * 3;
    this.x = s.startX;
    this.y = Math.max(RB.run.backfieldY, -(300 - this.goalY) - 24);
    this.burstMax = this.burstLeft = rate(s.skills.speed, RB.run.burstS);
    this.lineUp();
  }

  /** Where the play is designed to go. */
  get holeX(): number {
    return this.s.startX + this.play.hole * this.s.side;
  }

  private lineUp() {
    const { s, rng } = this;
    const D = RB.difficulty[s.difficulty];
    const defR = clamp(s.def + D.def, 25, 112);
    let id = 0;
    const add = (off: boolean, role: Agent['role'], x: number, y: number, num: string, bulk: number, skill: number) => {
      const sp = RB.def.speed[role];
      const top = off ? (role === 'WR' ? 26 : role === 'OL' ? 19.5 : 22.5) : (sp[0] + ((sp[1] - sp[0]) * (skill - 40)) / 59) * D.speed;
      this.agents.push({ id: id++, off, role, num, x: s.startX + x, y, vx: 0, vy: 0, bulk, skill, top, state: off ? 'free' : 'read', timer: 0, mate: -1, cool: 0, stride: rng.next(), lane: 0, deep: role === 'S' && y > 19 });
    };
    const o = () => clamp(s.line + rng.normal() * 5, 20, 110);
    const d = () => clamp(defR + rng.normal() * 5, 20, 115);
    const sd = s.side;
    // Offense
    [-2, -1, 0, 1, 2].forEach((k, i) => add(true, 'OL', k * 4.4, -1.2 - Math.abs(k) * 0.3, ['72', '65', '58', '61', '76'][i], 1.2, o()));
    add(true, 'TE', sd * 13.4, -1.8, '88', 1.08, o());
    if (s.play === 'draw' || s.passLook) add(true, 'WR', -sd * 24, -2.5, '17', 0.92, o() - 8);
    else add(true, 'FB', sd * 3, -12, '44', 1.08, o());
    add(true, 'WR', -52, -1.5, '80', 0.92, o() - 8);
    add(true, 'WR', 52, -1.5, '11', 0.92, o() - 8);
    add(true, 'QB', 0, -3.6, '12', 0.98, 50);
    // Defense
    const short = s.toGo <= 2 || s.yardsToGoal <= 4;
    const lbY = short ? 9 : s.passLook ? 16.5 : 13;
    const jig = () => (rng.next() - 0.5) * 2.4;
    [[-12.5, '97'], [-3.6, '99'], [3.6, '93'], [12.5, '91']].forEach(([x, n]) => add(false, 'DL', (x as number) + jig() * 0.6, 2.2, n as string, 1.18, d()));
    [[-13, '55'], [0, '52'], [13, '54']].forEach(([x, n]) => add(false, 'LB', (x as number) + jig(), lbY + jig(), n as string, 1.05, d()));
    const cbY = short ? 10 : 20;
    add(false, 'CB', -50, cbY + jig(), '24', 0.94, d());
    add(false, 'CB', 50, cbY + jig(), '21', 0.94, d());
    const deep = Math.min(this.goalY + 18, short ? 21 : 38);
    // Sometimes the strong safety creeps into the box.
    const eight = short || (!s.passLook && rng.next() < 0.36);
    add(false, 'S', sd * (eight ? 17 : 20) + jig(), eight ? lbY + 4 : deep - 2, '33', 0.98, d());
    add(false, 'S', -sd * 10 + jig(), deep + (eight ? 4 : 0), '26', 0.96, d());
    const react = (a: Agent) => {
      const R = RB.def.react;
      const base = R[0] + ((R[1] - R[0]) * (a.skill - 40)) / 59;
      a.timer = a.role === 'DL' ? 0.05 : Math.max(0.08, base + this.play.fool + (s.passLook ? 0.25 : 0) + rng.normal() * 0.07) + (a.role === 'LB' ? 0 : 0.3);
      a.lane = a.x;
    };
    for (const a of this.agents) if (!a.off) react(a);
    this.assign();
  }

  /** Pre-snap blocking assignments: everyone takes the nearest man, leaning to the play side. */
  private targets = new Map<number, number>();
  private assign() {
    const { s } = this;
    const taken = new Set<number>();
    const D = this.agents.filter((a) => !a.off);
    const lean = s.side * (s.play === 'outside' ? 3.4 : s.play === 'inside' || s.play === 'draw' ? 1 : 0.4);
    const pick = (b: Agent, pool: Agent[], fromX: number) => {
      const best = pool.filter((d) => !taken.has(d.id)).sort((p, q) => Math.hypot(p.x - fromX, (p.y - b.y) * 0.7) - Math.hypot(q.x - fromX, (q.y - b.y) * 0.7))[0];
      if (!best) return;
      taken.add(best.id);
      this.targets.set(b.id, best.id);
    };
    const ol = this.agents.filter((a) => a.role === 'OL');
    const front = D.filter((d) => d.role === 'DL');
    // Down linemen first, then the leftover linemen climb to linebackers.
    const pull = s.play === 'power' || s.play === 'counter' ? ol[s.side > 0 ? 1 : 3] : null;
    for (const d of front) {
      const b = ol.filter((o) => o !== pull && !this.targets.has(o.id)).sort((p, q) => Math.abs(p.x + lean - d.x) - Math.abs(q.x + lean - d.x))[0];
      if (b) {
        this.targets.set(b.id, d.id);
        taken.add(d.id);
      }
    }
    const box = D.filter((d) => d.role === 'LB' || (d.role === 'S' && d.y < 22));
    for (const b of ol) if (!this.targets.has(b.id)) pick(b, box, b === pull ? this.holeX : b.x + lean);
    for (const b of this.agents.filter((a) => a.role === 'TE' || a.role === 'FB')) pick(b, box, b.role === 'FB' ? this.holeX : b.x);
    for (const b of this.agents.filter((a) => a.role === 'WR')) pick(b, D.filter((d) => d.role === 'CB' || d.role === 'S'), b.x);
  }

  private ev(kind: RunEvent['kind'], x = this.x, y = this.y) {
    this.events.push({ t: this.t, kind, x, y });
  }

  /** Advance one tick. */
  step(input: Input) {
    if (this.result) return;
    const R = RB.run;
    const dt = R.dt;
    this.t += dt;
    const sk = this.s.skills;
    const top = rate(sk.speed, R.topSpeed);
    this.cool = Math.max(0, this.cool - dt);

    if (!this.carrying) {
      // To the mesh point, on rails. A counter steps the wrong way first.
      const f = clamp(this.t / R.handoffS, 0, 1);
      const wrong = this.s.play === 'counter' && f < 0.5 ? -1 : 1;
      const wide = clamp(this.play.hole, 0, 9) * 0.3;
      this.vx += (this.s.side * wrong * wide * 3 - this.vx) * Math.min(1, dt * 9);
      this.vy = (R.handoffY - R.backfieldY) / R.handoffS * (0.55 + 0.9 * f);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.t >= R.handoffS) {
        this.carrying = true;
        this.vy = Math.min(this.vy, top * 0.7);
        this.ev('handoff');
      }
    } else this.moveRunner(input, top);
    this.stride += (Math.hypot(this.vx, this.vy) * dt) / 10.5;

    for (const a of this.agents) if (a.off) this.moveBlocker(a);
    for (const a of this.agents) if (!a.off) this.moveDefender(a);
    this.separate();
    if (this.carrying) this.contact();
    if (!this.result) this.bounds();
    this.lastY = this.y;
  }

  private moveRunner(input: Input, top: number) {
    const R = RB.run;
    const dt = R.dt;
    const sk = this.s.skills;
    const burst = input.burst && this.burstLeft > 0 && !input.hold;
    this.burstLeft = burst ? Math.max(0, this.burstLeft - dt) : Math.min(this.burstMax, this.burstLeft + dt * R.burstRefill);
    let want = top * (input.hold ? R.patience : burst ? 1 : R.cruise);
    if (this.move?.kind === 'spin') want *= 0.8;
    if (this.move?.kind === 'truck') want *= 0.92;
    const steer = clamp(input.steer, -1, 1);
    const lat = rate(sk.agility, R.lateral);
    const wantX = steer * lat * (input.hold ? 0.8 : 1);
    const wantY = Math.sqrt(Math.max(0, want * want - wantX * wantX * 0.72));
    const aLat = rate(sk.agility, R.lateralAccel) * dt;
    this.vx += clamp(wantX - this.vx, -aLat, aLat);
    const aUp = rate((sk.speed + sk.agility) / 2, R.accel) * dt;
    this.vy += clamp(wantY - this.vy, -aUp * 2.4, aUp);

    if (input.move && !this.move && this.cool <= 0) {
      const dir = Math.abs(steer) > 0.2 ? Math.sign(steer) : this.nearestSide();
      const kind = input.move;
      this.move = { kind, t: 0, dir };
      this.cool = R.moveCooldown;
      this.ev(kind);
      if (kind === 'juke') this.juke(dir);
      this.moves++;
    }
    let slide = 0;
    if (this.move) {
      this.move.t += dt;
      const len = this.move.kind === 'juke' ? R.jukeS : this.move.kind === 'spin' ? R.spinS : R.truckS;
      if (this.move.kind === 'juke') slide = (this.move.dir * R.jukeFt * (0.6 + (0.4 * sk.agility) / 99)) / R.jukeS;
      if (this.move.kind === 'spin') slide = this.move.dir * 6;
      if (this.move.t >= len) this.move = null;
    }
    this.x += (this.vx + slide) * dt;
    this.y += this.vy * dt;
  }

  /** With no steering, a juke goes away from the nearest man ahead. */
  private nearestSide(): number {
    const n = this.agents.filter((a) => !a.off && a.state !== 'down' && a.y > this.y - 2).sort((a, b) => Math.hypot(a.x - this.x, a.y - this.y) - Math.hypot(b.x - this.x, b.y - this.y))[0];
    return n && n.x > this.x ? -1 : 1;
  }

  private juke(dir: number) {
    const R = RB.run;
    const fresh = R.repeat ** this.moves;
    for (const a of this.agents) {
      if (a.off || a.state === 'down' || a.state === 'block') continue;
      const dx = a.x - this.x;
      const dy = a.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist > R.jukeRange || dy < -1.5) continue;
      // Best when he's two or three strides away: too early and he recovers, too late and he has you.
      const timing = dist < 3.2 ? 0.45 : dist < 8 ? 1 : 0.7;
      const p = (rate(this.s.skills.agility, R.jukeOdds) - (a.skill - 60) * 0.004) * timing * fresh;
      if (this.rng.next() < p) {
        a.state = 'down';
        a.timer = 0.55 + this.rng.next() * 0.35;
        a.vx = -dir * 7;
        a.vy *= 0.3;
        this.fooled++;
        this.ev('fooled', a.x, a.y);
      }
    }
  }

  private steerTo(a: Agent, tx: number, ty: number, speed: number, accel: number) {
    const dt = RB.run.dt;
    const dx = tx - a.x;
    const dy = ty - a.y;
    const l = Math.hypot(dx, dy) || 1;
    const sp = Math.min(speed, l * 6);
    const ax = (dx / l) * sp - a.vx;
    const ay = (dy / l) * sp - a.vy;
    const al = Math.hypot(ax, ay) || 1;
    const lim = Math.min(al, accel * dt);
    a.vx += (ax / al) * lim;
    a.vy += (ay / al) * lim;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.stride += (Math.hypot(a.vx, a.vy) * dt) / 10.5;
  }

  private moveBlocker(a: Agent) {
    const dt = RB.run.dt;
    if (a.role === 'QB') {
      const gave = this.t >= RB.run.handoffS; // carries out the fake, out of your way
      this.steerTo(a, this.s.startX - this.s.side * (gave ? 26 : 4), gave ? -10 : -12, gave ? 17 : 14, 40);
      return;
    }
    if (a.state === 'block') return; // moved with his man
    if (a.state === 'down') {
      a.timer -= dt;
      if (a.timer <= 0) a.state = 'free';
      return;
    }
    let tid = this.targets.get(a.id);
    let t = tid === undefined ? undefined : this.agents[tid];
    if (!t || t.state === 'block' || t.state === 'down' || t.y < this.y - 6) {
      // Find someone else in front of the ball.
      t = this.agents
        .filter((d) => !d.off && d.state !== 'block' && d.state !== 'down' && d.y > this.y - 1 && ![...this.targets].some(([b, v]) => v === d.id && b !== a.id && this.agents[b].state !== 'down'))
        .sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0];
      tid = t?.id;
      if (tid !== undefined) this.targets.set(a.id, tid);
      else this.targets.delete(a.id);
    }
    const slowStart = this.s.play === 'draw' && this.t < 0.4 && a.role === 'OL' ? 0.3 : 1;
    if (!t) {
      this.steerTo(a, this.x + (a.x > this.x ? 5 : -5), this.y + 12, a.top * 0.9, 26);
      return;
    }
    // Get between him and the ball.
    const bx = t.x + clamp(this.x + this.vx * 0.3 - t.x, -2.2, 2.2);
    const by = t.y - 1.4;
    this.steerTo(a, bx, by, a.top * slowStart, a.role === 'OL' ? 30 : 34);
    if (Math.hypot(t.x - a.x, t.y - a.y) < 2.7 && t.state !== 'dive') {
      const hold = RB.def.blockHold * RB.difficulty[this.s.difficulty].hold * Math.exp((a.skill - t.skill) / 42 + this.rng.normal() * RB.def.shedSd);
      // Blocks in space don't last: a linebacker or a safety has room to slip them.
      const small = t.role === 'DL' ? 1 : t.role === 'LB' ? RB.def.spaceHold : RB.def.spaceHold * 0.75;
      a.state = t.state = 'block';
      a.mate = t.id;
      t.mate = a.id;
      const blown = t.role === 'DL' && this.rng.next() < RB.def.blown * (1 + (t.skill - a.skill) / 40);
      a.timer = t.timer = blown ? 0.12 : clamp(hold * small, 0.25, 6);
    }
  }

  private moveDefender(a: Agent) {
    const dt = RB.run.dt;
    a.cool = Math.max(0, a.cool - dt);
    if (a.state === 'down') {
      a.timer -= dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.vx *= 0.93;
      a.vy *= 0.93;
      if (a.timer <= 0) a.state = 'free';
      return;
    }
    if (a.state === 'dive') {
      a.timer -= dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.vx *= 0.94;
      a.vy *= 0.94;
      if (a.timer <= 0) {
        a.state = 'down';
        a.timer = 1.1;
      }
      return;
    }
    if (a.state === 'block') {
      const b = this.agents[a.mate];
      a.timer -= dt;
      // The better man wins ground; the blocker works him away from the ball.
      const edge = clamp((b.skill - a.skill) / 25, -1.4, 1.4);
      const away = Math.sign(a.x - (this.carrying ? this.x : this.holeX)) || 1;
      const vx = away * (1.6 + edge * 1.8);
      const vy = 1 + edge * 3.4;
      a.x += vx * dt;
      a.y += vy * dt;
      const ang = Math.atan2(this.y - a.y, this.x - a.x);
      b.x += (a.x + Math.cos(ang) * 1.9 - b.x) * Math.min(1, dt * 8);
      b.y += (a.y + Math.sin(ang) * 1.9 - b.y) * Math.min(1, dt * 8);
      a.vx = vx;
      a.vy = vy;
      a.stride += dt * 0.5;
      b.stride += dt * 0.5;
      if (a.timer <= 0 || a.y < this.y - 9) {
        a.state = 'free';
        a.mate = -1;
        b.mate = -1;
        b.state = 'down'; // beaten: he needs a moment to find someone else
        b.timer = 0.9;
      }
      return;
    }
    if (a.state === 'read') {
      a.timer -= dt;
      if (a.role === 'DL') this.steerTo(a, a.lane, -4, a.top * 0.55, 22);
      else if (this.s.passLook && a.role !== 'CB') this.steerTo(a, a.lane, a.y + 5, 6, 12);
      else a.stride += dt * 0.2;
      if (a.timer <= 0) a.state = 'free';
      return;
    }
    // Run to where the ball will be, not where it is. Outside men keep it inside them.
    const rel = Math.hypot(this.x - a.x, this.y - a.y);
    const close = Math.max(8, a.top);
    // Solve for the meeting point: |ball + v t - him| = his speed x t.
    const dx0 = this.x - a.x;
    const dy0 = this.y - a.y;
    const qa = this.vx * this.vx + this.vy * this.vy - close * close;
    const qb = 2 * (dx0 * this.vx + dy0 * this.vy);
    const qc = rel * rel;
    let meet = 2.2;
    if (Math.abs(qa) > 1) {
      const disc = qb * qb - 4 * qa * qc;
      if (disc >= 0) {
        const r1 = (-qb - Math.sqrt(disc)) / (2 * qa);
        const r2 = (-qb + Math.sqrt(disc)) / (2 * qa);
        const pos = [r1, r2].filter((r) => r > 0);
        if (pos.length) meet = Math.min(...pos);
      }
    }
    const D = RB.def;
    const lead = clamp(meet, 0, 2.4) * clamp(0.5 + (0.5 * a.skill) / 90, 0.4, 1.02);
    let tx = this.x + this.vx * lead;
    let ty = this.y + this.vy * lead;
    if (this.y < 0 && a.role !== 'DL') {
      // Before he hits the line, fill a gap instead of chasing into the pile.
      ty = Math.max(ty, a.role === 'S' ? 7 : D.fillY);
      // Stay a shade to your own side of him, so the cutback is covered too.
      if (a.role === 'LB') tx += clamp(a.lane - this.x, -9, 9) * D.leverage;
      if (a.role === 'CB') {
        tx += Math.sign(a.x) * 9;
        ty = Math.max(ty, 9);
      }
    }
    if (a.deep && a.y > this.y + 7) {
      // The deep man mirrors the ball and gives ground until he can come downhill under control.
      const cushion = clamp(D.cushion - Math.max(0, this.y - 3) * 1.3, 6, D.cushion);
      tx = this.x + this.vx * 0.45;
      ty = Math.max(this.y + cushion, Math.min(ty, a.y));
    }
    // Close in, he gathers himself to change direction instead of flying past.
    const near = a.y > this.y - 1 ? clamp(1 - (rel - 3) / 12, 0, 1) : 0;
    this.steerTo(a, tx, ty, a.top * (1 - 0.3 * near), RB.def.accel + (a.skill - 40) * 0.12 + near * RB.def.breakDown);
  }

  /** Bodies take up space: nobody runs through a pile. */
  private separate() {
    const A = this.agents;
    for (let i = 0; i < A.length; i++)
      for (let j = i + 1; j < A.length; j++) {
        const a = A[i];
        const b = A[j];
        if (a.mate === b.id) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = 0.95 * (a.bulk + b.bulk);
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.3;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    if (!this.carrying) return;
    // You bounce off your own linemen instead of running up their backs.
    for (const a of A) {
      if (a.role === 'QB') continue;
      if (!a.off && a.state !== 'block') continue;
      const dx = this.x - a.x;
      const dy = this.y - a.y;
      const d = Math.hypot(dx, dy) || 0.01;
      const min = 1.55 * a.bulk;
      if (d < min) {
        this.x += (dx / d) * (min - d) * 0.5;
        this.y += (dy / d) * (min - d) * 0.5;
        this.vy *= 0.965;
      }
    }
  }

  private contact() {
    const R = RB.run;
    const sk = this.s.skills;
    const sp = Math.hypot(this.vx, this.vy);
    const top = rate(sk.speed, R.topSpeed);
    for (const a of this.agents) {
      if (a.off || a.cool > 0 || a.state === 'down' || a.state === 'dive') continue;
      const dx = this.x - a.x;
      const dy = this.y - a.y;
      const dist = Math.hypot(dx, dy);
      const blocked = a.state === 'block';
      if (dist > (blocked ? R.reach * 0.92 : R.reach)) continue;
      let p = R.tackle + (a.skill - 65) * 0.004;
      p -= (R.breakPower * (sk.power - 40)) / 59;
      p -= R.breakSpeed * clamp(sp / top, 0, 1);
      if (blocked) p *= R.armTackle;
      else if (dy > 1.2) p *= R.chase; // he's behind you
      const fresh = 1 - (1 - R.repeat ** Math.max(0, this.moves - 1));
      if (this.move?.kind === 'truck') p *= 1 - (1 - rate(sk.power, R.truckMult)) * fresh;
      if (this.move?.kind === 'spin') p *= 1 - (1 - rate(sk.agility, R.spinMult)) * fresh;
      if (this.move?.kind === 'juke') p *= 0.7;
      // Help: another man already on you
      const near = this.agents.filter((b) => !b.off && b !== a && b.state !== 'down' && Math.hypot(b.x - this.x, b.y - this.y) < 4).length;
      p += near * 0.07;
      if (this.rng.next() < clamp(p, 0.06, 0.97)) {
        this.tacklers = [a.id, ...this.agents.filter((b) => !b.off && b !== a && b.state === 'free' && Math.hypot(b.x - this.x, b.y - this.y) < 4.5).map((b) => b.id)].slice(0, 3);
        const fwd = R.fallFwd[0] + ((R.fallFwd[1] - R.fallFwd[0]) * clamp(sk.power, 30, 99)) / 99;
        const drive = clamp(sp / top, 0.1, 1) * (dy > 1.2 ? 1.2 : 1) * (0.4 + this.rng.next() * 0.8);
        this.y += fwd * drive;
        if (this.y >= this.goalY) this.finish('td');
        else this.finish(this.y <= this.goalY - 300 ? 'safety' : 'tackle');
        return;
      }
      // Broken tackle
      this.broken++;
      a.cool = 0.9;
      const flat = this.move?.kind === 'truck' && !blocked;
      this.ev(flat ? 'flattened' : 'broken', a.x, a.y);
      if (!blocked) {
        a.state = flat ? 'down' : 'dive';
        a.timer = flat ? 1.8 : 0.35;
        if (flat) {
          a.vx = this.vx * 0.5;
          a.vy = this.vy * 0.6;
        }
      }
      const keep = this.move ? 0.86 : R.stumble + (0.25 * sk.power) / 99;
      this.vx *= keep;
      this.vy *= keep;
    }
  }

  private bounds() {
    if (this.y >= this.goalY) return this.finish('td');
    if (Math.abs(this.x) >= RB.run.fieldHalf) return this.finish('oob');
    if (this.t > RB.run.maxS) return this.finish('tackle');
  }

  private finish(end: RunEnd) {
    let yards = end === 'td' ? this.s.yardsToGoal : Math.round(this.y / 3);
    if (end !== 'td') yards = Math.min(yards, this.s.yardsToGoal - 1);
    if (end === 'safety') yards = this.s.yardsToGoal - 100;
    else yards = Math.max(yards, this.s.yardsToGoal - 99);
    const hits = 1 + this.broken * 0.15 + (this.tacklers.length - 1) * 0.2;
    const fumble = end === 'tackle' && this.rng.next() < rate(this.s.skills.security, RB.run.fumble) * hits;
    this.ev('end');
    this.result = { yards, end, fumble, broken: this.broken, fooled: this.fooled, seconds: this.t };
  }

  /** How fast the clock should run for the player: Vision slows things down at the line. */
  timeScale(): number {
    const v = RB.vision;
    const span = rate(this.s.skills.vision, v.forS);
    const since = this.t - RB.run.handoffS;
    if (since < 0 || since > span + 0.3 || this.lastY > 14) return 1;
    const f = since > span ? (since - span) / 0.3 : 0;
    return v.slow + (1 - v.slow) * f;
  }

  /** The most open lane right now, as an x near the line. Used by the vision marker and the auto-runner. */
  bestLane(noise = 0): number {
    let best = this.x;
    let bestS = -Infinity;
    const ahead = this.y < 2 ? Math.max(6, this.y + 12) : this.y + 11;
    for (let k = -8; k <= 8; k++) {
      const x = this.x + k * 3.1;
      if (Math.abs(x) > 77) continue;
      let open = 12;
      for (const a of this.agents) {
        if (a.role === 'QB' || a.state === 'down') continue;
        if (a.y < this.y - 1 || a.y > ahead + 6) continue;
        // Distance from him to the path from here to (x, ahead)
        const f = clamp((a.y - this.y) / Math.max(1, ahead - this.y), 0, 1);
        const px = this.x + (x - this.x) * f;
        const drift = a.off || a.state === 'block' ? 0 : a.vx * f * 0.45;
        const gap = Math.abs(a.x + drift - px) - (a.off ? 1.5 : a.state === 'block' ? 2.6 : 3.4);
        open = Math.min(open, gap * (a.off ? 1.4 : 1));
      }
      const toHole = this.y < 0 ? Math.abs(x - this.holeX) * 0.16 : 0;
      const score = open - Math.abs(k) * 0.42 - toHole - Math.max(0, Math.abs(x) - 66) * 0.4 + this.rng2(k) * noise;
      if (score > bestS) {
        bestS = score;
        best = x;
      }
    }
    return best;
  }
  private rng2(k: number): number {
    const v = Math.sin((this.s.seed % 9973) * 12.9 + k * 78.2 + Math.floor(this.t * 5) * 3.7) * 43758.5;
    return (v - Math.floor(v)) * 2 - 1;
  }
}

// ---------------------------------------------------------------------------
// The auto-runner: used for simmed carries and to check the balance.

/** quality 0..1: how well he reads it and times his moves. */
export function autoInput(p: RunPlay, quality: number, mem: { steer: number; next: number; hands: Rng }): Input {
  if (!p.carrying) return NO_INPUT;
  let move: Input['move'] = null;
  if (p.t >= mem.next) {
    mem.next = p.t + 0.09 + (1 - quality) * 0.16;
    const lane = p.bestLane((1 - quality) * 9);
    // Sideways is only worth so much: keep getting upfield.
    mem.steer = clamp((lane - p.x) / 6.5, -0.8, 0.8);
    const threat = p.agents
      .filter((a) => !a.off && (a.state === 'free' || a.state === 'read') && a.y > p.y - 1.5)
      .map((a) => ({ a, d: Math.hypot(a.x - p.x, a.y - p.y) }))
      .sort((m, n) => m.d - n.d)[0];
    if (threat && threat.d < 7.5 && p.cool <= 0 && mem.hands.next() < 0.12 + quality * 0.45) {
      const sk = p.s.skills;
      move = sk.power > sk.agility + 6 ? (threat.d < 5 ? 'truck' : null) : threat.d < 4 ? 'spin' : 'juke';
    }
  }
  return { steer: mem.steer, burst: p.y > -2 || p.t > 1.4, hold: false, move };
}

export function autoRun(s: RunSetup, quality: number): RunResult {
  const p = new RunPlay(s);
  const mem = { steer: 0, next: 0, hands: new Rng(s.seed ^ 0x5bd1e995) };
  while (!p.result) p.step(autoInput(p, quality, mem));
  return p.result;
}
