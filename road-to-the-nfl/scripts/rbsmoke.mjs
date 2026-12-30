// Browser check of the running back game, desktop and phone side by side: node scripts/rbsmoke.mjs [--shots]
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.argv.includes('--shots');
const PORT = 5208;
const URL = `http://localhost:${PORT}/running-back.html`;
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
if (shots) mkdirSync('smoke-shots', { recursive: true });
const srv = spawn('node', ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort', '--open', 'false'], { stdio: 'ignore' });
let bad = 0;
const say = (ok, t) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${t}`); if (!ok) bad++; };

async function run(name, ctx) {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext(ctx)).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const ok = (v, t) => say(v, `${name}: ${t}`);
  const shot = (k) => (shots ? p.screenshot({ path: `smoke-shots/rb-${name}-${k}.png` }) : null);
  const a11y = async (where) => {
    await p.evaluate(axe);
    await p.waitForTimeout(700);
    const v = await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }).then((r) => r.violations.map((x) => `${x.id}: ${x.nodes[0].target}`)));
    ok(!v.length, `${where} accessible${v.length ? ` (${v.join('; ')})` : ''}`);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    ok(!wide, `${where} fits the screen`);
  };
  const tab = (l) => p.locator(name === 'phone' ? '.tabbar button' : '.tabs button', { hasText: l }).click();
  try {
    await p.addInitScript(() => { if (!localStorage.getItem('rtn.settings')) localStorage.setItem('rtn.settings', JSON.stringify({ graphics: 'classic' })); window.__rbAuto = 0.7; });
    await p.goto(URL);
    await p.waitForSelector('.slots');
    await a11y('menu');
    await shot('menu');
    await p.getByRole('button', { name: 'New career' }).first().click();
    await p.fill('#rschool', 'Lakeview High');
    await a11y('create');
    await p.getByRole('button', { name: 'Start career' }).click();
    await p.waitForSelector('.home-grid');
    await p.getByRole('button', { name: /Extra reps/ }).click();
    await a11y('home');
    await shot('home');
    for (const t of ['Schedule', 'Skills', 'Stats', 'Trophies']) { await tab(t); await p.waitForTimeout(150); await a11y(t); await shot(t.toLowerCase()); if (t === 'Skills') { await p.getByRole('button', { name: /Raise Speed/ }).click(); await p.getByRole('button', { name: /^Undo/ }).click(); } }
    await tab('Home');
    await p.getByRole('button', { name: 'Play the game' }).click();
    await a11y('pregame');
    await p.getByRole('button', { name: 'Kickoff' }).click();
    let carries = 0;
    for (const end = Date.now() + 90000; Date.now() < end && carries < 2; ) {
      const ff = p.getByRole('button', { name: /next carry/ });
      if (await ff.count()) await ff.click({ timeout: 500 }).catch(() => {});
      if (await p.locator('.run-plays').count()) {
        if (!carries) { await a11y('play call'); await shot('call'); }
        await p.locator('.run-plays button').first().click();
        if (!carries) await shot('set');
        await p.keyboard.press(name === 'phone' ? 'Enter' : 'Space');
        if (await p.locator('.run-set').count()) await p.getByRole('button', { name: 'Snap it' }).click({ timeout: 800 }).catch(() => {});
        await p.waitForSelector('.run-over', { timeout: 40000 });
        await p.waitForTimeout(700);
        if (!carries) { await a11y('result'); await shot('result'); }
        carries++;
        await p.locator('.run-over button').click();
        await p.waitForSelector('.ticker, .run-plays, .post-grid');
      }
      await p.waitForTimeout(120);
    }
    ok(carries === 2, 'two carries played in a game');
    await shot('ticker');
    for (let i = 0; i < 20 && !(await p.locator('.post-grid').count()); i++) {
      const s = p.getByRole('button', { name: 'Sim to the end' });
      if (await s.count()) await s.click({ timeout: 400 }).catch(() => {});
      else if (await p.locator('.run-plays').count()) { await p.locator('.run-plays button').first().click(); await p.getByRole('button', { name: 'Snap it' }).click(); await p.waitForSelector('.run-over', { timeout: 40000 }); await p.waitForTimeout(600); await p.locator('.run-over button').click(); }
      await p.waitForTimeout(200);
    }
    await p.waitForSelector('.post-grid');
    await p.waitForTimeout(900);
    await a11y('postgame');
    await shot('post');
    await p.getByRole('button', { name: 'Continue' }).click();
    // Sim on to the first offers, then all the way to the pros.
    const seen = new Set();
    for (let i = 0; i < 400 && seen.size < 4; i++) {
      const has = async (n) => (await p.getByRole('button', { name: n }).count()) > 0;
      const click = (n) => p.getByRole('button', { name: n }).first().click();
      const see = async (k) => { if (!seen.has(k)) { seen.add(k); await p.waitForTimeout(500); await a11y(k); await shot(k); } };
      if (await p.locator('.title-cele').count()) await p.locator('.title-cele button').click();
      else if (await has('Sim this week')) await click('Sim this week');
      else if (await has(/offseason/)) { await see('review'); await click(/offseason/); }
      else if (await has('Put on the hat')) { await see('draft'); await click('Put on the hat'); }
      else if (await has('Declare for the draft')) { await see('portal'); await click('Declare for the draft'); }
      else if (await has(/^Stay at/)) await click(/^Stay at/);
      else if (await has('Commit')) { await see('signing'); await click('Commit'); }
      else if (await has('Continue')) await click('Continue');
      if (seen.has('draft')) break;
    }
    ok(seen.has('draft'), 'simmed from high school to the draft');
    await p.waitForSelector('.home-grid');
    ok(/NFL/.test(await p.locator('.c-sub').innerText()), 'rookie year in the NFL');
    await p.reload();
    await p.waitForSelector('.slot.used');
    ok(/NFL/.test(await p.locator('.slot.used .slot-meta').innerText()), 'career survives a reload');
    ok(!(await p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('rtn.career')))), 'kicker saves untouched');
    // A person at the controls: no auto-runner.
    await p.evaluate(() => { delete window.__rbAuto; });
    await p.getByRole('button', { name: /Free run/ }).click();
    await p.locator('.run-plays button').first().click();
    await p.getByRole('button', { name: 'Snap it' }).click();
    if (name === 'phone') { await p.waitForTimeout(500); await p.locator('.run-pads .big').tap({ timeout: 1500 }).catch(() => {}); }
    else { await p.keyboard.down('ArrowUp'); await p.keyboard.down('ArrowRight'); await p.waitForTimeout(700); await p.keyboard.press('Space'); }
    await p.waitForSelector('.run-over', { timeout: 40000 });
    ok(true, 'a hand-played carry finishes');
    ok(!errs.length, `no page errors${errs.length ? ` (${errs[0]})` : ''}`);
  } catch (e) {
    await shot('fail');
    ok(false, `stopped: ${e.message.slice(0, 300)}`);
  }
  await b.close();
}

for (let i = 0; i < 60; i++) { try { await fetch(URL); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
await Promise.all([run('desktop', { viewport: { width: 1100, height: 700 } }), run('phone', { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true })]);
srv.kill();
console.log(bad ? `${bad} failed` : 'all good');
process.exit(bad ? 1 : 0);
