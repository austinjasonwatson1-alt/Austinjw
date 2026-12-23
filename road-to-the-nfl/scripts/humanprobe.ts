// How the game plays for people, not for ratings. Three kinds of player on each difficulty.
//   npx vite-node scripts/humanprobe.ts -- kicks                       make rates by distance and rating
//   npx vite-node scripts/humanprobe.ts -- careers <seed> <n> [player] whole careers, one JSON line each
import { afterDraftResult, afterReview, applyOffseasonCamp, applyShowcase, campKicks, chooseOffer, currentGame, declareForDraft, finishOffseason, gameSetup, hallOfFameScore, newCareer, recordGame, resolveCamp, resolveTryout, rivalCampResults, simUnsignedWeek, spendPoint, tryoutKicks } from '../src/career/career';
import { CONFIG } from '../src/config';
import { GameSim } from '../src/career/gamesim';
import { evenSkills } from '../src/career/progression';
import { effectiveSkills, type Difficulty } from '../src/career/story';
import type { Career } from '../src/career/types';
import type { Hash, KickSetup } from '../src/kick/physics';
import { Rng } from '../src/sim/rng';
import { humanKick, PLAYERS } from './human';

// The league reads the difficulty setting from browser storage: stand in for it here.
let current: Difficulty = 'normal';
(globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (k: string) => (k === 'rtn.settings' ? JSON.stringify({ difficulty: current }) : null), setItem() {}, removeItem() {} };

const args = process.argv.slice(2).filter((a) => a !== '--');
const DIFFS: Difficulty[] = ['easy', 'normal', 'hard'];
const HASH: Hash[] = ['L', 'M', 'R'];
const pad = (s: string | number, n: number) => String(s).padStart(n);

if (args[0] !== 'careers') {
  const N = Number(args[1] ?? 500);
  const levels = [
    { l: 'hs' as const, ovr: 45 },
    { l: 'college' as const, ovr: 65 },
    { l: 'nfl' as const, ovr: 80 },
    { l: 'nfl' as const, ovr: 95 },
  ];
  for (const { l, ovr } of levels) {
    console.log(`\n${l} kicker, overall ${ovr}. Makes per 100 at 25 / 35 / 45 / 55 yards, wind up to 12, then 40 yards under full pressure`);
    for (const p of PLAYERS) {
      let line = pad(p.name, 9);
      for (const d of DIFFS) {
        const rng = new Rng(77 + ovr);
        const run = (yd: number, pr: number) => {
          let m = 0;
          for (let i = 0; i < N; i++) {
            const s: KickSetup = { level: l, distanceYd: yd, hash: rng.pick(HASH), windMph: rng.next() * 12, windToDeg: rng.next() * 360, weather: 'clear' };
            if (humanKick(p, s, evenSkills(ovr), d, rng, pr)) m++;
          }
          return pad(Math.round((m / N) * 100), 4);
        };
        line += `  | ${d} ${[25, 35, 45, 55].map((y) => run(y, 0.1)).join('')} ·${run(40, 0.9)}`;
      }
      console.log(line);
    }
  }
} else {
  const first = Number(args[1] ?? 1);
  const n = Number(args[2] ?? 4);
  for (const p of PLAYERS.filter((x) => !args[3] || x.name === args[3]))
    for (const d of DIFFS) for (let s = first; s < first + n; s++) console.log(JSON.stringify(career(p, d, s)));
}

function career(p: (typeof PLAYERS)[number], d: Difficulty, seed: number) {
  current = d;
  let c: Career = newCareer(1, { name: 'Probe', hometown: 'X', school: 'X High', foot: 'R', number: '3' }, seed * 7919);
  const rng = new Rng(seed * 131 + p.name.length * 7 + DIFFS.indexOf(d) * 1009);
  const KEYS = ['power', 'accuracy', 'composure', 'windControl', 'consistency'] as const;
  const kick = (yd: number, hash: Hash, windMph: number, windToDeg: number, weather: KickSetup['weather'] = 'clear', pressure = 0, iced = false) =>
    humanKick(p, { level: c.level, distanceYd: yd, hash, windMph, windToDeg, weather }, effectiveSkills(c, weather), d, rng, pressure, iced);
  const series = (ds: readonly number[], wind = 5) => ds.map((yd, i) => kick(yd, HASH[i % 3], wind, i * 90));
  let guard = 0;
  while (c.stage !== 'retired' && guard++ < 6000) {
    const q = c.pending;
    if (q) {
      if (q.kind === 'camp') c = resolveCamp(c, series(campKicks()), rivalCampResults(c, q.rival));
      else if (q.kind === 'showcase') c = applyShowcase(c, series(q.purpose === 'draft' ? CONFIG.career.draft.showcaseDistances : CONFIG.career.recruiting.showcaseDistances));
      else if (q.kind === 'offers') {
        const tier = (o: (typeof q.offers)[number]) => ({ major: 3, mid: 2, small: 1 })[o.team.tier ?? 'small'] ?? 0;
        c = chooseOffer(c, c.stage === 'hs' ? [...q.offers].sort((a, b) => tier(b) - tier(a))[0] : q.offers[0]);
      } else if (q.kind === 'declare') c = declareForDraft(c, q.forced || c.seasonNo >= 3);
      else if (q.kind === 'draftResult') c = afterDraftResult(c);
      else if (q.kind === 'tryout') c = resolveTryout(c, series(tryoutKicks()));
      else if (q.kind === 'review') c = afterReview(c);
      else if (q.kind === 'offseason') {
        c = applyOffseasonCamp(c, series([35, 42, 47, 50, 53], 8));
        for (let i = 0; i < 400 && c.points >= 1; i++) {
          const b = c.points;
          c = spendPoint(c, KEYS[i % 5]);
          if (c.points === b && i > 10) break;
        }
        c = finishOffseason(c);
      } else break;
      continue;
    }
    const g = currentGame(c);
    if (!g) {
      c = simUnsignedWeek(c);
      continue;
    }
    const sim = new GameSim({ ...gameSetup(c, g), autoXp: true });
    let st = sim.next();
    let gd = 0;
    while (!st.done && gd++ < 5000) {
      if (st.kickoff) st = sim.answerKickoff(st.kickoff.type === 'onside' ? { recovered: rng.next() < CONFIG.kickoff.onside.auto } : { startYd: CONFIG.kickoff.touchbackYd[c.level], quality: 'touchback' });
      else if (st.ask) st = sim.answerAsk(true);
      else if (st.kick) st = sim.answer(kick(st.kick.distance, st.kick.hash, g.windMph, g.windToDeg, g.weather, st.kick.pressure, st.kick.iced));
      else st = sim.next();
    }
    c = recordGame(c, sim).career;
  }
  const by = (s: string) => {
    const h = c.history.filter((x) => x.stage === s);
    return [h.reduce((a, x) => a + x.fgm, 0), h.reduce((a, x) => a + x.fga, 0)];
  };
  const nfl = c.history.filter((h) => h.stage === 'nfl' && h.games > 0);
  return { player: p.name, d, seed, hs: by('hs'), col: by('college'), nfl: by('nfl'), seasons: nfl.length, age: c.age, long: c.longest, sb: c.titles.filter((t) => /Super/.test(t)).length, allPro: c.honors.filter((h) => /All-Pro/.test(h)).length, proBowl: c.honors.filter((h) => /Pro Bowl/.test(h)).length, hof: Math.round(hallOfFameScore(c) * 100) / 100, verdict: c.summary?.verdict ?? 'unfinished' };
}
