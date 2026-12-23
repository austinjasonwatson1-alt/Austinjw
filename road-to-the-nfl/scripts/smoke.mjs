// Browser smoke test: starts the dev server, then drives the real game in headless Chromium.
//
//   npm run smoke            (desktop and phone, classic graphics for speed, plus one 3D kick)
//   npm run smoke -- --shots (also saves screenshots to smoke-shots/)
//
// Needs Playwright with Chromium. If `import('playwright')` fails, install it once:
//   npm i -D playwright && npx playwright install chromium
//
// It checks that the start screen, every career tab, a full game (ticker, kick, postgame) and a
// practice kick work with no page errors, that nothing scrolls sideways on a phone, and (when
// axe-core is installed) that each screen passes an automated accessibility scan.

import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const PORT = 5207;
const URL = `http://localhost:${PORT}`;
const SHOTS = process.argv.includes('--shots');
const require = createRequire(import.meta.url);

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  try {
    ({ chromium } = require(require.resolve('playwright', { paths: [process.cwd(), '/opt/node-tools/node_modules'] })));
  } catch {
    console.error('Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium');
    process.exit(2);
  }
}
let axePath = null;
try {
  axePath = require.resolve('axe-core/axe.min.js');
} catch {
  console.log('(axe-core not installed: skipping accessibility scans)');
}

const failures = [];
const fail = (msg) => {
  failures.push(msg);
  console.log(`  FAIL ${msg}`);
};
const ok = (msg) => console.log(`  ok   ${msg}`);

// ---------------------------------------------------------------------------
// Dev server

const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
const stop = () => {
  try {
    server.kill();
  } catch {}
};
process.on('exit', stop);
for (let i = 0; i < 100; i++) {
  try {
    const r = await fetch(URL);
    if (r.ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}

// ---------------------------------------------------------------------------
// Helpers run inside the page

/** Builds careers straight from the game's own modules (dev server only) and saves them. */
async function seedCareers(page) {
  await page.evaluate(async () => {
    localStorage.clear();
    localStorage.setItem('rtn.settings', JSON.stringify({ difficulty: 'normal', tutorialDone: true, graphics: 'classic', voice: false }));
    const C = await import('/src/career/career.ts');
    const { GameSim } = await import('/src/career/gamesim.ts');
    const S = await import('/src/career/save.ts');
    const k = (n, pr) => Array.from({ length: n }, () => Math.random() < pr);
    const run = (slot, seed, stop) => {
      let c = C.newCareer(slot, { name: 'Austin Watson', hometown: 'Lakeview', school: 'Lakeview High', foot: 'R', number: '3' }, seed);
      for (let i = 0; i < 3000 && !stop(c); i++) {
        const q = c.pending;
        if (q) {
          if (q.kind === 'camp') c = C.resolveCamp(c, k(5, 1), C.rivalCampResults(c, q.rival));
          else if (q.kind === 'showcase') c = C.applyShowcase(c, k(6, 0.95));
          else if (q.kind === 'offers') c = C.chooseOffer(c, q.offers[0]);
          else if (q.kind === 'declare') c = C.declareForDraft(c, true);
          else if (q.kind === 'draftResult') c = C.afterDraftResult(c);
          else if (q.kind === 'tryout') c = C.resolveTryout(c, k(4, 1));
          else if (q.kind === 'review') c = C.afterReview(c);
          else if (q.kind === 'offseason') {
            c = C.applyOffseasonCamp(c, k(5, 0.8));
            for (let j = 0; j < 40; j++) c = C.spendPoint(c, ['power', 'accuracy', 'composure', 'consistency', 'windControl'][j % 5]);
            c = C.finishOffseason(c);
          }
          continue;
        }
        const g = C.currentGame(c);
        if (g) {
          const s = new GameSim(C.gameSetup(c, g));
          s.simToEnd();
          c = C.recordGame(c, s).career;
        } else c = C.simUnsignedWeek(c);
      }
      c.role = c.role === 'unsigned' ? c.role : 'starter';
      c.trust = Math.max(c.trust, 80);
      S.saveCareer(c);
    };
    run(1, 4141, (c) => c.stage === 'nfl' && c.inSeason && c.role === 'starter' && c.week >= 3 && !c.pending);
    // A finished career: retires after a couple of NFL seasons.
    run(3, 4141, (c) => c.stage === 'nfl' && c.history.length >= 6 && !c.pending);
    S.saveCareer(C.retire(S.loadCareer(3)));
    run(2, 77, (c) => c.stage === 'hs' && c.pending?.kind === 'camp');
  });
}

async function scan(page, name) {
  if (!axePath) return;
  await page.waitForTimeout(400); // let screen fades finish so contrast is measured at full opacity
  await page.addScriptTag({ path: axePath });
  const v = await page.evaluate(async () =>
    // eslint-disable-next-line no-undef
    (await axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id} (${x.nodes.length})`),
  );
  if (v.length) fail(`accessibility on ${name}: ${v.join(', ')}`);
}

async function overflow(page, name) {
  const over = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
  if (over > 1) fail(`${name} scrolls sideways by ${over}px`);
}

/** Space through aim, power and accuracy, then wait for the call. */
async function kick(page) {
  await page.waitForTimeout(1200);
  await page.keyboard.press('Space');
  await page.waitForTimeout(900);
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await page.waitForSelector('.actions button', { timeout: 40000 });
}

const shot = async (page, name) => {
  if (!SHOTS) return;
  mkdirSync('smoke-shots', { recursive: true });
  await page.screenshot({ path: `smoke-shots/${name}.png` });
};

// ---------------------------------------------------------------------------
// Runs

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const T0 = Date.now();

// Desktop and phone run side by side.
await Promise.all([
  ['desktop', { viewport: { width: 1280, height: 800 } }],
  ['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
].map(async ([tag, vp]) => {
  const ok = (msg) => console.log(`  ok   ${tag}: ${msg}`);
  const fail = (msg) => {
    failures.push(`${tag}: ${msg}`);
    console.log(`  FAIL ${tag}: ${msg}`);
  };
  const ctx = await browser.newContext(vp);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.text()) && errors.push(m.text().slice(0, 200)));

  try {
    await page.goto(URL);
    await page.waitForSelector('text=Free Practice');
    ok('start screen');
    await scan(page, 'start');
    await overflow(page, 'start');

    await seedCareers(page);
    await page.reload();
    if ((await page.locator('.slot.used').count()) !== 3) fail('seeded careers did not show on the start screen');
    else ok('saved careers listed');

    // High-school career opens on the camp.
    await page.click('.slot.used .slot-go >> nth=1');
    await page.waitForTimeout(400);
    ok('high-school career opens');
    await page.goto(URL);

    // NFL career: every tab.
    await page.click('.slot.used .slot-go >> nth=0');
    await page.waitForSelector('.c-main');
    await shot(page, `${tag}-home`);
    await scan(page, 'home');
    await overflow(page, 'home');
    const tabs = tag === 'phone' ? ['Schedule', 'Skills', 'Practice'] : ['Schedule', 'League', 'Skills', 'Practice', 'Depth chart', 'Business', 'Career stats', 'Trophy room'];
    for (const t of tabs) {
      const sel = tag === 'phone' ? `.tabbar button:has-text("${t}")` : `.tabs button:has-text("${t}")`;
      await page.click(sel);
      await page.waitForTimeout(150);
      await scan(page, t);
      await overflow(page, t);
    }
    if (tag === 'phone') {
      await page.click('.tabbar button:has-text("More")');
      await page.waitForSelector('.more-sheet');
      await page.click('.more-sheet button:has-text("League")');
      await overflow(page, 'League');
      await page.click('.tabbar button:has-text("More")');
      await page.waitForSelector('.more-sheet');
      await page.click('.more-sheet button:has-text("Trophy room")');
      await page.waitForSelector('.trophy-room');
      await scan(page, 'Trophy room');
      await overflow(page, 'Trophy room');
    }
    ok(`${tabs.length + (tag === 'phone' ? 2 : 0)} tabs open cleanly`);

    // A weekly drill: three kicks, each taken once (a reset bug once made you kick every spot twice).
    if (tag === 'desktop') {
      await page.click('.tabs button:has-text("Practice")');
      const go = page.locator('.drill button.primary:enabled').first();
      if (await go.count()) {
        await go.click();
        await page.click('button.primary:has-text("Start kicking")');
        let taken = 0;
        for (; taken < 8 && (await page.locator('.scene-canvas').count()); taken++) {
          await kick(page);
          await page.click('.actions button >> nth=0');
          await page.waitForTimeout(400);
        }
        const done = await page.locator('.eyebrow:has-text("Results")').count();
        if (taken === 3 && done) ok('weekly drill: 3 kicks, each taken once');
        else fail(`weekly drill took ${taken} kicks (expected 3)${done ? '' : ' and never reached its results'}`);
        await page.click('button.primary:has-text("Continue")').catch(() => {});
      } else console.log('  (no drill available this week: skipped the drill check)');
    }

    // A full game.
    await page.click(tag === 'phone' ? '.tabbar button:has-text("Home")' : '.tabs button:has-text("Home")');
    await page.click('button.primary:has-text("Play")');
    await page.locator('button.primary:visible').first().click();
    let kicks = 0;
    for (let i = 0; i < 400; i++) {
      if (await page.locator('h2:has-text("Earned")').count()) break;
      if (await page.locator('.scene-canvas').count()) {
        await kick(page);
        kicks++;
        if (kicks === 1) await shot(page, `${tag}-kick`);
        await page.click('.actions button >> nth=0');
        await page.waitForTimeout(300);
        continue;
      }
      const ff = page.locator('button:has-text("Fast-forward to my next kick")');
      if (await ff.count()) await ff.click().catch(() => {});
      if (await page.locator('.ask').count()) await page.click('.ask button >> nth=0').catch(() => {});
      const btn = page.locator('.gameday button.primary:visible, .panel-screen button.primary:visible').first();
      if (await btn.count()) await btn.click({ timeout: 300 }).catch(() => {});
      await page.waitForTimeout(200);
    }
    if (await page.locator('h2:has-text("Earned")').count()) ok(`full game played to the postgame (${kicks} kicks by hand)`);
    else fail('the game never reached the postgame screen');
    await shot(page, `${tag}-postgame`);
    await scan(page, 'postgame');
    await page.click('button.primary:has-text("Continue")').catch(() => {});
    await page.waitForSelector('.c-main', { timeout: 5000 }).catch(() => fail('did not return to the career after the game'));
    // Challenges: the menu, then one daily kick.
    await page.goto(URL);
    await page.click('.menu button:has-text("Challenges")');
    await page.waitForSelector('.ch-grid');
    await scan(page, 'challenges');
    await overflow(page, 'challenges');
    await page.click('.ch-card:has-text("Daily kick") button.primary');
    await kick(page);
    await page.click('.ch-quit');
    await page.waitForSelector('.ch-grid');
    ok('challenges open and a daily kick plays');

    // A retired career opens on the ceremony, then the summary, and only once.
    await page.goto(URL);
    await page.click('.slot.used .slot-go >> nth=2');
    await page.waitForSelector('.ceremony');
    await scan(page, 'ceremony');
    await overflow(page, 'ceremony');
    await page.click('.press-choices button >> nth=0');
    await page.waitForSelector('.cer-quote');
    for (let i = 0; i < 20 && !(await page.locator('.verdict').count()); i++) {
      await page.locator('.press-choices button, .cer-stage button.primary').first().click();
      await page.waitForTimeout(200);
    }
    await page.waitForSelector('.tr-farewell');
    await scan(page, 'career summary');
    await overflow(page, 'career summary');
    await page.goto(URL);
    await page.click('.slot.used .slot-go >> nth=2');
    await page.waitForSelector('.verdict');
    ok('retirement ceremony plays once, then the summary');

    // Badges and looks.
    await page.goto(URL);
    await page.click('.menu button:has-text("Badges and looks")');
    if (!(await page.locator('.badge.on').count())) fail('no badges after three careers');
    await scan(page, 'badges');
    await overflow(page, 'badges');
    ok('badges and looks open');

    // Back up everything, wipe the browser, restore from the file.
    await page.goto(URL);
    await page.click('text=Back up or import saves');
    await scan(page, 'backup');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Save everything to a file')]);
    const file = await dl.path();
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.click('text=Back up or import saves');
    await page.setInputFiles('#importfile', { name: dl.suggestedFilename(), mimeType: 'text/plain', buffer: readFileSync(file) });
    await page.click('.import button.primary:has-text("Import"):enabled');
    await page.waitForSelector('text=Restored 3 careers');
    if ((await page.locator('.slot.used').count()) !== 3) fail('the backup did not bring every career back');
    else ok('backup file restores all three careers after a wipe');
  } catch (e) {
    fail(`${tag}: ${e.message.split('\n')[0]}`);
  }
  if (errors.length) fail(`${tag} page errors: ${[...new Set(errors)].slice(0, 4).join(' | ')}`);
  else ok('no page errors');
  await ctx.close();
}));

// One practice kick in 3D (the WebGL path), forced straight down the middle.
console.log('\n3D practice kick');
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(URL);
    await page.evaluate(() => {
      localStorage.setItem('rtn.settings', JSON.stringify({ difficulty: 'normal', tutorialDone: true, graphics: '3d', voice: false }));
      window.__rtnForce = { accuracy: 0, aimX: 0 };
    });
    await page.reload();
    await page.evaluate(() => {
      window.__rtnForce = { accuracy: 0, aimX: 0 };
    });
    await page.click('text=Free Practice');
    await page.click('button.primary:has-text("Kick")');
    await page.waitForSelector('.scene-canvas');
    const gl = await page.locator('canvas.scene-gl').count();
    await kick(page);
    await shot(page, '3d-call');
    const call = (await page.locator('.call').innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(`3D kick resolved${gl ? '' : ' (no WebGL here: classic fallback)'}: ${call.slice(0, 40)}`);
  } catch (e) {
    fail(`3D kick: ${e.message.split('\n')[0]}`);
  }
  if (errors.length) fail(`3D page errors: ${[...new Set(errors)].slice(0, 4).join(' | ')}`);
  await page.close();
}

await browser.close();
stop();
console.log(`\n${failures.length ? `${failures.length} problem(s)` : 'all good'} in ${((Date.now() - T0) / 1000).toFixed(0)}s`);
process.exit(failures.length ? 1 : 0);
