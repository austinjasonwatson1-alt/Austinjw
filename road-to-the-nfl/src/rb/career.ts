// The career: seasons, depth chart, recruiting, the draft, contracts, awards and records.
// Every function takes a career and returns a new one; randomness comes from the career's own seed.

import type { LevelKey, Weather } from '../config';
import { AFC, COLLEGES, FIRST, HS_COLORS, LAST, MASCOTS, NFL_TEAMS, TOWNS } from '../career/data';
import { advanceStandings, sorted, type Standings } from '../career/standings';
import type { Team } from '../career/types';
import { Rng } from '../sim/rng';
import { ovr, RbGame, type GameInput } from './game';
import type { RbSkills } from './run';
import { RB, type Difficulty } from './tune';
import { blankTally, type Contract, type RbBook, type RbCareer, type RbGameResult, type RbOffer, type RbSched, type RbSeason, type RbSkillKey, type Role, type Tally } from './types';

export { ovr } from './game';
const C = RB.career;

export const SKILL_INFO: { key: RbSkillKey; label: string; blurb: string }[] = [
  { key: 'speed', label: 'Speed', blurb: 'Top gear and how long your burst lasts. Turns ten yards into sixty.' },
  { key: 'agility', label: 'Agility', blurb: 'Sharper cuts, better jukes and spins.' },
  { key: 'power', label: 'Power', blurb: 'Break tackles, truck defenders and fall forward.' },
  { key: 'vision', label: 'Vision', blurb: 'The game slows down at the line and your lane arrow reads truer.' },
  { key: 'security', label: 'Ball security', blurb: 'Hold on through contact. Coaches notice.' },
];
export const levelCost = (v: number) => (v < 60 ? 1 : v < 80 ? 2 : v < 90 ? 3 : 5);
export const LEVEL_NAME: Record<LevelKey, string> = { hs: 'High school', college: 'College', nfl: 'NFL' };

const nflCarries = (c: RbCareer) => c.past.filter((s) => s.level === 'nfl').reduce((a, s) => a + s.car, 0);

/** Legs go first: a ceiling on speed and agility from 28, sooner with heavy mileage. */
export function skillCap(c: RbCareer, k: RbSkillKey): number {
  if (k === 'vision' || k === 'security') return 99;
  const extra = Math.max(0, nflCarries(c) - C.fadeMiles) / 500;
  const years = Math.max(0, c.age - C.fadeAge) + (c.age >= 26 ? extra : 0);
  const per = k === 'power' ? 1.6 : 2.6;
  return Math.round(99 - years * per - Math.max(0, years - 4) * 1.6);
}

export function spend(c: RbCareer, k: RbSkillKey): RbCareer {
  const v = c.skills[k];
  if (v >= skillCap(c, k) || c.points < levelCost(v)) return c;
  return { ...c, points: c.points - levelCost(v), skills: { ...c.skills, [k]: v + 1 } };
}

const stream = (c: RbCareer) => new Rng((c.seed + ++c.tick * 7919) >>> 0);
const strength = (rng: Rng, mean: number, sd: number) => Math.round(Math.max(18, Math.min(88, mean + rng.normal() * sd)));
const level = (c: RbCareer): LevelKey => (c.stage === 'retired' ? 'nfl' : c.stage);
const clone = (c: RbCareer): RbCareer => structuredClone(c);

export function newCareer(slot: number, p: { name: string; number: string; hometown: string; school: string }, seed: number): RbCareer {
  const rng = new Rng(seed);
  const [primary, secondary] = rng.pick(HS_COLORS);
  const base = () => Math.round(44 + rng.normal() * 2.5);
  const mascot = rng.pick(MASCOTS);
  const c: RbCareer = {
    v: 1, slot, seed, tick: 1, ...p,
    stage: 'hs', yearIn: 1, year: 2027, age: 16,
    team: { name: `${p.school} ${mascot}`, short: p.school.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'HOME', primary, secondary, strength: strength(rng, 50 + C.edge.hs, 6) },
    skills: { speed: base(), agility: base(), power: base(), vision: base(), security: base() },
    points: 5, trust: 46, role: 'committee',
    rival: { name: `${rng.pick(FIRST)} ${rng.pick(LAST)}`, ovr: 48 },
    wear: 0, hurt: null, prep: null, schedule: [], week: 0, season: null, standings: null, past: [],
    books: [hsBook()], honors: [], titles: [], news: [`${p.name} joins the varsity backfield at ${p.school}.`],
    contract: null, earned: 0, pending: null, hof: null, updatedAt: 0,
  };
  startSeason(c);
  return c;
}

// ---------------------------------------------------------------------------
// Record books. NFL and college marks are the real ones, listed without names.

const book = (title: string, lv: LevelKey, m: number[]): RbBook => ({
  title,
  level: lv,
  rows: [
    { id: 'gameYds', label: 'Rushing yards, game', stat: 'gameYds', mark: m[0] },
    { id: 'seasonYds', label: 'Rushing yards, season', stat: 'seasonYds', mark: m[1] },
    { id: 'careerYds', label: 'Rushing yards, career', stat: 'careerYds', mark: m[2] },
    { id: 'seasonTd', label: 'Rushing touchdowns, season', stat: 'seasonTd', mark: m[3] },
    { id: 'careerTd', label: 'Rushing touchdowns, career', stat: 'careerTd', mark: m[4] },
    { id: 'long', label: 'Longest run', stat: 'long', mark: m[5] },
  ],
});
const hsBook = () => book('School records', 'hs', [241, 1580, 2890, 19, 34, 92]);
const collegeBook = () => book('College football records', 'college', [427, 2628, 6405, 37, 77, 99]);
const nflBook = () => book('NFL records', 'nfl', [296, 2105, 18355, 28, 164, 99]);

export const sum = (rows: Tally[]): Tally =>
  rows.reduce((a, s) => ({ g: a.g + s.g, car: a.car + s.car, yds: a.yds + s.yds, td: a.td + s.td, fum: a.fum + s.fum, long: Math.max(a.long, s.long), broken: a.broken + s.broken, hundred: a.hundred + s.hundred }), blankTally());
export const careerAt = (c: RbCareer, lv: LevelKey) => sum([...c.past.filter((s) => s.level === lv), ...(c.season?.level === lv ? [c.season] : [])]);

function checkRecords(c: RbCareer, g: Tally): string[] {
  const lv = level(c);
  const b = c.books.find((x) => x.level === lv);
  if (!b || !c.season) return [];
  const all = careerAt(c, lv);
  const now = { gameYds: g.yds, seasonYds: c.season.yds, careerYds: all.yds, seasonTd: c.season.td, careerTd: all.td, long: g.long };
  const out: string[] = [];
  for (const r of b.rows) {
    const v = now[r.stat];
    if (v <= (r.mine ?? r.mark)) continue;
    // Season and career marks fall once; after that they just grow.
    const rolling = r.stat !== 'gameYds' && r.stat !== 'long';
    if (r.mine === undefined || !rolling) {
      out.push(`${b.title.replace(/s$/, '')}: ${r.label.toLowerCase()}, ${v.toLocaleString('en-US')}`);
      c.points += r.mine === undefined ? C.pts.record : 0;
    }
    r.mine = v;
    r.year = c.year;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Seasons

function genHs(rng: Rng, avoid: string): Team {
  let town = rng.pick(TOWNS);
  while (avoid.startsWith(town)) town = rng.pick(TOWNS);
  const [primary, secondary] = rng.pick(HS_COLORS);
  return { name: `${town} ${rng.pick(MASCOTS)}`, short: town.replace(/ /g, '').slice(0, 4).toUpperCase(), primary, secondary, strength: 50 };
}

function conditions(rng: Rng, frac: number, lv: LevelKey): Pick<RbSched, 'weather' | 'dome' | 'time'> {
  const dome = lv === 'nfl' && rng.next() < 0.28;
  const r = rng.next();
  const weather: Weather = dome ? 'clear' : frac > 0.6 && r < 0.09 ? 'snow' : r < 0.2 ? 'rain' : frac > 0.6 && r < 0.4 ? 'cold' : 'clear';
  return { dome, weather, time: rng.next() < (lv === 'hs' ? 0.9 : 0.45) ? 'night' : 'day' };
}

/** Starter, committee or backup: your rating and the coach's trust against the other back. */
export function roleFor(c: RbCareer): Role {
  const edge = ovr(c.skills) - c.rival.ovr + (c.trust - 50) * 0.16;
  return edge > 0 ? 'starter' : edge > -7 ? 'committee' : 'backup';
}

function startSeason(c: RbCareer) {
  const rng = stream(c);
  const lv = level(c);
  const n = C.games[lv];
  const opps: Team[] = [];
  if (lv === 'hs') while (opps.length < n) {
    const t = genHs(rng, c.team.name);
    if (!opps.some((o) => o.name.split(' ')[0] === t.name.split(' ')[0])) opps.push({ ...t, strength: strength(rng, 50, 11) });
  }
  else {
    const pool = lv === 'nfl' ? NFL_TEAMS.filter((t) => t.short !== c.team.short) : COLLEGES.filter((t) => t.name !== c.team.name && (t.tier === c.team.tier || t.conference === c.team.conference));
    // Conference games first
    const afc = AFC.has(c.team.short);
    const mine = (t: (typeof pool)[number]) => (lv === 'nfl' ? AFC.has(t.short) === afc : (t as Team).conference === c.team.conference);
    const mix = pool.map((t) => ({ t, k: rng.next() - (mine(t) ? 0.35 : 0) })).sort((a, b) => a.k - b.k);
    for (const { t } of mix.slice(0, n)) opps.push({ ...t, strength: strength(rng, lv === 'college' && c.team.tier === 'small' ? 48 : 50, 9) });
    for (let i = opps.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [opps[i], opps[j]] = [opps[j], opps[i]];
    }
  }
  c.schedule = opps.map((opp, i) => ({ week: i + 1, opp, home: i % 2 === (c.year % 2), playoff: false, ...conditions(rng, i / n, lv) }));
  c.week = 0;
  c.wear = 0;
  c.hurt = null;
  c.prep = null;
  c.season = { ...blankTally(), year: c.year, age: c.age, level: lv, team: c.team.name, short: c.team.short, primary: c.team.primary, w: 0, l: 0, finish: '', honors: [] };
  c.role = roleFor(c);
  const row = (t: Team, me = false) => ({ name: t.name, short: t.short, primary: t.primary, strength: t.strength, w: 0, l: 0, me });
  if (lv === 'nfl') {
    const afc = AFC.has(c.team.short);
    const conf = NFL_TEAMS.filter((t) => AFC.has(t.short) === afc);
    c.standings = {
      title: afc ? 'AFC standings' : 'NFC standings',
      rows: conf.map((t) => row({ ...t, strength: t.short === c.team.short ? c.team.strength : opps.find((o) => o.short === t.short)?.strength ?? strength(rng, 50, 9) }, t.short === c.team.short)),
    };
  } else c.standings = { title: lv === 'hs' ? 'Region standings' : 'Schedule standings', rows: [row(c.team, true), ...opps.map((o) => row(o))] };
}

export const currentGame = (c: RbCareer): RbSched | null => (c.season && !c.pending ? c.schedule[c.week] ?? null : null);

export const PREP: { id: 'reps' | 'film' | 'rest'; label: string; note: string }[] = [
  { id: 'reps', label: 'Extra reps', note: `+${C.pts.reps} skill points, a little more wear` },
  { id: 'film', label: 'Film room', note: 'Coach trust goes up; sharper vision on game day' },
  { id: 'rest', label: 'Treatment', note: 'Take wear off your legs' },
];
export function choosePrep(c0: RbCareer, id: 'reps' | 'film' | 'rest'): RbCareer {
  if (c0.prep || !currentGame(c0)) return c0;
  const c = clone(c0);
  c.prep = id;
  if (id === 'reps') {
    c.points += C.pts.reps;
    c.wear = Math.min(100, c.wear + 3);
  } else if (id === 'film') c.trust = Math.min(100, c.trust + 2);
  else c.wear = Math.max(0, c.wear - 16);
  c.role = roleFor(c);
  return c;
}

/** What you bring to this week's game: wear takes the edge off, film sharpens the read. */
export function gameSkills(c: RbCareer): RbSkills {
  const tired = Math.max(0, c.wear - 35) * 0.1;
  const s = c.skills;
  const f = (v: number) => Math.max(20, v - tired);
  return { speed: f(s.speed), agility: f(s.agility), power: f(s.power), vision: Math.min(99, s.vision + (c.prep === 'film' ? 4 : 0)), security: s.security };
}

export function gameInput(c: RbCareer, difficulty: Difficulty, mode: GameInput['mode']): GameInput {
  const g = currentGame(c)!;
  return {
    level: level(c), us: c.team, them: g.opp, home: g.home, playoff: g.playoff, skills: gameSkills(c), role: c.role, trust: c.trust, rivalOvr: c.rival.ovr,
    name: c.name, out: !!c.hurt, difficulty, mode, seed: (c.seed * 31 + c.year * 1009 + c.week * 97 + 11) >>> 0,
  };
}

export interface GameNews {
  points: number;
  trust: number;
  records: string[];
  milestones: string[];
  notes: string[];
  title: string | null;
  advanced: string | null;
}

const MILES = { yds: [1000, 5000, 10000, 15000], td: [50, 100, 150] };

/** Take a finished game into the season. */
export function applyGame(c0: RbCareer, r: RbGameResult): { career: RbCareer; news: GameNews } {
  const c = clone(c0);
  const g = currentGame(c)!;
  const s = c.season!;
  const lv = level(c);
  const rng = stream(c);
  const me = r.me;
  const won = r.us > r.them;
  g.result = r;
  const before = careerAt(c, lv);
  const seasonBefore = s.yds;
  Object.assign(s, { g: s.g + me.g, car: s.car + me.car, yds: s.yds + me.yds, td: s.td + me.td, fum: s.fum + me.fum, broken: s.broken + me.broken, hundred: s.hundred + me.hundred, long: Math.max(s.long, me.long) });
  if (!g.playoff) {
    if (won) s.w++;
    else s.l++;
    if (c.standings) advanceStandings(c.standings as Standings, rng, g.opp.name, won);
  }
  const news: GameNews = { points: 0, trust: 0, records: [], milestones: [], notes: [], title: null, advanced: null };
  const start = c.points;
  if (!r.out) {
    c.points += C.pts.base + Math.max(0, me.yds) * C.pts.perYard[lv] + me.td * C.pts.td + (won ? C.pts.win : 0);
    const ypc = me.car ? me.yds / me.car : 4;
    const t = Math.max(-9, Math.min(8, (ypc - 3.7) * 1.5 * Math.min(1, me.car / 10) + me.td * 1.4 - me.fum * 4.5 + (won ? 1 : -0.5)));
    const was = c.trust;
    c.trust = Math.max(5, Math.min(100, c.trust + t));
    news.trust = c.trust - was;
    if (me.fum) news.notes.push(me.fum > 1 ? `${me.fum} lost fumbles. The coach wants to talk.` : 'A lost fumble costs you some trust.');
    news.records = checkRecords(c, me);
    if (seasonBefore < 1000 && s.yds >= 1000) news.milestones.push(`1,000 yards on the season`);
    if (lv === 'nfl' && seasonBefore < 2000 && s.yds >= 2000) news.milestones.push('2,000 yards on the season');
    const after = careerAt(c, lv);
    for (const m of MILES.yds) if (m > 1000 && before.yds < m && after.yds >= m) news.milestones.push(`${m.toLocaleString('en-US')} career ${lv === 'hs' ? 'high school' : lv === 'college' ? 'college' : 'NFL'} yards`);
    for (const m of MILES.td) if (before.td < m && after.td >= m) news.milestones.push(`${m} career touchdowns`);
    c.points += news.milestones.length * 1.5;
    if (me.yds >= 200) news.notes.push(`${me.yds} yards. They'll be talking about that one all week.`);
    // Punishment and injuries
    c.wear = Math.min(100, c.wear + me.car * 0.62 - 7 - c.skills.power * 0.02);
    c.wear = Math.max(0, c.wear);
    const risk = C.injury * (me.car / 20) * (1 + c.wear / 40) * (lv === 'hs' ? 0.6 : 1) * (1 + Math.max(0, c.age - 28) * 0.12);
    if (rng.next() < risk) {
      const [what, a, b] = rng.pick([['an ankle sprain', 1, 2], ['bruised ribs', 1, 1], ['a hamstring strain', 1, 3], ['a knee sprain', 2, 4]] as [string, number, number][]);
      c.hurt = { what, weeks: rng.int(a, b) };
      news.notes.push(`You left with ${what}. Out ${c.hurt.weeks} week${c.hurt.weeks > 1 ? 's' : ''}.`);
    }
  } else {
    c.wear = Math.max(0, c.wear - 22);
    if (c.hurt && --c.hurt.weeks <= 0) {
      c.hurt = null;
      news.notes.push("The trainers have cleared you. You're back next week.");
    }
  }
  c.prep = null;
  c.week++;
  const role = roleFor(c);
  if (role !== c.role) {
    news.notes.push(role === 'starter' ? `The job is yours. You start ahead of ${c.rival.name}.` : role === 'committee' ? (c.role === 'backup' ? 'You earned a bigger share: it is a two-back system now.' : `You and ${c.rival.name} will split carries.`) : `${c.rival.name} moves ahead of you on the depth chart.`);
    c.role = role;
  }
  after(c, g, won, rng, news);
  news.points = c.points - start;
  c.news = [`${g.label ?? `Week ${g.week}`}: ${won ? 'beat' : 'lost to'} ${g.opp.name} ${r.us}-${r.them}.${r.out ? ' You were out hurt.' : ` ${me.car} carries, ${me.yds} yards${me.td ? `, ${me.td} TD` : ''}.`}`, ...news.records.map((x) => `NEW RECORD. ${x}.`), ...c.news].slice(0, 14);
  return { career: c, news };
}

/** What comes next: another week, a playoff round, or the end of the season. */
function after(c: RbCareer, g: RbSched, won: boolean, rng: Rng, news: GameNews) {
  const lv = level(c);
  const s = c.season!;
  const rounds = C.rounds[lv];
  const add = (label: string, k: number) => {
    const taken = new Set(c.schedule.filter((x) => x.playoff).map((x) => x.opp.name));
    let opp: Team;
    const mean = 54 + k * 2;
    if (lv === 'hs') {
      do opp = genHs(rng, c.team.name);
      while (taken.has(opp.name));
    } else if (lv === 'nfl') {
      const afc = AFC.has(c.team.short);
      opp = { ...rng.pick(NFL_TEAMS.filter((t) => (label === 'Super Bowl' ? AFC.has(t.short) !== afc : AFC.has(t.short) === afc) && t.short !== c.team.short && !taken.has(t.name))), strength: 50 };
    } else opp = { ...rng.pick(COLLEGES.filter((t) => t.name !== c.team.name && (label.endsWith('Bowl') || t.tier === (c.team.tier ?? 'major')) && !taken.has(t.name))), strength: 50 };
    c.schedule.push({ week: c.schedule.length + 1, opp: { ...opp, strength: strength(rng, mean, 5) }, home: k < rounds.length - 1 && rng.next() < 0.6, playoff: true, label, ...conditions(rng, 1, lv) });
    news.advanced = label;
  };
  if (g.playoff) {
    const i = rounds.indexOf(g.label!);
    if (!won) {
      s.finish = i < 0 ? `Lost the ${g.label}` : `Lost in the ${g.label}`;
      return finishSeason(c, rng);
    }
    if (i < 0) {
      s.finish = `Won the ${g.label}`;
      return finishSeason(c, rng);
    }
    if (i === rounds.length - 1) {
      const t = lv === 'hs' ? 'State champions' : lv === 'college' ? 'National champions' : 'Super Bowl champions';
      s.finish = t;
      news.title = t;
      c.titles.push(`${c.year} ${t}`);
      c.points += C.pts.title;
      return finishSeason(c, rng);
    }
    return add(rounds[i + 1], i + 1);
  }
  if (c.week < c.schedule.length) return;
  if (lv === 'nfl') {
    const seed = sorted(c.standings as Standings).findIndex((r) => r.me) + 1;
    if (seed <= C.seeds) return add(rounds[seed === 1 ? 1 : 0], seed === 1 ? 1 : 0);
  } else if (s.w >= C.playoffWins[lv]) return add(rounds[0], 0);
  else if (lv === 'college' && s.w >= C.bowlWins) return add(`${rng.pick(['Harbor', 'Copper', 'Magnolia', 'Lone Star', 'Citadel', 'Sunset'])} Bowl`, 0);
  s.finish = 'Missed the postseason';
  finishSeason(c, rng);
}

function finishSeason(c: RbCareer, rng: Rng) {
  const s = c.season!;
  const lv = level(c);
  const start = c.points;
  const reg = sum([{ ...s }]);
  const pace = reg.yds; // postseason included, as the game tracks it
  const H: string[] = [];
  const notes: string[] = [];
  if (lv === 'hs') {
    if (pace >= 750) H.push('All-Region');
    if (pace >= 1250) H.push('All-State');
    if (pace >= 1750 && s.td >= 12) H.push('State Player of the Year');
  } else if (lv === 'college') {
    if (pace >= 950) H.push('All-Conference');
    if (pace >= 1400) H.push('All-American');
    if (pace >= 1750 && s.td >= 14 && s.w >= 7) H.push('National Player of the Year');
  } else {
    const lead = Math.round(1530 + rng.normal() * 170);
    if (c.yearIn === 1 && pace >= 900) H.push('Offensive Rookie of the Year');
    if (pace >= 1100) H.push('Pro Bowl');
    if (pace >= 1420) H.push('All-Pro');
    if (pace > lead) H.push('Rushing champion');
    else if (pace > 900) notes.push(`The league's leading rusher finished with ${lead.toLocaleString('en-US')} yards.`);
    if (pace >= 1800 && s.td >= 13 && s.w >= 10) H.push('Most Valuable Player');
    if (s.finish === 'Super Bowl champions' && (c.schedule[c.schedule.length - 1].result?.me.yds ?? 0) >= 95) H.push('Super Bowl MVP');
  }
  s.honors = H;
  c.honors.push(...H.map((h) => `${c.year} ${h}`));
  c.points += H.length * C.pts.honor;
  if (c.contract) c.earned += c.contract.salary;
  c.pending = { kind: 'review', season: structuredClone(s), points: c.points - start, notes };
}

// ---------------------------------------------------------------------------
// Between seasons

const asTeam = (t: (typeof COLLEGES)[number] | (typeof NFL_TEAMS)[number], st: number): Team => ({ ...t, strength: st });

/** 0..100: how much college coaches want you. */
export function recruitScore(c: RbCareer): number {
  const hs = c.past.filter((s) => s.level === 'hs');
  const best = Math.max(0, ...hs.map((s) => s.yds));
  return Math.min(100, (ovr(c.skills) - 45) * 2.1 + best / 42 + c.honors.filter((h) => /State/.test(h)).length * 5);
}
export const starsFor = (score: number) => (score >= 78 ? 5 : score >= 60 ? 4 : score >= 40 ? 3 : score >= 20 ? 2 : 1);

function roleNow(c: RbCareer, rivalOvr: number): Role {
  const e = ovr(c.skills) - rivalOvr;
  return e > 0 ? 'starter' : e > -7 ? 'committee' : 'backup';
}
const ROLE_NOTE: Record<Role, string> = { starter: 'You start right away.', committee: 'You split carries from day one.', backup: 'You begin behind an upperclassman.' };
const COLLEGE_RIVAL = { major: 65, mid: 59, small: 53 } as const;

function collegeOffers(c: RbCareer, rng: Rng, score: number, avoid: string): RbOffer[] {
  const tiers: ('major' | 'mid' | 'small')[] = score >= 70 ? ['major', 'major', 'major', 'mid'] : score >= 48 ? ['major', 'major', 'mid', 'mid'] : score >= 26 ? ['major', 'mid', 'mid', 'small'] : ['mid', 'small', 'small'];
  const seen = new Set([avoid]);
  return tiers.map((tier, i) => {
    const t = rng.pick(COLLEGES.filter((x) => x.tier === tier && !seen.has(x.name)));
    seen.add(t.name);
    const role = roleNow(c, COLLEGE_RIVAL[tier]);
    return { id: `o${i}`, team: asTeam(t, strength(rng, 50 + C.edge.college, 7)), kind: `${t.conference} · ${tier === 'major' ? 'Power conference' : tier === 'mid' ? 'Mid-major' : 'Small school'}`, note: ROLE_NOTE[role], role };
  });
}

function nflOffers(c: RbCareer, rng: Rng): RbOffer[] {
  const o = ovr(c.skills);
  const last = c.past[c.past.length - 1];
  const value = (o - 66) * 0.42 + Math.max(0, last.yds - 500) / 260 + c.honors.slice(-4).filter((h) => /All-Pro|MVP|Rushing/.test(h)).length * 1.2 - Math.max(0, c.age - 28) * 1.5;
  const n = value > 7 ? 3 : value > 2.5 ? 2 : value > -1.5 ? 1 : 0;
  const pay = (k: number) => Math.round(Math.max(1.2, Math.min(21, 1.4 + value * 1.15 + k)) * 10) / 10;
  const years = (k: number) => Math.max(1, Math.min(4, (c.age >= 30 ? 1 : c.age >= 28 ? 2 : 3) + (k % 2)));
  const out: RbOffer[] = [];
  const mk = (t: Team, kind: string, k: number): RbOffer => {
    const role = roleNow(c, 74);
    const contract = { years: years(k), salary: pay(k === 0 ? 0 : rng.next() * 2 - 0.6) };
    return { id: `n${k}`, team: t, kind, contract, role, note: `${contract.years} year${contract.years > 1 ? 's' : ''}, $${contract.salary}M a year. ${t.strength >= 57 ? 'A contender.' : t.strength <= 44 ? 'A rebuilding team.' : 'In the hunt.'}` };
  };
  if (value > -0.5) out.push(mk({ ...c.team, strength: strength(rng, 50 + C.edge.nfl, 7) }, 'Your team', 0));
  const pool = NFL_TEAMS.filter((t) => t.short !== c.team.short).map((t) => ({ t, k: rng.next() })).sort((a, b) => a.k - b.k);
  for (let i = 0; i < n; i++) out.push(mk(asTeam(pool[i].t, strength(rng, 50, 9)), 'Free agency', i + 1));
  return out;
}

/** Close out the season review and move to whatever comes next. */
export function closeReview(c0: RbCareer): RbCareer {
  if (c0.pending?.kind !== 'review') return c0;
  const c = clone(c0);
  const rng = stream(c);
  c.past.push(c.season!);
  c.season = null;
  c.pending = null;
  c.points += 4; // offseason work
  if (c.stage === 'hs') {
    if (c.yearIn < 2) return nextYear(c, rng);
    const score = recruitScore(c);
    c.pending = { kind: 'offers', title: 'Signing day', intro: `The scouts have you as a ${starsFor(score)}-star back. Pick your school.`, offers: collegeOffers(c, rng, score, '') };
    return c;
  }
  if (c.stage === 'college') {
    if (c.yearIn >= 4) return draft(c, rng);
    const last = c.past[c.past.length - 1];
    const score = Math.min(100, (ovr(c.skills) - 50) * 2 + last.yds / 34);
    const grade = draftGrade(c);
    c.pending = {
      kind: 'offers',
      title: c.yearIn >= 3 ? 'Stay, transfer or declare' : 'The transfer portal is open',
      intro: `${c.team.name} wants you back.${c.yearIn >= 3 ? ` The draft board has you as ${grade.text}.` : ' Other schools are calling too.'}`,
      offers: collegeOffers(c, rng, score, c.team.name).slice(0, 3),
      stay: `Stay at ${c.team.name}`,
      declare: c.yearIn >= 3 ? 'Declare for the draft' : undefined,
    };
    return c;
  }
  // NFL: age, then the contract
  if (c.contract && --c.contract.years > 0) {
    c.pending = c.age >= 30 ? { kind: 'offers', title: 'One more year?', intro: `You have ${c.contract.years} year${c.contract.years > 1 ? 's' : ''} left with the ${c.team.name}. You turn ${c.age + 1} next season.`, offers: [], stay: 'Play on', retire: true } : null;
    return c.pending ? c : nextYear(c, rng);
  }
  const offers = nflOffers(c, rng);
  c.pending = { kind: 'offers', title: offers.length ? 'Free agency' : 'The phone is quiet', intro: offers.length ? 'Your contract is up. Here is what the market says.' : 'No team made an offer this spring. It may be time.', offers, retire: true };
  return c;
}

export function draftGrade(c: RbCareer): { v: number; text: string } {
  const col = c.past.filter((s) => s.level === 'college');
  const best = Math.max(0, ...col.map((s) => s.yds));
  const v = (ovr(c.skills) - 58) * 2.2 + best / 60 + c.honors.filter((h) => /All-American|National/.test(h)).length * 5 + (c.team.tier === 'major' ? 5 : 0);
  return { v, text: v >= 68 ? 'a first-round pick' : v >= 52 ? 'a second or third-round pick' : v >= 36 ? 'a mid-round pick' : v >= 22 ? 'a late-round pick' : 'a likely undrafted free agent' };
}

function draft(c: RbCareer, rng: Rng): RbCareer {
  const v = draftGrade(c).v + rng.normal() * 6;
  const round = v >= 68 ? 1 : v >= 58 ? 2 : v >= 48 ? 3 : v >= 40 ? 4 : v >= 32 ? 5 : v >= 26 ? 6 : v >= 20 ? 7 : 0;
  const t = rng.pick(NFL_TEAMS);
  const pick = round ? (round - 1) * 32 + rng.int(1, 32) : 0;
  const salary = [0.9, 5.5, 2.4, 1.6, 1.3, 1.15, 1.05, 1][round];
  c.pending = { kind: 'draft', team: asTeam(t, strength(rng, round === 1 ? 45 : 50, 8)), contract: { years: round ? 4 : 1, salary }, text: round ? `Round ${round}, pick ${pick}` : 'Undrafted. Signed as a free agent after the draft' };
  return c;
}

/** offer index, 'stay', 'declare' or 'retire' */
export function decide(c0: RbCareer, choice: number | 'stay' | 'declare' | 'retire'): RbCareer {
  const p = c0.pending;
  if (p?.kind !== 'offers') return c0;
  const c = clone(c0);
  const rng = stream(c);
  c.pending = null;
  if (choice === 'retire') return retire(c);
  if (choice === 'declare') return draft(c, rng);
  if (choice === 'stay') return nextYear(c, rng);
  const o = p.offers[choice];
  const moved = o.team.name !== c.team.name;
  if (c.stage === 'hs') {
    c.stage = 'college';
    c.yearIn = 0;
    if (!c.books.some((b) => b.level === 'college')) c.books.unshift(collegeBook());
  }
  c.team = o.team;
  if (o.contract) c.contract = { ...o.contract };
  if (moved) {
    c.trust = Math.max(48, 40 + c.trust * 0.15);
    c.news = [`${c.name} ${c.stage === 'college' ? (c.yearIn ? 'transfers to' : 'signs with') : 'signs with the'} ${o.team.name}.`, ...c.news].slice(0, 14);
  }
  return nextYear(c, rng, true);
}

export function acceptDraft(c0: RbCareer): RbCareer {
  const p = c0.pending;
  if (p?.kind !== 'draft') return c0;
  const c = clone(c0);
  const rng = stream(c);
  c.stage = 'nfl';
  c.yearIn = 0;
  c.team = p.team;
  c.contract = { ...p.contract };
  c.trust = p.contract.salary > 4 ? 58 : 50;
  c.pending = null;
  c.books.unshift(nflBook());
  c.news = [`${p.text}: the ${p.team.name} take ${c.name}.`, ...c.news].slice(0, 14);
  return nextYear(c, rng, true);
}

function nextYear(c: RbCareer, rng: Rng, newTeam = false): RbCareer {
  c.year++;
  c.age++;
  c.yearIn++;
  const lv = level(c);
  // Age takes what it takes
  for (const { key } of SKILL_INFO) c.skills[key] = Math.min(c.skills[key], skillCap(c, key));
  if (!newTeam) c.team = { ...c.team, strength: strength(rng, (50 + C.edge[lv]) * 0.5 + c.team.strength * 0.5, 6) };
  const base = lv === 'hs' ? 50 : lv === 'college' ? COLLEGE_RIVAL[c.team.tier ?? 'mid'] + (c.yearIn - 1) : 72;
  c.rival = { name: `${rng.pick(FIRST)} ${rng.pick(LAST)}`, ovr: Math.round(base + rng.normal() * 3) };
  startSeason(c);
  return c;
}

// ---------------------------------------------------------------------------
// The end

export function hofScore(c: RbCareer): number {
  const n = careerAt(c, 'nfl');
  const count = (re: RegExp) => c.honors.filter((h) => re.test(h)).length;
  return n.yds / 130 + n.td / 3 + count(/All-Pro/) * 7 + count(/Valuable/) * 14 + count(/Rushing champion/) * 5 + count(/Pro Bowl/) * 2 + c.titles.filter((t) => /Super/.test(t)).length * 5;
}
export const HOF_LINE = 170;

function retire(c: RbCareer): RbCareer {
  c.stage = 'retired';
  c.season = null;
  c.hof = hofScore(c) >= HOF_LINE;
  c.news = [`${c.name} retires.`, ...c.news].slice(0, 14);
  return c;
}

/** Play the week without the player on the field. */
export function simWeek(c: RbCareer, difficulty: Difficulty = 'normal') {
  return applyGame(c, new RbGame(gameInput(c, difficulty, 'none')).finish());
}

export const contractText = (k: Contract | null) => (k ? `$${k.salary}M a year, ${k.years} year${k.years > 1 ? 's' : ''} left` : '');
export type { RbSeason };
