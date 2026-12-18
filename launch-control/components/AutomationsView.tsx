'use client';

import { AUTOMATION_RULES, type RuleId } from '@/lib/readiness';
import { cx } from './cx';
import type { LogEntry } from './HygienePanel';
import { SectionHead, Status, useShowAll } from './ui';

export interface Simulation {
  /** e.g. "Simulate: move LCH-127 to Done" */
  label: string;
  /** What it will touch, e.g. "L1 Triage Agent · Regression suite for triage rules" */
  detail: string;
  disabled: boolean;
  run: () => void;
}

/** Field readiness: the trigger rules, each with an on/off switch, a demo button and the activity log. */
export default function AutomationsView({
  rules,
  onToggle,
  log,
  simulate,
}: {
  rules: Record<RuleId, boolean>;
  onToggle: (id: RuleId) => void;
  /** Newest first: this session's trigger runs, then the standing Catch-up flags. */
  log: LogEntry[];
  simulate: Simulation;
}) {
  const [shown, more] = useShowAll(log, 5, 'entries');
  return (
    <section className={cx('sec')} aria-labelledby="auto-h">
      <SectionHead
        id="auto-h"
        title="Automations"
        line="Drafts start on their own when the tracker changes, and wait for a PM to approve them. Nothing is sent automatically."
        aside={<Status tone="idle">Simulated with sample data</Status>}
      />
      <div className={cx('card')}>
        <ul className={cx('rules')}>
          {AUTOMATION_RULES.map((r) => (
            <li key={r.id}>
              <span>
                <b>{r.when}:</b> {r.then}.
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={rules[r.id]}
                aria-label={`${r.when}: ${rules[r.id] ? 'on' : 'off'}`}
                className={cx('switch')}
                onClick={() => onToggle(r.id)}
              >
                <i aria-hidden="true" />
                <span>{rules[r.id] ? 'On' : 'Off'}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className={cx('simRow')}>
          <button type="button" className={cx('go')} disabled={simulate.disabled} onClick={simulate.run}>
            {simulate.label}
          </button>
          <small>{simulate.detail}</small>
        </div>
        <div>
          <h3>Activity</h3>
          {log.length ? (
            <ul className={cx('log')} aria-live="polite">
              {shown.map((t, n) => (
                <li key={`${log.length - n}-${t.text}`}>
                  <time>{t.at}:</time>
                  {t.text}
                </li>
              ))}
            </ul>
          ) : (
            <p className={cx('empty')}>No automatic activity yet. Press the simulate button to watch a rule run.</p>
          )}
          {more}
        </div>
      </div>
    </section>
  );
}
