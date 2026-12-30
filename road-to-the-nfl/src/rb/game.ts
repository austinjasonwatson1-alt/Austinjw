// A game, one snap at a time when we have the ball and one drive at a time when they do.
// step() returns either a line for the play-by-play or a carry that is yours to run.

import type { LevelKey } from '../config';
import type { Team } from '../career/types';
import { Rng } from '../sim/rng';
import { autoRun, PLAYS, type PlayId, type RbSkills, type RunResult } from './run';
import { RB, type Difficulty } from './tune';
import { blankTally, type RbGameResult, type Role, type Tally } from './types';

export interface GameInput {
  level: LevelKey;
  us: Team;
  them: Team;
  home: boolean;
  playoff: boolean;
  skills: RbSkills;
  role: Role;
  trust: number;
  rivalOvr: number;
  name: string;
  out: boolean; // hurt: watching this one
  difficulty: Difficulty;
  mode: 'key' | 'every' | 'none'; // which carries come to the player
  seed: number;
}

export interface Line {
  q: number;
  clock: string;
  us: number;
  them: number;
  text: string;
  tone: 'plain' | 'me' | 'us' | 'them';
}

export interface CarryAsk {
  kind: 'carry';
  spot: { level: LevelKey; yardsToGoal: number; toGo: number; down: number; startX: number; skills: RbSkills; line: number; def: number; passLook: boolean; seed: number };
  plays: PlayId[];
  tag: string | null;
  big: boolean;
  q: number;
  clock: string;
}
export type Step = { kind: 'line'; line: Line } | CarryAsk | { kind: 'over' };

export const ovr = (s: RbSkills) => Math.round(s.speed * 0.26 + s.agility * 0.22 + s.power * 0.22 + s.vision * 0.2 + s.security * 0.1);
export const SHARE: Record<Role, number> = { starter: 0.48, committee: 0.36, backup: 0.2 };

/** How well a simmed carry is read: Vision does the work. */
export const autoQuality = (vision: number) => 0.25 + 0.4 * (vision / 99);

/** Defenses load up on a back who is better than the level. */
export const attention = (skills: RbSkills, level: LevelKey) => Math.max(0, ovr(skills) - RB.level[level].def) * RB.attention[level];

const QLEN: Record<LevelKey, number> = { hs: 720, college: 900, nfl: 900 };
const spotName = (ytg: number, them: string) => (ytg === 50 ? 'midfield' : ytg > 50 ? `our ${100 - ytg}` : `the ${them} ${ytg}`);
const ORD = ['', '1st', '2nd', '3rd', '4th'];

export class RbGame {
  us = 0;
  them = 0;
  q = 1;
  left: number;
  ot = false;
  over = false;
  readonly me: Tally = blankTally();
  private rng: Rng;
  private ours: boolean; // who has the ball
  private down = 1;
  private toGo = 10;
  private ytg = 75;
  private x = 0;
  private firstHalfBall: boolean;
  private halfDone = false;
  private keyGiven = 0;
  private waiting: CarryAsk | null = null;
  private otRound = 0;
  private otFirstOurs = true;
  private driveNew = true;
  private line: number;
  private def: number;

  constructor(readonly g: GameInput) {
    this.rng = new Rng(g.seed);
    this.left = QLEN[g.level];
    this.firstHalfBall = this.ours = this.rng.next() < 0.5;
    const L = RB.level[g.level];
    this.line = L.line + (g.us.strength - 50) * 0.3;
    this.def = L.def + (g.them.strength - 50) * 0.3 + attention(g.skills, g.level);
    this.ytg = 75;
  }

  private clock(): string {
    if (this.ot) return 'OT';
    const s = Math.max(0, Math.round(this.left));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  private say(text: string, tone: Line['tone'] = 'plain'): Step {
    return { kind: 'line', line: { q: this.ot ? 5 : this.q, clock: this.ot ? '' : this.clock(), us: this.us, them: this.them, text, tone } };
  }

  private burn(s: number) {
    if (!this.ot) this.left -= s;
  }

  /** Quarter breaks, halftime, the end, overtime. */
  private period(): Step | null {
    if (this.ot || this.left > 0) return null;
    if (this.q === 2 && !this.halfDone) {
      this.halfDone = true;
      this.q = 3;
      this.left = QLEN[this.g.level];
      this.ours = !this.firstHalfBall;
      this.fresh(75);
      return this.say(`Halftime. ${this.g.us.short} ${this.us}, ${this.g.them.short} ${this.them}.`);
    }
    if (this.q < 4) {
      this.q++;
      this.left += QLEN[this.g.level];
      return this.say(`End of the ${ORD[this.q - 1]} quarter.`);
    }
    if (this.us !== this.them) {
      this.over = true;
      return { kind: 'over' };
    }
    this.ot = true;
    this.otRound = 1;
    this.otFirstOurs = this.ours = this.rng.next() < 0.5;
    this.fresh(this.otSpot());
    return this.say(`Overtime. Each team gets the ball ${this.g.level === 'nfl' ? 'at its own 35' : 'at the 25'}. ${this.ours ? 'We' : 'They'} go first.`);
  }
  private otSpot = () => (this.g.level === 'nfl' ? 65 : 25);

  private fresh(ytg: number) {
    this.down = 1;
    this.ytg = Math.max(1, Math.min(99, ytg));
    this.toGo = Math.min(10, this.ytg);
    this.driveNew = true;
    this.x = (this.rng.next() - 0.5) * (this.g.level === 'nfl' ? 18 : 40);
  }

  /** The other side takes over. ytg: how far they (or we) have to go. */
  private turnOver(ytg: number) {
    if (this.ot) {
      const second = this.ours !== this.otFirstOurs;
      if (!second) {
        this.ours = !this.ours;
        this.fresh(this.otSpot());
        return;
      }
      if (this.us !== this.them) {
        this.over = true;
        return;
      }
      this.otRound++;
      if (this.otRound > 6) {
        // Nobody blinks: the next kick wins it.
        if (this.rng.next() < 0.5) this.us += 3;
        else this.them += 3;
        this.over = true;
        return;
      }
      this.otFirstOurs = !this.otFirstOurs;
      this.ours = this.otFirstOurs;
      this.fresh(this.otSpot());
      return;
    }
    this.ours = !this.ours;
    this.fresh(ytg);
  }

  step(): Step {
    if (this.over) return { kind: 'over' };
    if (this.waiting) return this.waiting;
    const p = this.period();
    if (p) return p;
    const s = this.ours ? this.ourSnap() : this.theirDrive();
    return s;
  }

  // -------------------------------------------------------------------------
  // Their ball

  private theirDrive(): Step {
    const { g, rng } = this;
    const edge = (g.them.strength - g.us.strength) / 40;
    const T = g.them.short;
    const short = this.ytg < 50 ? (50 - this.ytg) / 90 : 0;
    const pTd = Math.max(0.06, Math.min(0.55, RB.game.oppTd[g.level] + edge * 0.09 + short));
    const pFg = 0.14 + short * 0.6;
    const r = rng.next();
    this.burn(70 + rng.next() * 170);
    if (r < pTd) {
      this.them += this.ot ? 7 : rng.next() < 0.95 ? 7 : 6;
      const s = this.say(`${T} drives ${this.ytg} yards for a touchdown.`, 'them');
      this.turnOver(75);
      return s;
    }
    if (r < pTd + pFg) {
      this.them += 3;
      const s = this.say(`${T} settles for a ${20 + rng.int(0, 28)}-yard field goal.`, 'them');
      this.turnOver(75);
      return s;
    }
    if (r < pTd + pFg + 0.13) {
      const at = 25 + rng.int(0, 45);
      const s = this.say(rng.next() < 0.6 ? `Intercepted! We take over at ${spotName(at, T)}.` : `Fumble, and we fall on it at ${spotName(at, T)}.`, 'us');
      this.turnOver(at);
      return s;
    }
    const at = Math.min(95, 62 + rng.int(0, 30));
    const s = this.say(`Our defense gets a stop. ${T} punts and we start at ${spotName(at, T)}.`);
    this.turnOver(at);
    return s;
  }

  // -------------------------------------------------------------------------
  // Our ball

  private ourSnap(): Step {
    const { g, rng } = this;
    if (this.driveNew) {
      this.driveNew = false;
      return this.say(`We take over at ${spotName(this.ytg, g.them.short)}.`);
    }
    const lead = this.us - this.them;
    const late = this.q === 4 && !this.ot;
    const hurry = late && this.left < 180 && lead < 0;
    if (this.down === 4) {
      const go = (this.toGo <= (g.level === 'hs' ? 3 : 1) && this.ytg < (g.level === 'hs' ? 65 : 55)) || (this.toGo <= 3 && this.ytg < 6 && lead < 0 && late) || (late && lead < 0 && this.left < 200 && (lead < -3 || this.ytg > 38)) || (this.ot && lead <= -4);
      if (!go) return this.kick();
    }
    let pRun = RB.game.runShare[g.level];
    if (this.toGo >= 8 && this.down >= 3) pRun = 0.12;
    else if (this.toGo <= 2) pRun = 0.76;
    if (late && lead > 0) pRun += 0.24;
    if (late && lead < -8) pRun -= 0.28;
    if (hurry) pRun = Math.min(pRun, 0.18);
    if (this.toGo > 10) pRun -= 0.12;
    if (rng.next() < pRun) return this.run(lead, late);
    return this.pass(hurry);
  }

  private run(lead: number, late: boolean): Step {
    const { g, rng } = this;
    const red = this.ytg <= 10;
    let share = SHARE[g.role] + (g.trust - 55) * 0.0025;
    if (g.role === 'starter' && (red || this.toGo <= 2 || late)) share += 0.12;
    if (g.out || rng.next() > share) {
      // Somebody else's carry
      const base = 3.6 + (g.us.strength - g.them.strength) * 0.02;
      let y = Math.round(base + rng.normal() * 3 + (rng.next() < 0.07 ? rng.next() * 22 : 0) - (this.toGo <= 2 ? 1 : 0));
      y = Math.max(-4, Math.min(this.ytg, y));
      this.burn(30 + rng.next() * 10);
      return this.gain(y, g.out ? 'The backup' : 'Your backup', false);
    }
    const passLook = this.down >= 3 && this.toGo >= 7;
    const spot = { level: g.level, yardsToGoal: this.ytg, toGo: this.toGo, down: this.down, startX: this.x, skills: g.skills, line: this.line, def: this.def, passLook, seed: Math.floor(rng.next() * 2 ** 31) };
    const wins = late && lead <= 0 && lead >= -8 && this.left < 240 && this.ytg <= 40;
    const tag = this.ot ? 'Overtime' : wins ? 'For the lead' : this.down === 4 ? 'Fourth down' : red ? 'Red zone' : this.down === 3 && this.toGo <= 3 ? 'Move the chains' : late && lead > 0 && lead <= 8 && this.left < 300 ? 'Run out the clock' : null;
    const quarterCap = Math.ceil((RB.game.keyCarries * this.q) / 4) + (late ? 3 : 0);
    const key = g.mode === 'every' || (g.mode === 'key' && (tag !== null ? this.keyGiven < RB.game.keyCarries + 5 : this.keyGiven < quarterCap && rng.next() < 0.75));
    const plays = this.menu(passLook);
    if (key) {
      this.keyGiven++;
      this.waiting = { kind: 'carry', spot, plays, tag, big: wins || (this.ot && lead <= 0), q: this.ot ? 5 : this.q, clock: this.clock() };
      return this.waiting;
    }
    const res = autoRun({ ...spot, play: plays[rng.int(0, plays.length - 1)], side: rng.next() < 0.5 ? 1 : -1, difficulty: g.difficulty }, autoQuality(g.skills.vision));
    return this.mine(res);
  }

  /** Three calls that suit the down. */
  private menu(passLook: boolean): PlayId[] {
    if (this.toGo <= 2 || this.ytg <= 3) return ['power', 'inside', 'outside'];
    if (passLook) return ['draw', 'counter', 'outside'];
    const all = PLAYS.map((p) => p.id);
    const out: PlayId[] = [];
    while (out.length < 3) {
      const p = all[this.rng.int(0, all.length - 1)];
      if (!out.includes(p)) out.push(p);
    }
    return PLAYS.map((p) => p.id).filter((id) => out.includes(id));
  }

  /** The player's carry is over. */
  answer(r: RunResult): Step {
    this.waiting = null;
    return this.mine(r);
  }

  private mine(r: RunResult): Step {
    const { g, rng, me } = this;
    me.car++;
    me.yds += r.yards;
    me.broken += r.broken;
    me.long = Math.max(me.long, r.yards);
    this.burn((r.end === 'oob' && this.q === 4 ? 9 : 30) + r.seconds + rng.next() * 8);
    if (r.end === 'safety') {
      this.them += 2;
      const s = this.say(`${last(g.name)} is caught in the end zone. Safety.`, 'them');
      if (this.ot) this.over = true;
      else this.turnOver(60);
      return s;
    }
    if (r.fumble && rng.next() < 0.6) {
      me.fum++;
      const at = 100 - (this.ytg - r.yards);
      const s = this.say(`${last(g.name)} for ${r.yards}, and he loses the ball! ${g.them.short} recovers.`, 'them');
      this.turnOver(Math.max(1, Math.min(99, at)));
      return s;
    }
    const s = this.gain(r.yards, last(g.name), true);
    if (r.fumble && s.kind === 'line') s.line.text += ' He fumbles, but we fall on it.';
    return s;
  }

  private gain(y: number, who: string, mine: boolean): Step {
    const { g } = this;
    if (y >= this.ytg) {
      const d = this.ytg;
      if (mine) this.me.td++;
      this.us += this.rng.next() < (g.level === 'hs' ? 0.86 : 0.95) ? 7 : 6;
      const s = this.say(who === 'pass' ? `Our quarterback hits a receiver for a ${d}-yard touchdown.` : mine ? `TOUCHDOWN ${who}! ${d} yard${d > 1 ? 's' : ''}.` : `${who} scores from ${d} yard${d > 1 ? 's' : ''} out. Touchdown.`, mine ? 'me' : 'us');
      this.turnOver(75);
      return s;
    }
    const at = `${ORD[this.down]} & ${this.toGo >= this.ytg ? 'goal' : this.toGo}`;
    this.ytg -= y;
    this.toGo -= y;
    const first = this.toGo <= 0;
    const verb = y > 0 ? `picks up ${y}` : y === 0 ? 'is stopped for no gain' : `is dropped for a loss of ${-y}`;
    const s = this.say(`${at}: ${who} ${verb}${first ? '. First down' : ''}.`, mine ? 'me' : 'plain');
    this.next(first);
    return s;
  }

  private next(first: boolean) {
    if (first) {
      this.down = 1;
      this.toGo = Math.min(10, this.ytg);
    } else if (++this.down > 4) this.turnOver(100 - this.ytg);
    this.x = Math.max(-20, Math.min(20, this.x + this.rng.normal() * 8)) * (this.g.level === 'nfl' ? 0.6 : 1);
  }

  private pass(hurry: boolean): Step {
    const { g, rng } = this;
    const edge = (g.us.strength - g.them.strength) / 100;
    const at = `${ORD[this.down]} & ${this.toGo >= this.ytg ? 'goal' : this.toGo}`;
    const r = rng.next();
    if (r < 0.024 - edge * 0.02) {
      this.burn(12);
      const s = this.say(`${at}: The pass is picked off.`, 'them');
      this.turnOver(Math.max(1, Math.min(99, 100 - this.ytg + rng.int(-8, 14))));
      return s;
    }
    if (r < 0.085) {
      const y = rng.int(4, 9);
      this.burn(30);
      this.ytg = Math.min(99, this.ytg + y);
      this.toGo += y;
      const s = this.say(`${at}: Sacked for a loss of ${y}.`);
      this.next(false);
      return s;
    }
    if (r < 0.085 + (g.level === 'hs' ? 0.36 : 0.32) - edge * 0.2) {
      this.burn(6);
      const s = this.say(`${at}: Incomplete.`);
      this.next(false);
      return s;
    }
    const y = Math.min(this.ytg, Math.max(1, Math.round(3 + -Math.log(1 - rng.next()) * RB.game.passMean[g.level])));
    this.burn(hurry ? 14 : 28 + rng.next() * 8);
    if (y >= this.ytg) return this.gain(y, 'pass', false);
    this.ytg -= y;
    this.toGo -= y;
    const first = this.toGo <= 0;
    const s = this.say(`${at}: Complete for ${y}${first ? ' and a first down' : ''}.`);
    this.next(first);
    return s;
  }

  private kick(): Step {
    const { g, rng } = this;
    const d = this.ytg + 17;
    const max = { hs: 42, college: 52, nfl: 57 }[g.level];
    if (d <= max || (this.ot && d <= max + 6)) {
      this.burn(6);
      const good = rng.next() < Math.max(0.35, 1.04 - Math.max(0, d - 18) * (g.level === 'hs' ? 0.018 : 0.0095));
      if (good) this.us += 3;
      const s = this.say(good ? `Our kicker is good from ${d}.` : `The ${d}-yard field goal is no good.`, good ? 'us' : 'plain');
      this.turnOver(good ? 75 : Math.min(80, 100 - this.ytg - 7));
      return s;
    }
    if (this.ot) {
      const s = this.say('Stopped on fourth down.');
      this.turnOver(75);
      return s;
    }
    this.burn(9);
    const s = this.say('We punt it away.');
    this.turnOver(Math.max(5, Math.min(95, 100 - Math.max(8, this.ytg - rng.int(36, 46)))));
    return s;
  }

  result(): RbGameResult {
    this.me.g = this.g.out ? 0 : 1;
    this.me.hundred = this.me.yds >= 100 ? 1 : 0;
    return { us: this.us, them: this.them, ot: this.ot, me: { ...this.me }, out: this.g.out };
  }

  /** Finish it without the player. */
  finish(): RbGameResult {
    for (let i = 0; i < 2000 && !this.over; i++) {
      const s = this.step();
      if (s.kind === 'carry') {
        const r = autoRun({ ...s.spot, play: s.plays[0], side: s.spot.seed % 2 ? 1 : -1, difficulty: this.g.difficulty }, autoQuality(this.g.skills.vision));
        this.answer(r);
      }
    }
    return this.result();
  }
}

const last = (n: string) => n.trim().split(/\s+/).slice(-1)[0] || 'You';
