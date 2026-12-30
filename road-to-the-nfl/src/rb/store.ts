// Saves and settings for the running back game. Kept apart from the kicker's saves.

import type { CelebrationId } from '../career/cosmetics';
import { decode, encode } from '../career/save';
import type { RbCareer } from './types';

const KEY = (slot: number) => `rb.career.${slot}`;
const PREFIX = 'RTNRB1:';
export const SLOTS = [1, 2, 3];

const valid = (c: unknown): c is RbCareer => {
  const x = c as RbCareer | null;
  return !!x && x.v === 1 && typeof x.name === 'string' && !!x.skills && !!x.team && Array.isArray(x.schedule) && Array.isArray(x.past) && Array.isArray(x.books);
};

export function load(slot: number): RbCareer | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY(slot)) ?? 'null') as unknown;
    return valid(c) ? { ...c, slot } : null;
  } catch {
    return null;
  }
}
export function save(c: RbCareer): boolean {
  try {
    localStorage.setItem(KEY(c.slot), JSON.stringify({ ...c, updatedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}
export function remove(slot: number) {
  try {
    localStorage.removeItem(KEY(slot));
  } catch {
    /* storage blocked */
  }
}
export const toCode = (c: RbCareer) => encode(PREFIX, c);
export function fromCode(code: string): RbCareer | null {
  const c = decode(PREFIX, code);
  return valid(c) ? c : null;
}

export interface RbSettings {
  carries: 'key' | 'every';
  learned: boolean; // has seen the how-to-run tips
  celebration: CelebrationId;
  cleats: string;
}
const defaults: RbSettings = { carries: 'key', learned: false, celebration: 'pump', cleats: '#f5f5f5' };
export function readRb(): RbSettings {
  try {
    return { ...defaults, ...(JSON.parse(localStorage.getItem('rb.settings') ?? '{}') as Partial<RbSettings>) };
  } catch {
    return { ...defaults };
  }
}
export function writeRb(s: Partial<RbSettings>) {
  try {
    localStorage.setItem('rb.settings', JSON.stringify({ ...readRb(), ...s }));
  } catch {
    /* storage blocked */
  }
}
