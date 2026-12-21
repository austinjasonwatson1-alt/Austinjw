// Daily-kick score spread: a year of daily rounds for kickers of different ratings, using the
// same make chances the game sim uses. Run: npx vite-node scripts/dailyprobe.ts
import { autoMakeProb, evenSkills } from '../src/career/progression';
import { dailyScore, dailySpots, type DailyKick } from '../src/challenges/challenges';
import { Rng } from '../src/sim/rng';

const days = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));
for (const ovr of [55, 70, 85, 95]) {
  const k = evenSkills(ovr);
  const rng = new Rng(ovr);
  const scores: number[] = [];
  const makes: number[] = [];
  for (const d of days) {
    const kicks: DailyKick[] = dailySpots(d).map((s) => {
      const p = autoMakeProb(k, s.setup.distanceYd, s.setup.weather, s.setup.windMph, s.pressure);
      const made = rng.next() < p;
      return { d: s.setup.distanceYd, made, pure: made && rng.next() < 0.2 + ovr / 250 };
    });
    scores.push(dailyScore(kicks));
    makes.push(kicks.filter((x) => x.made).length);
  }
  scores.sort((a, b) => a - b);
  const q = (f: number) => scores[Math.floor(f * (scores.length - 1))];
  console.log(`OVR ${ovr}: makes avg ${(makes.reduce((a, b) => a + b, 0) / makes.length).toFixed(1)}/10 · score p10 ${q(0.1)} · p50 ${q(0.5)} · p90 ${q(0.9)} · best ${q(1)} · perfect days ${makes.filter((m) => m === 10).length}`);
}
