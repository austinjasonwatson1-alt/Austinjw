import type { Metadata } from 'next';
import s from './onepager.module.css';
import PrintButton from './PrintButton';

export const metadata: Metadata = {
  title: 'Launch Control · One-pager',
  description: 'Launch Control in one page: the problem, what it does, how I know the AI is right, and how I would roll it out.',
};

const REPO = 'https://github.com/austinjasonwatson1-alt/Austinjw/tree/claude/pensive-curie-80dv7b/launch-control';

const STATS = [
  ['30/30', 'briefs passed the readiness-rules check on the go/no-go call'],
  ['0 of 157', 'issue IDs invented by the agent'],
  ['21/21', 'at-risk tickets cited in the brief'],
  ['4.6 s · 1.3¢', 'typical brief time and cost'],
];

export default function OnePager() {
  return (
    <main className={s.page}>
      <header className={s.head}>
        <div>
          <p className={s.kicker}>Automated where it&apos;s safe, human where the stakes are highest</p>
          <h1 className={s.title}>Launch Control</h1>
        </div>
        <div className={s.by}>
          Austin Watson
          <br />
          <a href="/">austinjw.vercel.app</a>
        </div>
      </header>

      <p className={s.lede}>
        Before a tier 1 launch, product ops spends hours chasing status across R&amp;D, QA, docs, enablement, support and
        marketing to answer one question: <strong>are we ready?</strong> Launch Control makes the launch calendar the single
        source of truth, read live from the tracker, and an AI agent writes the go/no-go brief, so the time goes into fixing
        risks instead of finding them.
      </p>

      <div className={s.grid}>
        <section className={s.sec}>
          <h2>What it does</h2>
          <ul>
            <li>
              <strong>Scores every launch against its readiness gates.</strong> Each gate has an owner, a time limit and a
              one-line how-to; a gate is at risk if a ticket is blocked, overdue or missing, and tickets open too long are flagged.
            </li>
            <li>
              <strong>Writes the go/no-go brief:</strong> Claude with read-only tools returns a recommendation, risks with owners
              and an exec update. If Claude is down, the rules write a plain brief.
            </li>
            <li>
              <strong>Docs and Servicing hear early:</strong> when work moves to review or early access, a docs outline and a
              Servicing heads-up are drafted automatically; a catch-up note covers features that shipped without one.
            </li>
            <li>
              <strong>Closes the loop, with clear limits on AI:</strong> alerts owners, records the decision and cleans the data.
              Each automation is read-only, a draft for approval, or (only for low-risk ticket fields) acts on its own.
            </li>
          </ul>
        </section>
        <section className={s.sec}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={s.shot} src="/one-pager-shot.png" alt="Launch Control's Launches tab: L1 Triage Agent at risk with 3 of 11 gates needing action, at-risk gates listed first" />
          <p className={s.cap}>Live on Linear data or built-in sample data, one switch.</p>
        </section>

        <section className={`${s.sec} ${s.full}`}>
          <h2>How I know the AI is right</h2>
          <div className={s.stats}>
            {STATS.map(([v, l]) => (
              <div key={l} className={s.stat}>
                <b>{v}</b>
                <span>{l}</span>
              </div>
            ))}
          </div>
          <p className={s.cap}>
            Eval: 30 briefs over two scenarios (fresh data, and a week later with four launches at risk for different reasons),
            each checked against the data it read. The rules make the call and act as the guardrail; the agent explains it:
            who must do what by when, and the update for execs. The same check runs under every brief in the app.
          </p>
        </section>

        <section className={s.sec}>
          <h2>Built like a launch</h2>
          <ul>
            <li>PRD, milestones and the build&apos;s own readiness gates tracked in Linear; updated after interview feedback.</li>
            <li>Every decision logged with its reason. Asks engineering for two ticket fields and no new meetings.</li>
            <li>Guardrails: secrets server-side, AI output treated as untrusted, passcode and rate limit, every external call with a timeout and visible fallback.</li>
          </ul>
        </section>
        <section className={s.sec}>
          <h2>Impact, with the assumptions shown</h2>
          <p className={s.model}>
            A readiness sweep by hand ≈ <b>45 min</b>. At <b>5 launches a month</b>, swept weekly for the last <b>4 weeks</b>,
            that&apos;s <b>15 hours a month</b> of status-chasing, plus ~3 min per ticket chased or fixed by hand. The bigger win
            isn&apos;t the hours: it&apos;s risks found <em>before</em> the go/no-go meeting instead of in it.
          </p>
        </section>

        <section className={`${s.sec} ${s.full}`}>
          <h2>How I&apos;d roll it out</h2>
          <div className={s.plan}>
            <div>
              <b>Days 1–30 · Learn</b>
              <p>Watch a tier 1 launch run on today&apos;s process. Agree gate definitions and owners with each function. Connect Linear and DevRev (one adapter each).</p>
            </div>
            <div>
              <b>Days 31–60 · Run in parallel</b>
              <p>Run alongside the current process on two launches. Baseline two delivery KPIs and the manual hours per launch. Publish readiness on a weekly cadence.</p>
            </div>
            <div>
              <b>Days 61–90 · Make it the default</b>
              <p>Default for every tier 1 go/no-go, early access through GA. Extend the same gates model to minor releases and GTM programs. Report the manual work removed.</p>
            </div>
          </div>
        </section>
      </div>

      <nav className={s.links} aria-label="Links">
        <a href="/">Live demo</a>
        <a href="/demo.mp4">2-minute walkthrough (video)</a>
        <a href={REPO}>Code</a>
        <a href={`${REPO}/docs/EVAL.md`}>Agent eval</a>
        <a href={`${REPO}/DECISIONS.md`}>Decisions log</a>
        <a href={`${REPO}/PRD.md`}>PRD</a>
        <PrintButton />
      </nav>
    </main>
  );
}
