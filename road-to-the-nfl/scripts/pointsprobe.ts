// Where skill points come from, season by season. Run: npx vite-node scripts/pointsprobe.ts
import { afterDraftResult, afterReview, applyOffseasonCamp, applyShowcase, chooseOffer, currentGame, declareForDraft, finishOffseason, gameSetup, newCareer, recordGame, resolveCamp, resolveTryout, rivalCampResults, simUnsignedWeek, spendPoint } from '../src/career/career';
import { GameSim } from '../src/career/gamesim';
import { overall } from '../src/career/progression';
const profile = { name: 'Austin Watson', hometown: 'Lakeview', school: 'Lakeview High', foot: 'R' as const, number: '3' };
const seed = Number(process.argv[2] ?? 3);
let c = newCareer(1, profile, seed * 97);
let r = seed * 13;
const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const kicks = (n: number, p: number) => Array.from({ length: n }, () => rnd() < p);
let games = 0, other = 0, camp = 0, review = 0;
const rows: string[] = [];
for (let guard = 0; c.stage !== 'retired' && guard < 3000 && c.age < 33; guard++) {
  const p = c.pending;
  const before = c.points;
  if (p) {
    if (p.kind === 'camp') c = resolveCamp(c, kicks(5, 0.7), rivalCampResults(c, p.rival));
    else if (p.kind === 'showcase') c = applyShowcase(c, kicks(p.purpose === 'draft' ? 6 : 5, 0.7));
    else if (p.kind === 'offers') c = chooseOffer(c, p.offers[Math.min(1, p.offers.length - 1)]);
    else if (p.kind === 'declare') c = declareForDraft(c, p.forced);
    else if (p.kind === 'draftResult') c = afterDraftResult(c);
    else if (p.kind === 'tryout') c = resolveTryout(c, kicks(4, 0.75));
    else if (p.kind === 'review') { c = afterReview(c); review += c.points - before; }
    else if (p.kind === 'offseason') {
      c = applyOffseasonCamp(c, kicks(5, 0.7));
      camp += c.points - before;
      rows.push(`${c.age} ${c.stage.padEnd(7)} ovr ${overall(c.skills)} trust ${c.trust}  games ${games.toFixed(0).padStart(3)}  endSeason ${review.toFixed(0).padStart(3)}  camp ${camp.toFixed(0).padStart(3)}  other ${other.toFixed(0)}`);
      games = other = camp = review = 0;
      for (let i = 0; i < 300; i++) c = spendPoint(c, (['power', 'accuracy', 'composure', 'windControl', 'consistency'] as const)[i % 5]);
      c = finishOffseason(c);
    } else break;
    if (p.kind !== 'review' && p.kind !== 'offseason') other += c.points - before;
    continue;
  }
  const g = currentGame(c);
  if (g) { const s = new GameSim(gameSetup(c, g)); s.simToEnd(); c = recordGame(c, s).career; games += c.points - before; }
  else c = simUnsignedWeek(c);
}
console.log(rows.join('\n'));
