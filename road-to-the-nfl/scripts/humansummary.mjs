// Reads careers from humanprobe.ts on stdin and prints one row per player and difficulty.
import { createInterface } from 'node:readline';
const rows = [];
for await (const l of createInterface({ input: process.stdin })) if (l.startsWith('{')) rows.push(JSON.parse(l));
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;
const pct = (r, k) => { const m = r.reduce((a, x) => a + x[k][0], 0), n = r.reduce((a, x) => a + x[k][1], 0); return n ? Math.round((m / n) * 100) : '-'; };
const p = (s, n) => String(s).padStart(n);
console.log('player   level    n | FG% hs col nfl | NFL yrs | long | rings | AllPro ProBowl | HoF score med | first  hall  finalist  no NFL');
for (const pl of ['casual', 'average', 'sharp']) for (const d of ['easy', 'normal', 'hard']) {
  const r = rows.filter((x) => x.player === pl && x.d === d);
  if (!r.length) continue;
  const v = (re) => Math.round((r.filter((x) => re.test(x.verdict)).length / r.length) * 100) + '%';
  const av = (k) => (r.reduce((a, x) => a + x[k], 0) / r.length).toFixed(1);
  console.log(`${pl.padEnd(8)} ${d.padEnd(6)} ${p(r.length, 3)} | ${p(pct(r, 'hs'), 5)} ${p(pct(r, 'col'), 3)} ${p(pct(r, 'nfl'), 3)} | ${p(med(r.map((x) => x.seasons)), 7)} | ${p(med(r.map((x) => x.long)), 4)} | ${p(av('sb'), 5)} | ${p(av('allPro'), 6)} ${p(av('proBowl'), 7)} | ${p(med(r.map((x) => x.hof)).toFixed(2), 13)} | ${p(v(/^First-b/), 5)} ${p(v(/^Hall of Famer/), 5)} ${p(v(/finalist/), 9)} ${p(v(/ended early/), 7)}`);
}
