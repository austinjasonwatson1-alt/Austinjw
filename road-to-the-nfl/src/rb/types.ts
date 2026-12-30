import type { LevelKey, Weather } from '../config';
import type { StandingRow } from '../career/standings';
import type { Team } from '../career/types';
import type { RbSkills } from './run';

export type RbStage = LevelKey | 'retired';
export type RbSkillKey = keyof RbSkills;
export type Role = 'starter' | 'committee' | 'backup';

export interface Tally {
  g: number;
  car: number;
  yds: number;
  td: number;
  fum: number; // lost
  long: number;
  broken: number;
  hundred: number; // 100-yard games
}
export const blankTally = (): Tally => ({ g: 0, car: 0, yds: 0, td: 0, fum: 0, long: 0, broken: 0, hundred: 0 });

export interface RbGameResult {
  us: number;
  them: number;
  ot: boolean;
  me: Tally;
  out: boolean; // I was hurt and didn't play
}

export interface RbSched {
  week: number;
  opp: Team;
  home: boolean;
  playoff: boolean;
  label?: string;
  weather: Weather;
  dome: boolean;
  time: 'day' | 'night';
  result?: RbGameResult;
}

export interface RbSeason extends Tally {
  year: number;
  age: number;
  level: LevelKey;
  team: string;
  short: string;
  primary: string;
  w: number;
  l: number;
  finish: string; // "State champions", "Lost in the Divisional Round", ""
  honors: string[];
}

export interface Contract {
  years: number;
  salary: number; // $M a year
}

export interface RbOffer {
  id: string;
  team: Team;
  kind: string;
  note: string;
  contract?: Contract;
  role: Role;
}

export type RbPending =
  | { kind: 'review'; season: RbSeason; points: number; notes: string[] }
  | { kind: 'offers'; title: string; intro: string; offers: RbOffer[]; stay?: string; declare?: string; retire?: boolean }
  | { kind: 'draft'; team: Team; text: string; contract: Contract };

export interface RbRecord {
  id: string;
  label: string;
  stat: 'seasonYds' | 'gameYds' | 'careerYds' | 'seasonTd' | 'careerTd' | 'long';
  mark: number;
  mine?: number; // set once I hold it
  year?: number;
}
export interface RbBook {
  title: string;
  level: LevelKey;
  rows: RbRecord[];
}

export interface RbCareer {
  v: 1;
  slot: number;
  seed: number;
  tick: number; // how many random streams have been used
  name: string;
  number: string;
  hometown: string;
  school: string;
  stage: RbStage;
  yearIn: number; // 1-based season within the stage
  year: number;
  age: number;
  team: Team;
  skills: RbSkills;
  points: number;
  trust: number; // 0..100
  role: Role;
  rival: { name: string; ovr: number };
  wear: number; // 0..100, this season's punishment
  hurt: { weeks: number; what: string } | null;
  prep: 'reps' | 'film' | 'rest' | null; // this week's choice
  schedule: RbSched[];
  week: number;
  season: RbSeason | null;
  standings: { title: string; rows: StandingRow[] } | null;
  past: RbSeason[];
  books: RbBook[];
  honors: string[]; // "2027 All-State"
  titles: string[];
  news: string[];
  contract: Contract | null;
  earned: number; // career $M
  pending: RbPending | null;
  hof: boolean | null;
  updatedAt: number;
}
