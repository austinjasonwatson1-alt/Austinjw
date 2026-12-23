// Looks you unlock with badges: cleats, the kicking tee and how your kicker celebrates.
// They never change a rating or a kick.

import { badgeById, readBadges, type BadgeBook } from './badges';

export type CelebrationId = 'pump' | 'sky' | 'airplane' | 'flex' | 'bow' | 'slide';

export interface LookItem {
  id: string;
  name: string;
  /** Hex colour, or 'team' for the team's trim colour. Unused for celebrations. */
  color?: string;
  /** Badge id or a number of badges. Nothing = yours from the start. */
  needs?: string | number;
}

export const CLEATS: LookItem[] = [
  { id: 'black', name: 'Black', color: '#0c0c0e' },
  { id: 'white', name: 'White', color: '#f4f6fa', needs: 3 },
  { id: 'team', name: 'Team colors', color: 'team', needs: 'varsity' },
  { id: 'red', name: 'Fire red', color: '#e5262b', needs: 'gw' },
  { id: 'volt', name: 'Volt', color: '#d6ff2e', needs: 'd55' },
  { id: 'ice', name: 'Ice blue', color: '#7fdcff', needs: 'snow' },
  { id: 'pink', name: 'Hot pink', color: '#ff4fa3', needs: 15 },
  { id: 'gold', name: 'Gold', color: '#f2c94c', needs: 'ring' },
];

export const TEES: LookItem[] = [
  { id: 'black', name: 'Black', color: '#17181c' },
  { id: 'orange', name: 'Orange', color: '#ff7a1a', needs: 2 },
  { id: 'team', name: 'Team colors', color: 'team', needs: 'state' },
  { id: 'white', name: 'White', color: '#f4f6fa', needs: 'daily10' },
  { id: 'volt', name: 'Volt', color: '#d6ff2e', needs: 'onside' },
  { id: 'gold', name: 'Gold', color: '#f2c94c', needs: 'natty' },
];

export const CELEBRATIONS: (LookItem & { id: CelebrationId })[] = [
  { id: 'pump', name: 'Fists up' },
  { id: 'sky', name: 'Point to the sky', needs: 'd50' },
  { id: 'airplane', name: 'Airplane', needs: 'streak20' },
  { id: 'flex', name: 'Flex', needs: 'd60' },
  { id: 'bow', name: 'Take a bow', needs: 'roadWinner' },
  { id: 'slide', name: 'Knee slide', needs: 'playoff50' },
];

export interface Look {
  cleats: string;
  tee: string;
  celebration: CelebrationId;
}
const PLAIN: Look = { cleats: 'black', tee: 'black', celebration: 'pump' };

export function unlocked(item: LookItem, have: BadgeBook): boolean {
  if (item.needs === undefined) return true;
  return typeof item.needs === 'number' ? Object.keys(have).length >= item.needs : !!have[item.needs];
}

/** How to get a locked look, in words. */
export function howTo(item: LookItem): string {
  if (item.needs === undefined) return '';
  return typeof item.needs === 'number' ? `Earn ${item.needs} badges` : badgeById(item.needs)?.goal ?? '';
}

/** Looks that a set of new badges just opened up. */
export function newlyUnlocked(before: BadgeBook, after: BadgeBook): string[] {
  const groups: [string, LookItem[]][] = [['cleats', CLEATS], ['tee', TEES], ['celebration', CELEBRATIONS]];
  return groups.flatMap(([kind, items]) => items.filter((i) => !unlocked(i, before) && unlocked(i, after)).map((i) => `${i.name} ${kind}`));
}

const KEY = 'rtn.look';

/** The chosen look. Anything unknown or still locked falls back to the plain one. */
export function readLook(): Look {
  try {
    const l = { ...PLAIN, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Look>) };
    const have = readBadges();
    const ok = (items: LookItem[], id: string) => items.some((i) => i.id === id && unlocked(i, have));
    return {
      cleats: ok(CLEATS, l.cleats) ? l.cleats : PLAIN.cleats,
      tee: ok(TEES, l.tee) ? l.tee : PLAIN.tee,
      celebration: ok(CELEBRATIONS, l.celebration) ? l.celebration : PLAIN.celebration,
    };
  } catch {
    return PLAIN;
  }
}

export function writeLook(l: Partial<Look>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readLook(), ...l }));
  } catch {
    /* storage blocked */
  }
}

export function colorOf(items: LookItem[], id: string, teamColor: string): string {
  const c = items.find((i) => i.id === id)?.color ?? items[0].color!;
  return c === 'team' ? teamColor : c;
}
