// Whole careers, simmed: npx vite-node scripts/rbcareers.ts -- [n] [seed offset]
import { acceptDraft, careerAt, choosePrep, closeReview, decide, hofScore, levelCost, newCareer, ovr, simWeek, SKILL_INFO, skillCap, spend } from '../src/rb/career';
import type { RbCareer } from '../src/rb/types';
const [n = 6, off = 0] = process.argv.slice(2).filter((a) => a !== '--').map(Number);
const t0 = Date.now();
for (let i = 0; i < n; i++) {
  let c: RbCareer = newCareer(1, { name: 'Austin Watson', number: '22', hometown: '', school: 'Lakeview High' }, (i + off) * 104729 + 5);
  const marks: string[] = [];
  for (let k = 0; k < 900 && c.stage !== 'retired'; k++) {
    for (;;) {
      const w = SKILL_INFO.filter((s) => c.skills[s.key] < skillCap(c, s.key)).sort((a, b) => c.skills[a.key] - c.skills[b.key])[0];
      if (!w || c.points < levelCost(c.skills[w.key])) break;
      c = spend(c, w.key);
    }
    const p = c.pending;
    if (p?.kind === 'review') { const s = p.season; marks.push(`${s.level}${c.yearIn} ${ovr(c.skills)}ovr ${c.role[0]} ${s.w}-${s.l} ${s.car}/${s.yds}/${s.td} ${s.honors.map((h) => h.split(' ').map((x) => x[0]).join('')).join(',')}${/champ/.test(s.finish) ? ' TITLE' : ''}`); c = closeReview(c); }
    else if (p?.kind === 'offers') c = p.declare ? decide(c, 'declare') : p.stay && c.age < 33 ? decide(c, 'stay') : p.offers.length && c.age < 34 ? decide(c, 0) : decide(c, 'retire');
    else if (p?.kind === 'draft') { marks.push(p.text); c = acceptDraft(c); }
    else { c = choosePrep(c, c.wear > 45 ? 'rest' : 'reps'); c = simWeek(c).career; }
  }
  const N = careerAt(c, 'nfl');
  console.log(`#${i + off} age ${c.age} NFL ${N.yds} yds ${N.td} td ${(N.yds / N.car).toFixed(1)} | hof ${Math.round(hofScore(c))} ${c.hof} | titles ${c.titles.length} | $${c.earned.toFixed(0)}M | rec ${c.books.flatMap((b) => b.rows.filter((r) => r.mine).map((r) => b.level + r.id)).join(' ')}\n   ${marks.join('\n   ')}`);
}
console.log(Date.now() - t0, 'ms');
