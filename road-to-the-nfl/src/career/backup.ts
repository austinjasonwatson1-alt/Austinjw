// Backups: a career, or everything in this browser, as a small text file the player keeps.
// Also remembers when each career was last backed up, so the game can remind you at the right time.

import { readBests, type ChallengeBests } from '../challenges/challenges';
import { readBadges, writeBadges, type BadgeBook } from './badges';
import { decode, encode, importCode, loadCareer, PREFIX, saveCareer, SLOTS } from './save';
import { readLegacy, type LegacyEntry } from './story';
import type { Career } from './types';

const ALL = 'RTNALL1:';
const BESTS = 'rtn.challenges';
const LEGACY = 'rtn.legacy';
const MARKS = 'rtn.backup';

export interface FullBackup {
  v: 1;
  savedAt: number;
  careers: Career[];
  legacy: LegacyEntry[];
  bests: ChallengeBests;
  badges: BadgeBook;
}

export function exportAll(): string {
  const careers = SLOTS.map(loadCareer).filter((c): c is Career => !!c);
  return encode(ALL, { v: 1, savedAt: Date.now(), careers, legacy: readLegacy(), bests: readBests(), badges: readBadges() } satisfies FullBackup);
}

export type Parsed = { kind: 'career'; career: Career } | { kind: 'all'; backup: FullBackup } | null;

/** Read a save code or the text of a backup file. */
export function parseBackup(text: string): Parsed {
  const t = text.trim();
  if (t.startsWith(PREFIX)) {
    const career = importCode(t, 1);
    return career ? { kind: 'career', career } : null;
  }
  const b = decode(ALL, t) as Partial<FullBackup> | null;
  if (!b || b.v !== 1 || !Array.isArray(b.careers)) return null;
  // Run each career through the same checks as a single code.
  const careers = b.careers.map((c) => importCode(encode(PREFIX, c), SLOTS.includes(c?.slot) ? c.slot : 1)).filter((c): c is Career => !!c);
  return { kind: 'all', backup: { v: 1, savedAt: b.savedAt ?? 0, careers, legacy: b.legacy ?? [], bests: { daily: {}, dailyKicks: {}, ladder: null, h2h: {}, ...b.bests }, badges: b.badges ?? {} } };
}

/** Combine two sets of challenge bests: the better score wins. */
export function mergeBests(a: ChallengeBests, b: ChallengeBests): ChallengeBests {
  const out: ChallengeBests = { daily: { ...a.daily }, dailyKicks: { ...a.dailyKicks }, ladder: a.ladder, h2h: { ...a.h2h } };
  for (const [d, s] of Object.entries(b.daily)) {
    if (out.daily[d] === undefined || s > out.daily[d]) {
      out.daily[d] = s;
      if (b.dailyKicks[d]) out.dailyKicks[d] = b.dailyKicks[d];
    }
  }
  if (b.ladder && (!out.ladder || b.ladder.rungs > out.ladder.rungs)) out.ladder = b.ladder;
  for (const [n, w] of Object.entries(b.h2h)) out.h2h[n] = Math.max(out.h2h[n] ?? 0, w);
  return out;
}

/** Restore everything: careers go back to their own slots; badges, bests and the legacy wall are merged. */
export function restoreAll(b: FullBackup): boolean {
  let ok = true;
  for (const c of b.careers) ok = saveCareer(c) && ok;
  try {
    const mine = readLegacy();
    const extra = b.legacy.filter((e) => !mine.some((m) => m.name === e.name && m.years === e.years));
    localStorage.setItem(LEGACY, JSON.stringify([...mine, ...extra].slice(0, 30)));
    localStorage.setItem(BESTS, JSON.stringify(mergeBests(readBests(), b.bests)));
  } catch {
    ok = false;
  }
  return writeBadges({ ...b.badges, ...readBadges() }) && ok;
}

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const careerFile = (c: Career) => `road-to-the-nfl-${slug(c.kicker.name) || 'career'}-${c.year}.txt`;
export const everythingFile = (d = new Date()) => `road-to-the-nfl-backup-${d.toISOString().slice(0, 10)}.txt`;

// ---------------------------------------------------------------------------
// Reminders

interface Mark {
  at: number;
  titles: number;
  nfl: boolean;
  seasons: number;
  retired: boolean;
}
const isNfl = (c: Career) => c.stage === 'nfl' || c.history.some((h) => h.stage === 'nfl');
const markOf = (c: Career): Mark => ({ at: Date.now(), titles: c.titles.length, nfl: isNfl(c), seasons: c.history.length, retired: c.stage === 'retired' });

function readMarks(): Record<string, Mark> {
  try {
    return (JSON.parse(localStorage.getItem(MARKS) ?? '{}') as Record<string, Mark>) ?? {};
  } catch {
    return {};
  }
}

/** This career is backed up (or the reminder was dismissed): stay quiet until the next big moment. */
export function markBackup(...cs: Career[]) {
  try {
    const m = readMarks();
    for (const c of cs) m[c.createdAt] = markOf(c);
    localStorage.setItem(MARKS, JSON.stringify(m));
  } catch {
    /* storage blocked */
  }
}

const SEASONS_BETWEEN = 3;

/** Why now is a good time to back up, or null. */
export function backupReason(c: Career): string | null {
  const m = readMarks()[c.createdAt] ?? { at: 0, titles: 0, nfl: false, seasons: 0, retired: false };
  if (c.stage === 'retired' && !m.retired) return 'That career is worth keeping.';
  if (c.titles.length > m.titles) return `You just won a title: ${c.titles[c.titles.length - 1]}.`;
  if (isNfl(c) && !m.nfl) return 'You made the NFL.';
  if (c.history.length - m.seasons >= SEASONS_BETWEEN) return `${c.history.length - m.seasons} seasons since your last backup.`;
  return null;
}
