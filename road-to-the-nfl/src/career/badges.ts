// Badges: goals that carry across every career in this browser. Each check is a pure function of a
// career (or of the challenge bests), so old saves earn what they already did. The current season's
// games are still in the save, so weather and game-situation badges read from there.

import { dailyStreak, readBests, type ChallengeBests } from '../challenges/challenges';
import { careerTotals } from './career';
import type { Career, KickLog, SchedGame, SeasonLine } from './types';

export type BadgeGroup = 'High school' | 'College' | 'NFL' | 'Range' | 'Weather' | 'Clutch' | 'Accuracy' | 'Legacy' | 'Challenges';
export const GROUPS: BadgeGroup[] = ['High school', 'College', 'NFL', 'Range', 'Weather', 'Clutch', 'Accuracy', 'Legacy', 'Challenges'];

export interface BadgeDef {
  id: string;
  name: string;
  goal: string;
  group: BadgeGroup;
  career?: (c: Career) => boolean;
  challenge?: (b: ChallengeBests) => boolean;
}

const lines = (c: Career): SeasonLine[] => [...c.history, ...(c.inSeason && c.season ? [c.season] : [])];
const at = (c: Career, stage: SeasonLine['stage']) => lines(c).filter((l) => l.stage === stage);
const honor = (c: Career, re: RegExp) => c.honors.some((h) => re.test(h));
const titles = (c: Career, re: RegExp) => c.titles.filter((t) => re.test(t)).length;
const longest = (c: Career, d: number) => c.log.some((k) => k.made && !k.xp && k.d >= d);
const record = (c: Career, re: RegExp) => (c.recordsBroken ?? []).some((r) => re.test(r));
const won = (g: SchedGame) => !!g.result && g.result.us > g.result.them;
/** A made field goal in one of this season's games that fits. */
const fg = (c: Career, f: (k: KickLog, g: SchedGame) => boolean) => c.schedule.some((g) => (g.result?.kicks ?? []).some((k) => k.made && !k.xp && f(k, g)));
const pct = (l: SeasonLine) => (l.fga ? l.fgm / l.fga : 0);

/** The most NFL seasons in a row at or above a field-goal percentage (seasons need 10 tries to count). */
export function accurateRun(c: Career, p: number): number {
  let run = 0;
  let best = 0;
  for (const l of c.history.filter((h) => h.stage === 'nfl')) {
    run = l.fga >= 10 && pct(l) >= p ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** Finished regular seasons only: a season still being played can't be called perfect yet. */
const doneSeason = (c: Career, f: (l: SeasonLine) => boolean) => c.history.some(f);

export const BADGES: BadgeDef[] = [
  { id: 'first', name: 'First of many', goal: 'Make a field goal in a game', group: 'High school', career: (c) => longest(c, 1) },
  { id: 'varsity', name: 'Varsity', goal: 'Start for your high school', group: 'High school', career: (c) => at(c, 'hs').some((l) => l.role === 'starter' && l.games > 0) },
  { id: 'allState', name: 'All-State', goal: 'Be named All-State', group: 'High school', career: (c) => honor(c, /All-State/) },
  { id: 'fiveStar', name: 'Five-star leg', goal: 'Earn a five-star recruit rating', group: 'High school', career: (c) => (c.stars ?? 0) >= 5 },
  { id: 'state', name: 'State champs', goal: 'Win a state title', group: 'High school', career: (c) => titles(c, /State Champion/) > 0 },
  { id: 'stateJunior', name: 'Ahead of schedule', goal: 'Win state as a junior', group: 'High school', career: (c) => at(c, 'hs').some((l) => l.label === 'Junior' && l.postseason === 'State Champion') },

  { id: 'bowl', name: 'Bowl season', goal: 'Win a college bowl game', group: 'College', career: (c) => at(c, 'college').some((l) => l.postseason === 'Won bowl game') },
  { id: 'natty', name: 'Top of the polls', goal: 'Win a national championship', group: 'College', career: (c) => titles(c, /National Champion/) > 0 },
  { id: 'allAmerican', name: 'All-American', goal: 'Be named All-American', group: 'College', career: (c) => honor(c, /All-American/) },
  { id: 'kickerOfYear', name: 'Best in the nation', goal: 'Win National Kicker of the Year', group: 'College', career: (c) => honor(c, /National Kicker of the Year/) },
  { id: 'portal', name: 'New colors', goal: 'Transfer, then make a field goal for the new school', group: 'College', career: (c) => (c.transfers ?? 0) > 0 && new Set(at(c, 'college').filter((l) => l.fgm > 0).map((l) => l.team)).size >= 2 },

  { id: 'drafted', name: 'Name called', goal: 'Get drafted', group: 'NFL', career: (c) => /^Round/.test(c.draftNote ?? '') },
  { id: 'undrafted', name: "Nobody's pick", goal: 'Go undrafted and still start in the NFL', group: 'NFL', career: (c) => c.draftNote === 'Undrafted' && at(c, 'nfl').some((l) => l.role === 'starter' && l.games > 0) },
  { id: 'proBowl', name: 'Pro Bowler', goal: 'Make a Pro Bowl', group: 'NFL', career: (c) => honor(c, /Pro Bowl/) },
  { id: 'allPro', name: 'First team', goal: 'Be named First-team All-Pro', group: 'NFL', career: (c) => honor(c, /First-team All-Pro/) },
  { id: 'ring', name: 'Ring season', goal: 'Win a Super Bowl', group: 'NFL', career: (c) => titles(c, /Super Bowl/) > 0 },
  { id: 'dynasty', name: 'Handful of rings', goal: 'Win three Super Bowls in one career', group: 'NFL', career: (c) => titles(c, /Super Bowl/) >= 3 },
  { id: 'oneHelmet', name: 'One helmet', goal: 'Play ten NFL seasons for one team', group: 'NFL', career: (c) => Object.values(at(c, 'nfl').filter((l) => l.games > 0).reduce<Record<string, number>>((m, l) => ({ ...m, [l.team]: (m[l.team] ?? 0) + 1 }), {})).some((n) => n >= 10) },
  { id: 'journeyman', name: 'Have leg, will travel', goal: 'Make a field goal for four NFL teams', group: 'NFL', career: (c) => new Set(at(c, 'nfl').filter((l) => l.fgm > 0).map((l) => l.team)).size >= 4 },

  { id: 'd50', name: 'Fifty club', goal: 'Make a 50-yarder in a game', group: 'Range', career: (c) => longest(c, 50) },
  { id: 'd55', name: 'Logo range', goal: 'Make a 55-yarder in a game', group: 'Range', career: (c) => longest(c, 55) },
  { id: 'd60', name: 'Sixty club', goal: 'Make a 60-yarder in a game', group: 'Range', career: (c) => longest(c, 60) },
  { id: 'd65', name: 'Own side of midfield', goal: 'Make a 65-yarder in a game', group: 'Range', career: (c) => longest(c, 65) },
  { id: 'nflLong', name: 'Longest ever', goal: 'Make a 67-yarder in the NFL, past the real record', group: 'Range', career: (c) => c.log.some((k) => k.made && !k.xp && k.stage === 'nfl' && k.d >= 67) },

  { id: 'snow', name: 'Snow boots', goal: 'Make a field goal in the snow', group: 'Weather', career: (c) => fg(c, (_k, g) => g.weather === 'snow') },
  { id: 'snow60', name: 'Avalanche', goal: 'Make a 60-yarder in the snow', group: 'Weather', career: (c) => fg(c, (k, g) => g.weather === 'snow' && k.d >= 60) },
  { id: 'rain50', name: 'Mudder', goal: 'Make a 50-yarder in the rain', group: 'Weather', career: (c) => fg(c, (k, g) => g.weather === 'rain' && k.d >= 50) },
  { id: 'gale', name: 'Into the gale', goal: 'Make a 40-yarder in wind of 18 mph or more', group: 'Weather', career: (c) => fg(c, (k, g) => g.windMph >= 18 && k.d >= 40) },

  { id: 'gw', name: 'Cold blood', goal: 'Win a game with a late kick', group: 'Clutch', career: (c) => fg(c, (k, g) => k.gw && won(g)) || (c.timeline ?? []).some((e) => e.kind === 'clutch') },
  { id: 'gw10', name: 'Ten walk-offs', goal: 'Make ten game-winning or tying kicks in one career', group: 'Clutch', career: (c) => c.log.filter((k) => k.gw && k.made && !k.xp).length >= 10 },
  { id: 'roadWinner', name: 'Silence the crowd', goal: 'Win a road game with a late kick', group: 'Clutch', career: (c) => fg(c, (k, g) => k.gw && !g.home && won(g)) },
  { id: 'overtime', name: 'Overtime pay', goal: 'Win a game with a kick in overtime', group: 'Clutch', career: (c) => fg(c, (k, g) => k.gw && k.q >= 5 && won(g)) },
  { id: 'playoff50', name: 'January leg', goal: 'Make a 50-yarder in a playoff game', group: 'Clutch', career: (c) => fg(c, (k, g) => g.playoff && k.d >= 50) },
  { id: 'sbWinner', name: 'Every kid in the backyard', goal: 'Win a Super Bowl with a late kick', group: 'Clutch', career: (c) => fg(c, (k, g) => k.gw && g.label === 'Super Bowl' && won(g)) },
  { id: 'onside', name: 'Hands team', goal: 'Kick an onside kick your team recovers', group: 'Clutch', career: (c) => (c.tally?.onsideRec ?? 0) > 0 },

  { id: 'fiveForFive', name: 'Five for five', goal: 'Make five field goals in a game without a miss', group: 'Accuracy', career: (c) => c.schedule.some((g) => { const k = (g.result?.kicks ?? []).filter((x) => !x.xp); return k.length >= 5 && k.every((x) => x.made); }) },
  { id: 'streak20', name: 'Locked in', goal: 'Make 20 field goals in a row', group: 'Accuracy', career: (c) => (c.counters?.bestStreak ?? 0) >= 20 },
  { id: 'streak40', name: 'Forty straight', goal: 'Make 40 field goals in a row', group: 'Accuracy', career: (c) => (c.counters?.bestStreak ?? 0) >= 40 },
  { id: 'perfectSeason', name: 'Spotless', goal: 'Finish a season without a miss (15 field goals or more)', group: 'Accuracy', career: (c) => doneSeason(c, (l) => l.fga >= 15 && l.fgm === l.fga) },
  { id: 'decade90', name: 'Decade of money', goal: 'Hit 90% in ten straight NFL seasons', group: 'Accuracy', career: (c) => accurateRun(c, 0.9) >= 10 },

  { id: 'schoolRecord', name: 'In the book', goal: 'Break a school, program or conference record', group: 'Legacy', career: (c) => (c.recordsBroken ?? []).length > 0 },
  { id: 'nflRecord', name: 'Rewrite history', goal: 'Break an NFL record', group: 'Legacy', career: (c) => record(c, /NEW NFL RECORD/) },
  { id: 'points2000', name: 'Two thousand', goal: 'Score 2,000 NFL points in one career', group: 'Legacy', career: (c) => careerTotals({ ...c, history: lines(c) }).nflPoints >= 2000 },
  { id: 'forty', name: 'Still got it', goal: 'Make a field goal at 40 or older', group: 'Legacy', career: (c) => lines(c).some((l) => l.age >= 40 && l.fgm > 0) },
  { id: 'hof', name: 'Gold jacket', goal: 'Reach the Hall of Fame', group: 'Legacy', career: (c) => /Hall of Famer$/.test(c.summary?.verdict ?? '') },
  { id: 'firstBallot', name: 'First ballot', goal: 'Reach the Hall of Fame on the first ballot', group: 'Legacy', career: (c) => /^First-ballot/.test(c.summary?.verdict ?? '') },

  { id: 'daily10', name: 'Clean sheet', goal: 'Make all ten kicks in a Daily kick round', group: 'Challenges', challenge: (b) => Object.values(b.dailyKicks).some((k) => k.length >= 10 && k.every((x) => x.made)) },
  { id: 'daily7', name: 'Creature of habit', goal: 'Play the Daily kick seven days in a row', group: 'Challenges', challenge: (b) => dailyStreak(b) >= 7 },
  { id: 'ladder58', name: 'Top rungs', goal: 'Make a 58-yarder on the Distance ladder', group: 'Challenges', challenge: (b) => (b.ladder?.long ?? 0) >= 58 },
];

export const badgeById = (id: string) => BADGES.find((b) => b.id === id) ?? null;

export const earnedByCareer = (c: Career): string[] => BADGES.filter((b) => b.career?.(c)).map((b) => b.id);
export const earnedByChallenges = (b: ChallengeBests): string[] => BADGES.filter((x) => x.challenge?.(b)).map((x) => x.id);

// ---------------------------------------------------------------------------
// Storage: once earned, a badge stays, even if the career is deleted.

const KEY = 'rtn.badges';

export interface BadgeWin {
  at: number;
  by: string; // the kicker, or "Challenges"
  year: number | null; // season it was earned in
}
export type BadgeBook = Record<string, BadgeWin>;

export function readBadges(): BadgeBook {
  try {
    const b = JSON.parse(localStorage.getItem(KEY) ?? '{}') as BadgeBook;
    return b && typeof b === 'object' && !Array.isArray(b) ? b : {};
  } catch {
    return {};
  }
}

export function writeBadges(b: BadgeBook): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
    return true;
  } catch {
    return false;
  }
}

function add(ids: string[], by: string, year: number | null): BadgeDef[] {
  const have = readBadges();
  const fresh = ids.filter((id) => !have[id]);
  if (!fresh.length) return [];
  // A pile at once means an older save catching up: we don't know which year each one happened.
  const when = fresh.length > 6 ? null : year;
  for (const id of fresh) have[id] = { at: Date.now(), by, year: when };
  // Storage blocked: don't announce the same badges after every game.
  if (!writeBadges(have)) return [];
  return fresh.map((id) => badgeById(id)!);
}

/** Save anything this career has newly earned. Returns the new badges. */
export const awardCareer = (c: Career): BadgeDef[] => add(earnedByCareer(c), c.kicker.name, c.year);
export const awardChallenges = (): BadgeDef[] => add(earnedByChallenges(readBests()), 'Challenges', null);
