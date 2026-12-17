import { describe, expect, it } from 'vitest';
import { COLLEGES, HS_COLORS, NFL_TEAMS } from '../src/career/data';
import { inkOn } from '../src/career/look';
import { readSettings } from '../src/career/story';

function lum(hex: string) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe('accessibility', () => {
  it('score-bug text is readable on every team colour', () => {
    const colours = [...NFL_TEAMS.map((t) => t.primary), ...COLLEGES.map((t) => t.primary), ...HS_COLORS.map((c) => (Array.isArray(c) ? c[0] : (c as { primary: string }).primary))];
    const worst = colours.map((c) => ({ c, r: contrast(c, inkOn(c)) })).sort((a, b) => a.r - b.r)[0];
    expect(worst.r).toBeGreaterThanOrEqual(4.4);
  });

  it('settings default to full motion and standard meters where the system has no preference', () => {
    const s = readSettings();
    expect(s.motion).toBe('full');
    expect(s.meters).toBe('standard');
  });
});
