// Season-level balance: npx vite-node scripts/rbgames.ts -- [games]
import { RbGame } from '../src/rb/game';
const n = Number(process.argv.slice(2).filter((a) => a !== '--')[0] ?? 80);
const t0 = Date.now();
const team = (strength: number) => ({ name: 'A', short: 'A', primary: '#111111', secondary: '#eeeeee', strength });
const go = (level: 'hs' | 'college' | 'nfl', r: number, role: 'starter' | 'backup' = 'starter') => {
  let w = 0, us = 0, them = 0, car = 0, yds = 0, td = 0, fum = 0, asks = 0, h = 0, max = 0, ot = 0, lines = 0;
  for (let i = 0; i < n; i++) {
    const g = new RbGame({ level, us: team(50), them: team(50), home: true, playoff: false, skills: { speed: r, agility: r, power: r, vision: r, security: r }, role, trust: 60, rivalOvr: 50, name: 'A B', out: false, difficulty: 'normal', mode: 'none', seed: i * 991 + 7 });
    const m = g.finish();
    w += m.us > m.them ? 1 : 0; us += m.us; them += m.them; car += m.me.car; yds += m.me.yds; td += m.me.td; fum += m.me.fum; h += m.me.hundred; max = Math.max(max, m.me.yds); ot += m.ot ? 1 : 0;
    const k = new RbGame({ ...g.g, mode: 'key' });
    for (let j = 0; j < 900 && !k.over; j++) { const s = k.step(); lines++; if (s.kind === 'carry') { asks++; k.answer({ yards: Math.min(4, s.spot.yardsToGoal), end: s.spot.yardsToGoal <= 4 ? 'td' : 'tackle', fumble: false, broken: 0, fooled: 0, seconds: 3 }); } }
  }
  const f = (v: number) => (v / n).toFixed(1);
  console.log(`${level} ${r} ${role}`.padEnd(20), `${f(us)}-${f(them)} win ${Math.round((w / n) * 100)}% | ${f(car)} car ${f(yds)} yds ${(yds / car).toFixed(2)} ypc ${(td / n).toFixed(2)} td fum ${(fum / n).toFixed(2)} | 100+ ${Math.round((h / n) * 100)}% max ${max} | asks ${f(asks)} lines ${f(lines)} ot ${Math.round((ot / n) * 100)}%`);
};
go('hs', 45); go('hs', 60); go('hs', 45, 'backup'); go('college', 62); go('college', 76); go('nfl', 74); go('nfl', 85); go('nfl', 95); go('nfl', 99);
console.log(Date.now() - t0, 'ms');
