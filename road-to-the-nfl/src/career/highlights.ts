// Highlight reel: the biggest kicks of a career, saved so they can be played again exactly.

import type { Career, Highlight } from './types';

export const MAX_HIGHLIGHTS = 16;

export interface MomentInfo {
  distance: number;
  made: boolean;
  record: boolean;
  clutch: 'winner' | 'tie' | 'lead' | null;
  titleGame: boolean;
  playoff: boolean;
}

/** How big a moment this was. Zero means not worth keeping. */
export function highlightScore(m: MomentInfo): number {
  if (!m.made) return 0;
  let s = 0;
  if (m.record) s += 60;
  if (m.clutch === 'winner') s += 50;
  else if (m.clutch === 'tie') s += 35;
  else if (m.clutch === 'lead') s += 15;
  if (m.titleGame) s += 20;
  else if (m.playoff) s += 8;
  if (m.distance >= 50) s += 10 + (m.distance - 50) * 2;
  const big = m.record || m.clutch === 'winner' || m.clutch === 'tie' || m.distance >= 50 || (m.titleGame && m.distance >= 40);
  return big ? s + m.distance / 10 : 0;
}

export function highlightTags(m: MomentInfo): string[] {
  const t: string[] = [];
  if (m.record) t.push('Record');
  if (m.clutch === 'winner') t.push('Game-winner');
  else if (m.clutch === 'tie') t.push('Ties it');
  if (m.titleGame) t.push('Title game');
  else if (m.playoff) t.push('Playoffs');
  if (m.distance >= 60) t.push('Long range');
  return t;
}

/** Keep the best moments: biggest first, never more than MAX_HIGHLIGHTS. */
export function addHighlights(c: Career, add: Highlight[]) {
  if (!add.length) return;
  const all = [...(c.highlights ?? []), ...add];
  all.sort((a, b) => b.score - a.score || b.year - a.year);
  c.highlights = all.slice(0, MAX_HIGHLIGHTS);
}

/** Newest first, for the reel. */
export function reel(c: Career): Highlight[] {
  return [...(c.highlights ?? [])].sort((a, b) => b.year - a.year || b.score - a.score);
}
