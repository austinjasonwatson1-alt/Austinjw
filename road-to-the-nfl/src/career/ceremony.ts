// The end of the road: the last press conference, jersey retirements, the career film and, for the
// best, induction night. Everything here is worked out from the career itself. No UI code.

import { careerTotals } from './career';
import { reel } from './highlights';
import type { Career, Highlight, SeasonLine } from './types';

export const isHallOfFamer = (verdict: string | undefined) => /Hall of Famer$/.test(verdict ?? '');

export interface JerseyHonor {
  level: 'hs' | 'college' | 'nfl';
  team: string;
  primary: string;
  secondary: string;
  years: string;
  why: string; // "2 state titles and All-State honors"
}

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? `a ${one}` : `${n} ${many}`);
const join = (xs: string[]) => (xs.length <= 1 ? xs[0] ?? '' : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const count = (ls: SeasonLine[], re: RegExp) => ls.reduce((n, l) => n + l.honors.filter((h) => re.test(h)).length, 0);
const champs = (ls: SeasonLine[]) => ls.filter((l) => /Champion$/.test(l.postseason)).length;

/** Colours for a team you played for: from the highlights (they keep the whole team), or the last team's. */
function colorsOf(c: Career, team: string): [string, string] {
  const t = (c.highlights ?? []).find((h) => h.scene.team.name === team)?.scene.team ?? (c.team?.name === team ? c.team : null);
  return t ? [t.primary, t.secondary] : ['#1a2340', '#f2c94c'];
}

/** Teams that hang up your number, and why. One team per level at most, the best case wins. */
export function jerseyHonors(c: Career): JerseyHonor[] {
  const out: JerseyHonor[] = [];
  for (const level of ['hs', 'college', 'nfl'] as const) {
    const all = c.history.filter((l) => l.stage === level && l.games > 0);
    let best: { score: number; h: JerseyHonor } | null = null;
    for (const team of new Set(all.map((l) => l.team))) {
      const ls = all.filter((l) => l.team === team);
      const rings = champs(ls);
      const top = count(ls, level === 'hs' ? /All-State/ : level === 'college' ? /All-American|National Kicker/ : /All-Pro/);
      const bowls = level === 'nfl' ? count(ls, /Pro Bowl/) : 0;
      const seasons = ls.length;
      const why: string[] = [];
      if (rings) why.push(level === 'hs' ? plural(rings, 'state title') : level === 'college' ? plural(rings, 'national title') : plural(rings, 'Super Bowl'));
      if (top) why.push(level === 'hs' ? 'All-State honors' : level === 'college' ? 'All-American honors' : top === 1 ? 'an All-Pro season' : `${top} All-Pro honors`);
      if (bowls) why.push(plural(bowls, 'Pro Bowl'));
      // Schools honor a title or a top award. NFL teams want years as well.
      const earned = level === 'nfl' ? (seasons >= 5 && (rings > 0 || top > 0 || bowls >= 2)) || seasons >= 10 : rings > 0 || top > 0;
      if (!earned) continue;
      if (level === 'nfl') why.unshift(`${seasons} seasons`);
      const [primary, secondary] = colorsOf(c, team);
      const score = rings * 3 + top * 2 + bowls + seasons * 0.5;
      const years = seasons === 1 ? `${ls[0].year}` : `${ls[0].year}–${ls[ls.length - 1].year}`;
      if (!best || score > best.score) best = { score, h: { level, team, primary, secondary, years, why: join(why) } };
    }
    if (best) out.push(best.h);
  }
  return out;
}

/** The career film: the biggest kicks, in the order they happened. */
export function careerFilm(c: Career, n = 5): Highlight[] {
  return reel(c)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .sort((a, b) => a.year - b.year);
}

export interface FarewellChoice {
  label: string;
  quote: string;
}

/** The last question at the last press conference. */
export function farewell(c: Career): { question: string; choices: FarewellChoice[] } {
  const first = c.kicker.name.split(' ')[0];
  const t = careerTotals(c);
  const where = c.kicker.hometown || c.kicker.school || 'home';
  const best = careerFilm(c, 1)[0];
  return {
    question: `${first}, ${t.nflSeasons > 0 ? `${t.nflSeasons} NFL season${t.nflSeasons === 1 ? '' : 's'}` : `${c.history.length} season${c.history.length === 1 ? '' : 's'} of football`}, ${t.fgm} field goals. What do you want people to remember?`,
    choices: [
      { label: 'The people', quote: `Every one of those kicks had a snapper and a holder. I just got to be the last one to touch it.` },
      { label: 'The moment', quote: best ? `That ${best.title.replace(' field goal', 'er')} in ${best.year}. I can still feel it come off my foot.` : `Walking out there with the game on my foot. There is nothing like it.` },
      { label: 'The road', quote: `Some kid in ${where} is out kicking alone at a goalpost tonight. Tell them it can happen.` },
    ],
  };
}

export type PresenterId = 'coach' | 'holder' | 'family';
export const PRESENTERS: { id: PresenterId; name: string; note: string }[] = [
  { id: 'coach', name: 'Your high school coach', note: 'The first one who trusted you with a game.' },
  { id: 'holder', name: 'Your longtime holder', note: 'Years of kneeling in front of your foot, and never a flinch.' },
  { id: 'family', name: 'Your family', note: 'They drove you to every camp.' },
];

/** The year the bust goes up: five years after the last kick, or a few more if the voters made you wait. */
export function classYear(c: Career): number {
  return c.year + (/^First-ballot/.test(c.summary?.verdict ?? '') ? 5 : 8);
}

/** The induction speech, one short paragraph at a time, built from what really happened. */
export function speech(c: Career, presenter: PresenterId): string[] {
  const t = careerTotals(c);
  const out: string[] = [];
  const school = c.kicker.school || 'my high school';
  out.push(
    presenter === 'coach'
      ? `Coach, you gave a skinny kid at ${school} the ball and said "just swing." I never stopped.`
      : presenter === 'holder'
        ? `The best hands in football, and nobody knows the name. Tonight you all do. Stand up.`
        : `Mom, Dad, everyone who sat in the cold in ${c.kicker.hometown || 'those bleachers'}: this jacket is as much yours as mine.`,
  );
  if (c.draftNote === 'Undrafted') out.push('Two hundred and some names got called on draft weekend. Mine was not one of them. I kept the list.');
  else if (c.draftNote) out.push(`They picked me in ${c.draftNote.replace(/ \(.*\)$/, '').toLowerCase()}. People laughed that a team spent a pick on a kicker.`);
  const sb = c.titles.filter((x) => /Super Bowl/.test(x)).length;
  const film = careerFilm(c, 16);
  const gw = film.filter((h) => h.tags.includes('Game-winner')).sort((a, b) => b.score - a.score)[0];
  if (gw) out.push(`People ask about the ${gw.title.replace(' field goal', 'er')} in ${gw.year}. ${gw.context.split(' · ')[0]}. I had never heard a stadium that loud, or my own head that quiet.`);
  if (sb) out.push(sb === 1 ? 'We won a Super Bowl together. I think about that locker room every day.' : `${sb} rings. I can tell you who snapped the ball in every one of those games.`);
  if ((c.tally?.cuts ?? 0) > 0) out.push(`I got cut ${c.tally!.cuts === 1 ? 'once' : c.tally!.cuts === 2 ? 'twice' : `${c.tally!.cuts} times`}. If you are sitting in a car with your cleats in a trash bag tonight, stay ready.`);
  if (c.heir?.bond === 'mentor') out.push(`${c.heir.name}, they drafted you to take my job. Teaching you to do it was the best thing I did in my last years.`);
  if (c.nemesis?.name) out.push(`${c.nemesis.name}, you were the senior with the job when I showed up, and I have been chasing you ever since. Thank you for that.`);
  out.push(`${t.nflFgm} NFL field goals. ${t.nflFga - t.nflFgm} misses, and I remember every one. It is always the next kick. Thank you.`);
  return out;
}
