// How NFL careers end. Run: npx vite-node scripts/lateprobe.ts -- [careers] [first seed]
// Strategy by seed: half rest when hurt, half mentor the heir. "never quit" plays until forced out.
import { afterDraftResult, afterReview, applyOffseasonCamp, applyShowcase, chooseOffer, currentGame, declareForDraft, finishOffseason, gameSetup, newCareer, recordGame, resolveCamp, resolveTryout, rivalCampResults, simUnsignedWeek, spendPoint } from '../src/career/career';
import { GameSim } from '../src/career/gamesim';
import { chooseBond, contestOpen, contestRival, contestRivalResults, resolveContest, setPlay } from '../src/career/late';
import { autoMakeProb, overall } from '../src/career/progression';
const [n, from] = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const profile = { name: 'Test Kicker', hometown: 'Lakeview', school: 'Lakeview High', foot: 'R' as const, number: '3' };
for (let seed = from ?? 1; seed < (from ?? 1) + (n ?? 4); seed++) {
  let c = newCareer(1, profile, seed * 97);
  let r = seed * 13;
  const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const kicks = (ds: number[]) => ds.map((d) => rnd() < autoMakeProb(c.skills, d, 'clear', 3, 0.2));
  const seen = { hurt: 0, sat: 0, out: 0, heirs: [] as string[], camps: [] as string[], contests: 0 };
  let guard = 0;
  while (c.stage !== 'retired' && guard++ < 5000) {
    const p = c.pending;
    if (c.heir && !c.heir.bond) { seen.heirs.push(`${c.age}`); c = chooseBond(c, seed % 2 ? 'mentor' : 'compete'); }
    if (p) {
      if (p.kind === 'camp') { const heir = c.heir?.name === p.rival.name; const age = c.age; c = resolveCamp(c, kicks([33, 38, 43, 48, 52]), rivalCampResults(c, p.rival)); if (heir) seen.camps.push(`${age}${c.role[0]}`); }
      else if (p.kind === 'showcase') c = applyShowcase(c, kicks([35, 40, 45, 50, 52, 55].slice(0, p.purpose === 'draft' ? 6 : 5)));
      else if (p.kind === 'offers') c = chooseOffer(c, p.offers[Math.min(1, p.offers.length - 1)]);
      else if (p.kind === 'declare') c = declareForDraft(c, p.forced);
      else if (p.kind === 'draftResult') c = afterDraftResult(c);
      else if (p.kind === 'tryout') c = resolveTryout(c, kicks([38, 45, 48, 52]));
      else if (p.kind === 'review') c = afterReview(c);
      else if (p.kind === 'offseason') {
        if (contestOpen(c)) { seen.contests += 1; c = resolveContest(c, kicks([40, 45, 50, 55, 60, 65]), contestRivalResults(c, contestRival(c))); }
        c = applyOffseasonCamp(c, kicks([35, 42, 47, 50, 53]));
        for (let i = 0; i < 300; i++) c = spendPoint(c, (['power', 'accuracy', 'composure', 'windControl', 'consistency'] as const)[i % 5]);
        c = finishOffseason(c);
      } else throw new Error(`unknown pending ${p.kind}`);
      continue;
    }
    const was = !!c.hurt;
    if (c.hurt && seed % 4 < 2) c = setPlay(c, false);
    if (c.hurt && !c.hurt.play) seen.sat++;
    const g = currentGame(c);
    if (g) { const s = new GameSim(gameSetup(c, g)); s.simToEnd(); c = recordGame(c, s).career; }
    else c = simUnsignedWeek(c);
    if (!was && c.hurt) seen.hurt++;
    if (c.hurt?.out) seen.out++;
  }
  console.log(`#${seed} age ${c.age} ovr ${overall(c.skills)} | hurt ${seen.hurt}, sat ${seen.sat}, shut down ${seen.out} | heirs at ${seen.heirs.join(',') || '-'} camps ${seen.camps.join(',') || '-'} | contests ${seen.contests} won ${c.honors.filter((h) => /Skills contest/.test(h)).length} | ${c.summary?.verdict} | ${c.news[0]}`);
}
