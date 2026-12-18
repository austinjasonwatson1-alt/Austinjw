/**
 * Records a captioned walkthrough of the demo script as a video.
 *
 *   npm run dev                                   # in another terminal (needs ANTHROPIC + LINEAR keys, no passcode)
 *   npm run demo:video -- http://localhost:3000   # writes demo-video/walkthrough.webm
 *   ffmpeg -i demo-video/walkthrough.webm -c:v libx264 -pix_fmt yuv420p -movflags +faststart public/demo.mp4
 *
 * Runs one real agent brief (about a cent). Never writes to Linear: alerts and the decision are
 * recorded on demo data, and the Linear part only looks.
 */
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { chromium, type Page } from 'playwright';

const url = process.argv.slice(2).find((a) => /^https?:\/\//.test(a)) ?? 'http://localhost:3000';
const OUT = 'demo-video';
const SIZE = { width: 1280, height: 720 };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Caption bar and a visible cursor, injected into the page (video capture has no real cursor). */
async function overlay(p: Page) {
  await p.evaluate(() => {
    const cap = document.createElement('div');
    cap.id = 'lc-cap';
    cap.style.cssText =
      'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);max-width:980px;width:max-content;z-index:99999;' +
      'background:rgba(5,18,32,.92);color:#fff;border:1px solid rgba(143,211,255,.45);border-radius:12px;padding:12px 20px;' +
      'font:500 20px/1.35 "Hanken Grotesk",system-ui,sans-serif;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.45);opacity:0;transition:opacity .3s';
    document.body.appendChild(cap);
    const cur = document.createElement('div');
    cur.id = 'lc-cur';
    cur.style.cssText =
      'position:fixed;left:640px;top:360px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;z-index:100000;pointer-events:none;' +
      'background:rgba(143,211,255,.35);border:2px solid #8fd3ff;transition:left .7s cubic-bezier(.3,.7,.3,1),top .7s cubic-bezier(.3,.7,.3,1),transform .15s';
    document.body.appendChild(cur);
  });
}
const caption = (p: Page, text: string) =>
  p.evaluate((t) => {
    const c = document.getElementById('lc-cap')!;
    c.textContent = t;
    c.style.opacity = t ? '1' : '0';
  }, text);

async function pointAt(p: Page, selector: string) {
  const el = p.locator(selector).first();
  await el.scrollIntoViewIfNeeded();
  const box = await el.boundingBox();
  if (!box) throw new Error(`not visible: ${selector}`);
  const x = box.x + Math.min(box.width / 2, 140);
  const y = box.y + box.height / 2;
  await p.evaluate(([cx, cy]) => {
    const c = document.getElementById('lc-cur')!;
    c.style.left = `${cx}px`;
    c.style.top = `${cy}px`;
  }, [x, y]);
  await p.mouse.move(x, y);
  await wait(850);
  return el;
}
async function click(p: Page, selector: string) {
  const el = await pointAt(p, selector);
  await p.evaluate(() => (document.getElementById('lc-cur')!.style.transform = 'scale(.7)'));
  await wait(140);
  await el.click();
  await p.evaluate(() => (document.getElementById('lc-cur')!.style.transform = 'none'));
  await wait(350);
}
const scrollTo = async (p: Page, selector: string, offset = 90) => {
  await p
    .locator(selector)
    .first()
    .evaluate((el, o) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - o, behavior: 'smooth' }), offset);
  await wait(900);
};

async function main() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
  const ctx = await browser.newContext({ viewport: SIZE, recordVideo: { dir: OUT, size: SIZE } });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    try {
      localStorage.clear();
      localStorage.setItem('lc-source', 'demo');
    } catch {
      /* ignore */
    }
  });
  await p.goto(url);
  await p.waitForSelector('[role=listitem]');
  await overlay(p);
  await wait(900);

  await caption(p, 'Launch Control: is every launch ready? Each screen leads with one answer.');
  await pointAt(p, 'h1');
  await wait(3800);
  await scrollTo(p, '#cal-h', 90);
  await caption(p, 'Each bar is a launch, built from its readiness gates: green ready, amber at risk. The white tick is go/no-go.');
  await pointAt(p, '[role=listitem]:has-text("L1 Triage Agent")');
  await wait(4200);
  await scrollTo(p, '#kpi-h', 90);
  await caption(p, 'Delivery health for leadership, counted from the tracker today, each with a target.');
  await wait(3800);

  await scrollTo(p, '#cal-h', 90);
  await caption(p, 'Click a launch to open it.');
  await click(p, '[role=listitem] button:has-text("L1 Triage Agent")');
  await wait(1500);
  await caption(p, 'L1 Triage Agent: 3 of 11 gates need action. At-risk gates come first.');
  await scrollTo(p, '#sec-gates', 40);
  await wait(2600);
  await caption(p, 'Every gate has an owner, a time limit and a how-to, including one nobody filed a ticket for.');
  await pointAt(p, 'details[class*=gate]:has-text("Support runbook and training") summary');
  await wait(3600);

  await caption(p, 'Finding a risk is half the job. Draft an alert to each owner…');
  await click(p, 'button:has-text("Review 2 alerts")');
  await wait(3000);
  await caption(p, '…and nothing is sent until a person confirms.');
  await click(p, 'button:has-text("Send 2 alerts")');
  await wait(1800);

  await scrollTo(p, '#sec-brief', 40);
  await caption(p, 'The readiness agent: Claude reads the tracker with read-only tools and writes the go/no-go brief.');
  await click(p, 'button:has-text("Run readiness agent")');
  await p.waitForSelector('[aria-label="Go/no-go brief"] [class*=src]:has-text("Written by Claude at")', { timeout: 60_000 });
  await p.waitForSelector('button:has-text("Run readiness agent"):not([disabled])', { timeout: 60_000 });
  await wait(2500);
  await caption(p, 'The call and the blocking risks up front. Next steps, the exec update and the checks are one click away.');
  await click(p, '[aria-label="Go/no-go brief"] details > summary');
  await scrollTo(p, '[class*=checks]', 160);
  await wait(4200);

  await scrollTo(p, '#sec-decision', 40);
  await caption(p, 'A person makes the call. The decision is previewed, then posted as a status update.');
  await click(p, '[class*=decision] button:has-text("No-go")');
  await wait(3000);
  await click(p, 'button:has-text("Record decision")');
  await wait(1500);

  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await wait(700);
  await caption(p, 'Field readiness: Sales, CS and Support hear what is shipping, and what already shipped.');
  await click(p, 'nav button:has-text("Field readiness")');
  await wait(1200);
  await scrollTo(p, '#catchup-h', 60);
  await caption(p, 'Three features shipped without telling Servicing. They are flagged automatically.');
  await pointAt(p, '[class*=noBadge]');
  await wait(3200);
  await caption(p, 'One catch-up note covers only what they missed. It stays a draft until the PM approves.');
  await click(p, 'button:has-text("Draft one catch-up note")');
  await p.waitForSelector('#catchup-h >> xpath=../../.. >> [class*=draftLabel]', { timeout: 60_000 });
  await scrollTo(p, '[class*=draftLabel]', 160);
  await wait(3600);

  await scrollTo(p, '#auto-h', 40);
  await caption(p, 'Automations: drafts start on their own when the tracker changes. Each rule can be switched off.');
  await wait(4200);
  await caption(p, 'Simulate a ticket moving to Done…');
  await click(p, '[class*=simRow] button');
  await pointAt(p, '[class*=log] li');
  await wait(2600);
  await caption(p, '…and a docs update and a field brief wait for approval. Nothing is sent on its own.');
  await scrollTo(p, '#approvals-h', 40);
  await wait(2200);
  await click(p, 'div:has(> [class*=draftTitle]:has-text("field brief")) button:has-text("Show draft")');
  await wait(3000);
  await click(p, 'div:has(> [class*=draftTitle]:has-text("field brief")) button:has-text("Approve")');
  await wait(1500);

  await scrollTo(p, '#fb-h', 40);
  await caption(p, 'The field brief, by Claude, and who has opened it. Field ready passes at 80% of Sales and CS.');
  await wait(4600);

  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await wait(700);
  await caption(p, 'OKRs: how launch readiness ladders up to company goals, with weekly team KPIs.');
  await click(p, 'nav button:has-text("OKRs")');
  await wait(2400);
  await scrollTo(p, '[aria-label="Company goal, objective and key results"]', 24);
  await caption(p, 'Company goal → Servicing objective → four key results, each with its own status.');
  await wait(4200);
  await scrollTo(p, '#team-kpis', 60);
  await wait(3800);

  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await wait(700);
  await click(p, 'nav button:has-text("Launches")');
  await caption(p, 'One switch to live Linear data: same launches, real tickets.');
  await click(p, 'header button:has-text("Live (Linear)")');
  await p.waitForSelector('text=Live from Linear', { timeout: 15_000 });
  await wait(3200);

  await scrollTo(p, '#sec-quality', 40);
  await caption(p, 'Tracker data quality: fixes are proposed, a person reviews, then they are written to Linear.');
  await click(p, '[class*=hyg] button:has-text("Review")');
  await wait(3600);
  await click(p, '[class*=hyg] button:has-text("Cancel")');

  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await wait(900);
  await caption(p, 'Launch Control · built by Austin Watson · austinjw.vercel.app');
  await wait(3600);

  await ctx.close();
  await browser.close();
  const file = readdirSync(OUT).find((f) => f.endsWith('.webm'));
  if (!file) throw new Error('no video was recorded');
  renameSync(`${OUT}/${file}`, `${OUT}/walkthrough.webm`);
  console.log(`Recorded ${OUT}/walkthrough.webm`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
