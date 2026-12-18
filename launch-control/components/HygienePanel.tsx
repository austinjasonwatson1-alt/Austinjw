'use client';

import type { HygieneCheck, ProposedFix } from '@/lib/readiness';
import { cx } from './cx';
import ReviewList, { type Outcome } from './ReviewList';
import { Status, useShowAll } from './ui';

export interface LiveFixes {
  fixes: ProposedFix[];
  /** Writes the confirmed fixes to Linear; resolves to a one-line outcome to show. */
  apply: (ids: string[]) => Promise<Outcome>;
}

const KIND_NOTE: Record<ProposedFix['kind'], string> = {
  owner: 'Sets the owner in Linear',
  due: 'Sets the due date in Linear',
  nudge: 'Posts a comment in Linear asking for an update',
};

/** Linear mode: review proposed fixes, then apply the ticked ones. Nothing is written before Apply. */
function LiveFixPanel({ live }: { live: LiveFixes }) {
  return (
    <ReviewList
      items={live.fixes.map((f) => ({ id: f.id, title: f.text, detail: KIND_NOTE[f.kind] }))}
      label="Proposed fixes"
      openLabel={(n) => `Review ${n} fix${n > 1 ? 'es' : ''}`}
      emptyLabel="Nothing safe to fix"
      confirmLabel={(n) => `Apply ${n} to Linear`}
      busyLabel="Writing to Linear…"
      note="Live data: fixes are written to Linear only after you review and confirm them."
      onConfirm={live.apply}
    />
  );
}

export interface LogEntry {
  at: string;
  text: string;
}

const minutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);

export default function HygienePanel({
  checks,
  clean,
  saved,
  waiting,
  log,
  onFix,
  onReset,
  live,
}: {
  checks: HygieneCheck[];
  clean: number;
  saved: number;
  /** Manual work available to remove right now, computed from the data on screen. */
  waiting: { minutes: number; sweeps: number; fixes: number; alerts: number };
  log: LogEntry[];
  /** Demo actions. Omit both for live Linear data and pass `live` instead. */
  onFix?: () => void;
  onReset?: () => void;
  live?: LiveFixes;
}) {
  const [shownLog, moreLog] = useShowAll(log, 5, 'entries');
  const before = log.length === 0 && waiting.minutes > 0;
  return (
    <div className={cx('cards2', 'hyg')}>
      <div className={cx('card')}>
        <div className={cx('cardHead')}>
          <h3>Ticket checks</h3>
          <Status tone={clean >= 95 ? 'ok' : 'risk'}>
            <small>{clean}% clean</small>
          </Status>
        </div>
        <ul className={cx('checkList')}>
          {checks.map((c) => (
            <li key={c.key}>
              <span>
                {c.name}
                <small>{c.items.length ? `${c.items.map((i) => i.id).join(', ')} · ${c.fix}` : 'All clear'}</small>
              </span>
              <Status tone={c.items.length ? 'risk' : 'ok'}>
                <span className={cx('num')}>{c.items.length}</span>
              </Status>
            </li>
          ))}
        </ul>
        {onFix && onReset ? (
          <div className={cx('btns')}>
            <button type="button" className={cx('go')} onClick={onFix}>
              Auto-fix the safe ones
            </button>
            <button type="button" className={cx('ghost')} onClick={onReset}>
              Reset sample data
            </button>
          </div>
        ) : live ? (
          <LiveFixPanel live={live} />
        ) : null}
      </div>
      <div className={cx('card')}>
        <div className={cx('cardHead')}>
          <h3>{before ? 'Manual work waiting' : 'Manual work removed'}</h3>
        </div>
        <b className={cx('statValue')}>{minutes(before ? waiting.minutes : saved)}</b>
        <p className={cx('hint')}>
          {before
            ? `${waiting.sweeps} readiness sweeps, ${waiting.fixes} ticket fixes and ${waiting.alerts} owner alerts. Run the agent, send an alert or apply a fix to start removing it.`
            : waiting.minutes > 0
              ? `Removed so far, of about ${minutes(waiting.minutes)} waiting.`
              : 'Removed so far.'}
        </p>
        {log.length ? (
          <>
            <ul className={cx('log')}>
              {shownLog.map((l, n) => (
                <li key={log.length - n}>
                  <time>{l.at}</time>
                  {l.text}
                </li>
              ))}
            </ul>
            {moreLog}
          </>
        ) : (
          <p className={cx('empty')}>Nothing automated yet. Each action is logged here with the time it saved.</p>
        )}
        <small>Estimate: 45 min per readiness sweep, 3 min per ticket fixed or owner chased, 15 to 30 min per approved draft.</small>
      </div>
    </div>
  );
}
