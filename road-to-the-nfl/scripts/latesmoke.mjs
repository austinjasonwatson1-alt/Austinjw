// Browser check of the late career: contest, spring decision, injury call, the heir, farewell, and 3D detail.
// Run: node scripts/latesmoke.mjs [--shots <folder>]   (needs Playwright, like smoke.mjs)
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const PORT = 5209;
const require = createRequire(import.meta.url);
const { chromium } = await import('playwright').catch(() => require('playwright'));
const at = process.argv.indexOf('--shots');
const dir = at > 0 ? process.argv[at + 1] : null;
if (dir) mkdirSync(dir, { recursive: true });
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-server.pid); } catch {} };
process.on('exit', stop);
const URL = `http://localhost:${PORT}`;
for (let i = 0; i < 100 && !(await fetch(URL).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 200));
let bad = 0;
const check = (ok, msg) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${msg}`); };

const seed = (page) => page.evaluate(async () => {
  localStorage.setItem('rtn.settings', JSON.stringify({ difficulty: 'normal', tutorialDone: true, graphics: '3d', detail: 'saver', voice: false }));
  const C = await import('/src/career/career.ts');
  const S = await import('/src/career/save.ts');
  const D = await import('/src/career/data.ts');
  const T = D.NFL_TEAMS[3];
  const base = C.newCareer(1, { name: 'Austin Watson', hometown: 'Lakeview', school: 'Lakeview High', foot: 'R', number: '3' }, 4141);
  const line = { year: 2046, age: 36, stage: 'nfl', label: 'Year 15', team: T.name, teamShort: T.short, role: 'starter', games: 17, w: 10, l: 7, fgm: 28, fga: 30, xpm: 30, xpa: 30, long: 55, points: 114, honors: ['Pro Bowl'], postseason: 'No postseason' };
  S.saveCareer({ ...base, stage: 'nfl', level: 'nfl', age: 37, year: 2046, seasonNo: 15, role: 'starter', rival: null, team: { ...T, strength: 55 }, skills: { power: 82, accuracy: 90, composure: 95, windControl: 90, consistency: 90 }, trust: 70, contract: { years: 2, salary: 4 }, inSeason: false, season: null, schedule: [], history: [line], heir: { name: 'Marcus Reed', overall: 72, drafted: 2046, bond: null }, heirSince: 2046, pending: { kind: 'offseason', campDone: true } });
});
const patch = (page, fn) => page.evaluate(async (src) => {
  const S = await import('/src/career/save.ts');
  const c = S.loadCareer(1);
  S.saveCareer({ ...c, ...new Function('c', `return (${src})(c)`)(c) });
}, fn.toString());

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
async function walk(tag, opts) {
  const page = await (await browser.newContext(opts)).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  const shot = async (n) => { if (dir) { await page.waitForTimeout(700); await page.screenshot({ path: `${dir}/${tag}-${n}.png` }); } };
  const open = async () => { await page.goto(URL); await page.locator('.slots button.primary').first().click(); await page.waitForSelector('.next-title'); };
  const title = () => page.locator('.next-title').first().innerText();
  const has = async (t) => (await page.locator('body').innerText()).includes(t);
  const wide = async (n) => check((await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)) <= 1, `${tag}: ${n} fits the screen`);
  const btn = (name) => page.getByRole('button', { name, exact: true });
  try {
    await page.goto(URL); await seed(page); await open();
    check(/Kicking contest/i.test(await title()), `${tag}: contest offered to a Pro Bowler`);
    await shot('contest'); await wide('contest');
    await btn('Kick in the contest').click(); await btn('Sim it').click();
    check(/yards to \d+/i.test(await page.locator('.series-verdict').innerText()), `${tag}: contest scored in yards`);
    await shot('contest-done'); await btn('Continue').click();
    await page.waitForSelector('.next-title');
    check(/coming back/i.test(await title()), `${tag}: spring decision`);
    await shot('spring'); await wide('spring');
    await btn('Teach the rookie').click();
    check(await has("You're teaching the job."), `${tag}: heir taught`);
    await btn('One farewell season').click();
    await page.getByRole('button', { name: /^Next season/ }).click();
    check(await has('Farewell tour.'), `${tag}: farewell season starts`);
    await patch(page, () => ({ hurt: { what: 'a strained quad', level: 1, weeks: 4, play: true, out: false } }));
    await open();
    check(await has('PLAYING WITH A STRAINED QUAD') || await has('Playing with a strained quad'), `${tag}: injury call shown`);
    await shot('hurt'); await wide('injury');
    await btn('Rest this week').click();
    check(await has('Marcus Reed kicks today.'), `${tag}: resting hands the job over`);
    await page.getByRole('button', { name: /^Play / }).click();
    check(await has("You're resting a strained quad."), `${tag}: pregame knows you're resting`);
    await shot('resting');
    await patch(page, (c) => ({ inSeason: false, hurt: null, pending: { kind: 'offseason', campDone: true }, springYear: undefined, farewell: { year: c.year } }));
    await open();
    check(/last one/i.test(await title()), `${tag}: farewell over`);
    await shot('farewell-over');
    await btn("I'm not done").click();
    check(/Get better/i.test(await title()), `${tag}: can go back on it`);
    // 3D detail
    for (const [detail, tier] of [['saver', '2'], ['high', '0']]) {
      await page.evaluate((d) => localStorage.setItem('rtn.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('rtn.settings')), detail: d })), detail);
      await page.goto(URL);
      if (detail === 'saver') { check(await page.getByRole('button', { name: 'Battery saver' }).count() === 1, `${tag}: detail setting on the menu`); await wide('menu'); }
      await page.getByRole('button', { name: 'Free Practice' }).click();
      await page.locator('button.primary').first().click();
      await page.waitForSelector(`canvas.scene-gl[data-tier="${tier}"]`, { state: 'attached', timeout: 30000 });
      await page.waitForTimeout(1500);
      check(true, `${tag}: ${detail} draws at tier ${tier}`);
      await shot(`3d-${detail}`);
    }
  } catch (e) { check(false, `${tag}: ${e.message.split('\n').slice(0, 3).join(' ')}`); await shot('stuck'); }
  check(!errors.length, `${tag}: no page errors ${[...new Set(errors)].join(' | ')}`);
}
await Promise.all([walk('desktop', { viewport: { width: 1200, height: 820 } }), walk('phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })]);
await browser.close();
stop();
console.log(bad ? `${bad} problem(s)` : 'all good');
process.exit(bad ? 1 : 0);
