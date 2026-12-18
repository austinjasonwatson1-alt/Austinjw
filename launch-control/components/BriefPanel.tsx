'use client';

import { useEffect, useRef, useState } from 'react';
import type { BriefCheck } from '@/lib/agent/verify';
import { PAST_LAUNCH_CALLS, pastAgreement } from '@/lib/agent/pastAgreement';
import { execUpdate } from '@/lib/brief/parse';
import BriefText from './BriefText';
import { cx } from './cx';
import { Details } from './ui';

export interface Brief {
  launchId: string;
  kind: 'ai' | 'rules';
  text: string;
  at: string;
  trace: string[];
  stale?: boolean;
  /** Fresh AI briefs only: run stats and the check against the tracker data. */
  meta?: { ms: number; toolCalls: number };
  check?: BriefCheck;
  /** A real agent run on the untouched demo data, saved earlier today and shown without the passcode. */
  saved?: boolean;
  /** "Linear" or "demo data": what the ids were checked against. */
  checkedAgainst?: string;
}

/** Agreement with the rules across past launches. Fictional sample, labelled as such. */
function PastAgreement() {
  const a = pastAgreement();
  return (
    <>
      <h3>
        Agreement with the rules on past launches: {a.matched} of {a.total} ({a.pct}%) <small>· sample data</small>
      </h3>
      <div className={cx('tablewrap')} tabIndex={0} role="region" aria-label="Past launches table">
        <table className={cx('tbl')}>
          <thead>
            <tr>
              <th>Past launch (sample)</th>
              <th>Rules</th>
              <th>AI brief</th>
              <th>Match</th>
            </tr>
          </thead>
          <tbody>
            {PAST_LAUNCH_CALLS.map((r) => (
              <tr key={r.name} className={r.rules === r.ai ? undefined : cx('mismatch')}>
                <td>
                  {r.name}
                  {r.note && <small style={{ display: 'block' }}>{r.note}</small>}
                </td>
                <td>{r.rules}</td>
                <td>{r.ai}</td>
                <td>{r.rules === r.ai ? 'Yes' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Checks({ check, against }: { check: BriefCheck; against: string }) {
  const n = check.cited.length;
  return (
    <>
    <h3>Checked against the data</h3>
    <p className={cx('checks')}>
      {check.unknown.length ? (
        <span className={cx('flag')}>
          ⚠ {check.unknown.length} issue ID{check.unknown.length > 1 ? 's' : ''} not in {against}: {check.unknown.join(', ')}
        </span>
      ) : (
        <span>
          ✓ {n} issue ID{n === 1 ? '' : 's'} checked against {against}
        </span>
      )}
      {' · '}
      {check.agrees ? (
        <span>✓ call passes the readiness rules</span>
      ) : (
        <span className={cx('flag')}>⚠ readiness rules say {check.rulesCall}</span>
      )}
      {check.extraRisks && (
        <span className={cx('flag')}>
          {' · '}⚠ lists {check.riskBullets} blocking risks; {check.riskGates} gate{check.riskGates === 1 ? ' is' : 's are'} at risk
        </span>
      )}
    </p>
    <PastAgreement />
    </>
  );
}

export default function BriefPanel({
  brief,
  running,
  agentAvailable,
  onRun,
}: {
  brief: Brief;
  running: boolean;
  agentAvailable: boolean;
  onRun: () => void;
}) {
  const [copyLabel, setCopyLabel] = useState('Copy exec update');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    const flash = (t: string) => {
      setCopyLabel(t);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopyLabel('Copy exec update'), 1500);
    };
    try {
      await navigator.clipboard.writeText(execUpdate(brief.text));
      flash('Copied');
    } catch {
      flash('Copy blocked here');
    }
  };

  return (
    <aside className={cx('card', 'brief')} aria-live="polite" aria-label="Go/no-go brief" data-tour="brief">
      <div className={cx('cardHead')}>
        <p className={cx('src')}>
          {brief.kind === 'ai'
            ? `Written by Claude ${brief.saved ? 'earlier today' : `at ${brief.at}`}${brief.meta ? ` in ${(brief.meta.ms / 1000).toFixed(1)} s` : ''}`
            : 'Written by the readiness rules (no AI). Updates as tickets move.'}
        </p>
        <div className={cx('btns')}>
          <button type="button" className={cx('go', running && 'working')} disabled={running} onClick={onRun}>
            {running ? 'Agent is reading the tracker…' : agentAvailable ? 'Run readiness agent' : 'Run readiness check'}
          </button>
          <button type="button" className={cx('ghost')} onClick={copy}>
            {copyLabel}
          </button>
        </div>
      </div>
      <div className={cx('out')}>
        {running && !brief.text ? (
          <p className={cx('empty')}>Reading the tracker and checking each gate. This takes about 20 seconds.</p>
        ) : (
          <BriefText text={brief.text} part="main" />
        )}
        {brief.kind === 'ai' && brief.stale && (
          <p className={cx('flag')}>Tickets may have changed since this brief. Run the agent again for a fresh read.</p>
        )}
      </div>
      <Details label="Show details: next steps, exec update and checks">
        <div className={cx('out')}>
          <BriefText text={brief.text} part="rest" />
        </div>
        {brief.kind === 'ai' && brief.check && !brief.stale && !running && (
          <Checks check={brief.check} against={brief.checkedAgainst ?? 'the tracker'} />
        )}
        {brief.trace.length > 0 && (
          <>
            <h3>What the agent read</h3>
            <ul className={cx('trace')}>
              {brief.trace.map((t, n) => (
                <li key={n}>{t}</li>
              ))}
            </ul>
          </>
        )}
      </Details>
    </aside>
  );
}
