import type { Farewell, Heir, Hurt } from './late';
import type { LevelKey, Weather } from '../config';
import type { KickInputs, KickerRatings, KickSetup } from '../kick/physics';
import type { RecordBook } from './records';
import type { Standings } from './standings';
import type { League } from './league';
import type { Deal, Staff } from './business';
import type { Counters, Nemesis, Slump, TraitId } from './story';

export type Stage = 'hs' | 'college' | 'draft' | 'nfl' | 'retired';
export type SkillKey = keyof KickerRatings;
export type Role = 'starter' | 'backup' | 'unsigned';

export interface Team {
  name: string;
  short: string;
  primary: string;
  secondary: string;
  strength: number; // 0..100 team quality this season
  base?: number; // a contender or a rebuilding team: the average this team's strength is rolled around
  tier?: 'major' | 'mid' | 'small';
  conference?: string;
}

export interface Rival {
  name: string;
  overall: number;
}

export interface KickLog {
  d: number; // distance, yards
  made: boolean;
  xp: boolean;
  pressure: number;
  gw: boolean; // a game-winning (or tying) attempt
  q: number;
  clock: string;
  by: 'me' | 'rival';
  vouched?: boolean; // you told the coach you could make it
}

export interface GameResult {
  us: number;
  them: number;
  kicks: KickLog[]; // mine
  pointsEarned: number;
  trustBefore: number;
  trustAfter: number;
  notes: string[];
  ot: boolean;
}

export interface SchedGame {
  week: number;
  opp: Team;
  home: boolean;
  label?: string; // "State Quarterfinal", "Wild Card", "Bowl Game"…
  playoff: boolean;
  weather: Weather;
  windMph: number;
  windToDeg: number;
  tempF: number;
  time?: 'day' | 'night';
  dome?: boolean;
  swirl?: boolean;
  result?: GameResult;
}

export interface SeasonLine {
  year: number;
  age: number;
  stage: 'hs' | 'college' | 'nfl';
  label: string; // Junior, Freshman, Rookie, Year 3…
  team: string;
  teamShort: string;
  role: Role;
  games: number;
  w: number;
  l: number;
  fgm: number;
  fga: number;
  xpm: number;
  xpa: number;
  long: number;
  points: number;
  honors: string[];
  postseason: string;
  pts?: number; // skill points earned this season
  trustEnd?: number;
}

export interface Contract {
  years: number;
  salary: number; // $M per year
}

export interface Offer {
  id: string;
  kind: 'walkon' | 'scholarship' | 'starter' | 'drafted' | 'udfa' | 'freeAgent' | 'transfer';
  team: Team;
  title: string;
  note: string;
  rivalOvr: number | null; // null = the job is yours
  contract?: Contract;
}

export type Pending =
  | { kind: 'camp'; title: string; rival: Rival; why: string }
  | { kind: 'showcase'; purpose: 'recruiting' | 'draft' }
  | { kind: 'offers'; title: string; offers: Offer[] }
  | { kind: 'declare'; forced: boolean }
  | { kind: 'draftResult'; text: string; drafted: boolean; offer: Offer | null }
  | { kind: 'tryout'; team: Team; contract: Contract }
  | { kind: 'review'; line: SeasonLine; notes: string[] }
  | { kind: 'offseason'; campDone: boolean }
  | { kind: 'portal'; offers: Offer[]; campDone: boolean }
  | { kind: 'retired' };

export interface KickerProfile {
  name: string;
  hometown: string;
  school: string;
  foot: 'R' | 'L';
  number: string;
}

export interface Career {
  v: 1;
  slot: number;
  createdAt: number;
  updatedAt: number;
  seed: number;
  kicker: KickerProfile;
  stage: Stage;
  level: LevelKey;
  year: number;
  age: number;
  seasonNo: number; // season number within the stage (1 = junior / freshman / rookie)
  skills: KickerRatings;
  points: number;
  trust: number;
  team: Team | null;
  role: Role;
  rival: Rival | null;
  rivalForm: boolean[]; // the starter's recent kicks, when I'm the backup
  schedule: SchedGame[];
  week: number; // index of the next game in schedule (or week counter while unsigned)
  inSeason: boolean;
  drillDone: boolean;
  drillBank?: number; // drill progress toward the next level
  stars: number | null;
  recruitScore: number | null;
  contract: Contract | null;
  pending: Pending | null;
  season: SeasonLine | null;
  history: SeasonLine[];
  log: { d: number; made: boolean; xp: boolean; stage: 'hs' | 'college' | 'nfl'; p?: boolean; gw?: boolean; v?: boolean }[]; // p = high pressure, gw = clutch, v = vouched
  lastTen: boolean[]; // last NFL FG attempts, newest last
  honors: string[];
  titles: string[];
  news: string[];
  longest: number;
  unsignedWeeks: number;
  draftNote: string | null;
  settings: { autoXp: boolean; bigOnly?: boolean };
  summary: CareerSummary | null;
  records?: RecordBook | null;
  collegeBooks?: RecordBook[]; // conference and college football (FBS) records
  recordsBroken?: string[];
  standings?: Standings | null;
  transfers?: number;
  league?: League | null;
  tally?: Tally;
  money?: number; // $M banked (NFL)
  staff?: Staff;
  deals?: Deal[];
  welcomed?: boolean; // dismissed the first-day explainer
  milestones?: string[]; // ladder:step ids already reached
  staffFresh?: string[]; // hired this offseason: already paid for the coming season
  traits?: TraitId[];
  counters?: Counters;
  slump?: Slump | null;
  nemesis?: Nemesis | null;
  timeline?: TimelineEvent[];
  highlights?: Highlight[];
  hurt?: Hurt | null; // a nagging injury (NFL)
  heir?: Heir | null; // the kicker drafted to replace you
  heirSince?: number; // year the last one was drafted
  farewell?: Farewell; // the announced last season
  springYear?: number; // the offseason you last answered "are you coming back?"
  contestYear?: number; // last Pro Bowl skills contest
  ceremony?: CeremonyLog; // how the retirement ceremony went (missing until it has been seen)
}

export interface CeremonyLog {
  farewell: string | null; // what you said at the last press conference
  presenter: string | null; // who presented you in Canton
}

export type TimelineKind = 'start' | 'debut' | 'firstFg' | 'clutch' | 'record' | 'milestone' | 'title' | 'honor' | 'move' | 'draft' | 'contract' | 'cut' | 'retire';

/** One moment on the career timeline. */
export interface TimelineEvent {
  year: number;
  age: number;
  stage: Stage;
  kind: TimelineKind;
  text: string;
}

/** A saved kick that can be played again exactly as it happened. */
export interface Highlight {
  id: string;
  year: number;
  stage: 'hs' | 'college' | 'nfl';
  title: string; // "63-yard field goal"
  context: string; // "State Championship vs Eastgate · 2nd 3:48"
  tags: string[]; // Record, Game-winner, Title game, 55+…
  made: boolean;
  score: number; // how big a moment: decides what is kept
  shot: { setup: KickSetup; inputs: KickInputs; kicker: KickerRatings; seed: number };
  scene: {
    team: Team;
    opp: Team;
    home: boolean;
    venue: { time: 'day' | 'night'; dome: boolean; snowField: boolean };
    board: [string, string];
    endzone: string;
    cardTitle: string;
    cardTag?: string;
    clutch: 'winner' | 'tie' | 'lead' | null;
    recordLong: { value: number; scope: string }[] | null;
    bug: { us: number; them: number; q: number; clock: string };
    weatherLabel: string;
  };
}

export interface CareerSummary {
  points: number;
  fgm: number;
  fga: number;
  xpm: number;
  xpa: number;
  longest: number;
  nflPoints: number;
  nflSeasons: number;
  honors: string[];
  titles: string[];
  verdict: string;
  verdictNote: string;
}

/** Running counts for the career report. */
export interface Tally {
  askYes: number;
  askNo: number;
  vouchMade: number;
  vouchMiss: number;
  onsideAtt: number;
  onsideRec: number;
  keyKickoffs: number;
  pinned: number;
  kickoffOob: number;
  slumps: number;
  cuts: number;
}
