// How runs come out: npx vite-node scripts/rbprobe.ts -- [n]
import { autoRun, PLAYS, type RbSkills } from '../src/rb/run';
import type { Difficulty } from '../src/rb/tune';
const n = Number(process.argv.slice(2).filter((a) => a !== '--')[0] ?? 500);
const even = (r: number): RbSkills => ({ speed: r, agility: r, power: r, vision: r, security: r });
const show = (label: string, f: (i: number) => ReturnType<typeof autoRun>) => {
  const ys = Array.from({ length: n }, (_, i) => f(i));
  const y = ys.map((r) => r.yards).sort((a, b) => a - b);
  const pc = (g: (r: (typeof ys)[number]) => boolean) => `${((ys.filter(g).length / n) * 100).toFixed(1)}%`;
  console.log(label.padEnd(30), 'avg', (y.reduce((a, b) => a + b, 0) / n).toFixed(2), 'med', y[n >> 1], '| loss', pc((r) => r.yards < 0), '4+', pc((r) => r.yards >= 4), '10+', pc((r) => r.yards >= 10), '20+', pc((r) => r.yards >= 20), '40+', pc((r) => r.yards >= 40), '| brk', (ys.reduce((a, r) => a + r.broken, 0) / n).toFixed(2), 'fum', pc((r) => r.fumble), 'sec', (ys.reduce((a, r) => a + r.seconds, 0) / n).toFixed(1));
};
const base = (i: number, r: number, level: 'hs' | 'college' | 'nfl', def: number, line: number, difficulty: Difficulty = 'normal') => ({ level, play: PLAYS[i % 5].id, side: (i % 2 ? 1 : -1) as 1 | -1, yardsToGoal: 70, toGo: 10, startX: 0, skills: even(r), line, def, difficulty, seed: i * 7919 + 13 });
const t0 = Date.now();
for (const q of [0.3, 0.6, 0.9]) show(`NFL 78 vs 78, quality ${q}`, (i) => autoRun(base(i, 78, 'nfl', 78, 77), q));
for (const p of PLAYS) show(`  ${p.name}`, (i) => autoRun({ ...base(i, 78, 'nfl', 78, 77), play: p.id }, 0.6));
for (const r of [60, 90, 99]) show(`NFL ${r} vs 78, quality .6`, (i) => autoRun(base(i, r, 'nfl', 78, 77), 0.6));
show('HS 50 vs 47', (i) => autoRun(base(i, 50, 'hs', 47, 50), 0.6));
show('College 65 vs 63', (i) => autoRun(base(i, 65, 'college', 63, 63), 0.6));
for (const d of ['easy', 'hard'] as const) show(`NFL 78, ${d}`, (i) => autoRun(base(i, 78, 'nfl', 78, 77, d), 0.6));
show('Goal line, 2 to go', (i) => autoRun({ ...base(i, 78, 'nfl', 78, 77), yardsToGoal: 2, toGo: 2 }, 0.6));
for (const k of ['speed', 'agility', 'power'] as const) show(`99 ${k}, rest 70`, (i) => autoRun({ ...base(i, 70, 'nfl', 78, 77), skills: { ...even(70), [k]: 99 } }, 0.6));
console.log(`${Date.now() - t0} ms`);
