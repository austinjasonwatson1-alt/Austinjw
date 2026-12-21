// Balance probe: plays many careers at a given play quality and prints one JSON line per career.
// Run: npx vite-node scripts/balanceprobe.ts -- <firstSeed> <count> <quality 0..1>
// Summarize with: node scripts/balancesummary.mjs < lines.jsonl
import { afterDraftResult, afterReview, applyOffseasonCamp, applyShowcase, chooseOffer, currentGame, declareForDraft, finishOffseason, gameSetup, hallOfFameScore, newCareer, recordGame, resolveCamp, resolveTryout, rivalCampResults, simUnsignedWeek, spendPoint } from '../src/career/career';
import { GameSim } from '../src/career/gamesim';
import { overall } from '../src/career/progression';

const args = process.argv.slice(2).filter((a) => a !== '--');
const first = Number(args[0] ?? 1);
const count = Number(args[1] ?? 10);
const q = Number(args[2] ?? 0.7); // how often the player makes drill, camp and tryout kicks
const profile = { name: 'Austin Watson', hometown: 'Lakeview', school: 'Lakeview High', foot: 'R' as const, number: '3' };
const KEYS = ['power', 'accuracy', 'composure', 'windControl', 'consistency'] as const;

for (let seed = first; seed < first + count; seed++) {
  let c = newCareer(1, profile, seed * 7919);
  let r = seed * 31 + 7;
  const rnd = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const kicks = (n: number, p = q) => Array.from({ length: n }, () => rnd() < p);
  const ovrByAge: Record<number, number> = {};
  let guard = 0;
  while (c.stage !== 'retired' && guard++ < 6000) {
    const p = c.pending;
    if (p) {
      if (p.kind === 'camp') c = resolveCamp(c, kicks(5), rivalCampResults(c, p.rival));
      else if (p.kind === 'showcase') c = applyShowcase(c, kicks(p.purpose === 'draft' ? 6 : 5));
      else if (p.kind === 'offers') {
        // College: the biggest program that offers. Otherwise the first offer.
        const tier = (o: (typeof p.offers)[number]) => ({ major: 3, mid: 2, small: 1 })[o.team.tier ?? 'small'] ?? 0;
        c = chooseOffer(c, c.stage === 'hs' ? [...p.offers].sort((a, b) => tier(b) - tier(a))[0] : p.offers[0]);
      }
      else if (p.kind === 'declare') c = declareForDraft(c, p.forced || c.seasonNo >= 3);
      else if (p.kind === 'draftResult') c = afterDraftResult(c);
      else if (p.kind === 'tryout') c = resolveTryout(c, kicks(4, Math.min(0.95, q + 0.05)));
      else if (p.kind === 'review') {
        ovrByAge[c.age] = overall(c.skills);
        if (process.env.TRACE) console.error(c.age, overall(c.skills), JSON.stringify(c.skills), c.role, c.team?.name, c.contract?.years, c.history.at(-1)?.fgm + '/' + c.history.at(-1)?.fga);
        c = afterReview(c);
      } else if (p.kind === 'offseason') {
        c = applyOffseasonCamp(c, kicks(5));
        for (let i = 0; i < 400 && c.points >= 1; i++) {
          const before = c.points;
          c = spendPoint(c, KEYS[i % 5]);
          if (c.points === before && i > 10) break;
        }
        c = finishOffseason(c);
      } else break;
      continue;
    }
    const g = currentGame(c);
    if (g) {
      const s = new GameSim(gameSetup(c, g));
      s.simToEnd();
      c = recordGame(c, s).career;
    } else c = simUnsignedWeek(c);
  }
  const nfl = c.history.filter((h) => h.stage === 'nfl');
  const col = c.history.filter((h) => h.stage === 'college');
  const ages = Object.keys(ovrByAge).map(Number).sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      seed,
      q,
      retireAge: c.age,
      maxOvr: Math.max(0, ...Object.values(ovrByAge)),
      age90: ages.find((a) => ovrByAge[a] >= 90) ?? null,
      age99: ages.find((a) => ovrByAge[a] >= 99) ?? null,
      yearsAt99: ages.filter((a) => ovrByAge[a] >= 99).length,
      colStarter: col.filter((h) => h.role === 'starter').length,
      drafted: /Round/.test(c.draftNote ?? ''),
      nflSeasons: nfl.filter((h) => h.games > 0).length,
      nflStarter: nfl.filter((h) => h.role === 'starter' && h.games > 0).length,
      nflFg: [nfl.reduce((a, h) => a + h.fgm, 0), nfl.reduce((a, h) => a + h.fga, 0)],
      longest: c.longest,
      titles: { hs: c.titles.filter((t) => /State/.test(t)).length, col: c.titles.filter((t) => /National/.test(t)).length, nfl: c.titles.filter((t) => /Super Bowl/.test(t)).length },
      honors: c.honors.length,
      allPro: c.honors.filter((h) => /All-Pro/.test(h)).length,
      proBowl: c.honors.filter((h) => /Pro Bowl/.test(h)).length,
      allAmerican: c.honors.filter((h) => /All-American/.test(h)).length,
      records: (c.recordsBroken ?? []).length,
      hof: Math.round(hallOfFameScore(c) * 100) / 100,
      seasons: c.history.map((h) => `${h.stage[0]}${h.age ?? ''}:${h.w}-${h.l}${h.postseason ? ' ' + h.postseason : ''}`).join(' | '),
      verdict: c.summary?.verdict ?? 'unfinished',
    }),
  );
}
