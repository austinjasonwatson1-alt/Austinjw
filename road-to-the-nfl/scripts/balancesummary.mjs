// Summarizes balanceprobe output (JSON lines on stdin), grouped by play quality.
import { readFileSync } from 'node:fs';
const rows = readFileSync(0, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
const groups = Object.groupBy ? Object.groupBy(rows, (r) => r.q) : rows.reduce((g, r) => ((g[r.q] ??= []).push(r), g), {});
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (xs, f) => `${Math.round((100 * xs.filter(f).length) / xs.length)}%`;
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
for (const [q, rs] of Object.entries(groups)) {
  const n = rs.length;
  const ok = (v) => v !== null;
  console.log(`\nquality ${q} · ${n} careers`);
  console.log(`  peak OVR avg ${avg(rs.map((r) => r.maxOvr)).toFixed(1)} · reach 90 ${pct(rs, (r) => ok(r.age90))} (median age ${med(rs.map((r) => r.age90).filter(ok))}) · reach 99 ${pct(rs, (r) => ok(r.age99))} · seasons at 99 avg ${avg(rs.map((r) => r.yearsAt99)).toFixed(1)}`);
  console.log(`  college starter seasons ${avg(rs.map((r) => r.colStarter)).toFixed(1)} · drafted ${pct(rs, (r) => r.drafted)} · NFL seasons avg ${avg(rs.map((r) => r.nflSeasons)).toFixed(1)} (median ${med(rs.map((r) => r.nflSeasons))}) · retire age median ${med(rs.map((r) => r.retireAge))}`);
  const fgm = rs.reduce((a, r) => a + r.nflFg[0], 0), fga = rs.reduce((a, r) => a + r.nflFg[1], 0);
  console.log(`  NFL FG ${(100 * fgm / Math.max(1, fga)).toFixed(1)}% · longest median ${med(rs.map((r) => r.longest))}`);
  console.log(`  titles per career: state ${avg(rs.map((r) => r.titles.hs)).toFixed(2)} · national ${avg(rs.map((r) => r.titles.col)).toFixed(2)} · Super Bowl ${avg(rs.map((r) => r.titles.nfl)).toFixed(2)} · any title ${pct(rs, (r) => r.titles.hs + r.titles.col + r.titles.nfl > 0)}`);
  console.log(`  honors avg ${avg(rs.map((r) => r.honors)).toFixed(1)} · All-Pro ${avg(rs.map((r) => r.allPro)).toFixed(1)} · Pro Bowl ${avg(rs.map((r) => r.proBowl)).toFixed(1)} · All-American ${avg(rs.map((r) => r.allAmerican)).toFixed(1)} · records ${avg(rs.map((r) => r.records)).toFixed(1)}`);
  const v = {};
  for (const r of rs) v[r.verdict] = (v[r.verdict] ?? 0) + 1;
  console.log(`  verdicts: ${Object.entries(v).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${Math.round((100 * c) / n)}%`).join(' · ')}`);
}
