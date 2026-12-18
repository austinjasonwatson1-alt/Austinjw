'use client';

import { useState, type ReactNode } from 'react';
import type { GateState } from '@/lib/readiness';
import { cx } from './cx';

/**
 * One status system everywhere: green on track (filled when ready, ring while in progress),
 * amber at risk, red off track, grey not started. Always shown with a text label.
 */
export type Tone = 'ok' | 'prog' | 'risk' | 'off' | 'idle';
const TONE_CLASS: Record<Tone, string> = { ok: 'tOk', prog: 'tProg', risk: 'tRisk', off: 'tOff', idle: 'tIdle' };
export const toneClass = (t: Tone) => TONE_CLASS[t];
export const STATE_TONE: Record<GateState, Tone> = { ready: 'ok', prog: 'prog', risk: 'risk' };

export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={cx('status', TONE_CLASS[tone])}>
      <i aria-hidden="true" />
      {children}
    </span>
  );
}

/** Plain-language expansions for the few abbreviations the app uses. */
const TERMS: Record<string, string> = {
  GA: 'General availability: the launch to every customer',
  EA: 'Early access: a limited release to a few customers',
  CS: 'Customer success',
  'go/no-go': 'The review where the launch is approved or held',
  'Go/no-go': 'The review where the launch is approved or held',
};
export function Term({ t }: { t: keyof typeof TERMS | string }) {
  return TERMS[t] ? <abbr title={TERMS[t]}>{t}</abbr> : <>{t}</>;
}

/** A section's short heading, an optional count, and one line saying what it shows. */
export function SectionHead({
  id,
  title,
  count,
  countLabel,
  line,
  aside,
}: {
  id?: string;
  title: ReactNode;
  count?: number;
  countLabel?: string;
  line: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className={cx('secHead')}>
      <div>
        <h2 id={id}>
          {title}
          {count != null && (
            <span className={cx('count')} aria-label={countLabel ?? String(count)}>
              {count}
            </span>
          )}
        </h2>
        <p>{line}</p>
      </div>
      {aside}
    </div>
  );
}

/** First `n` items, plus a "Show all" toggle when there are more. */
export function useShowAll<T>(items: T[], n = 5, noun = '') {
  const [all, setAll] = useState(false);
  const shown = all || items.length <= n ? items : items.slice(0, n);
  const toggle =
    items.length > n ? (
      <button type="button" className={cx('more')} aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? 'Show fewer' : `Show all ${items.length}${noun ? ` ${noun}` : ''}`}
      </button>
    ) : null;
  return [shown, toggle] as const;
}

/** A collapsed "Show details" block for secondary information. */
export function Details({ label = 'Show details', children }: { label?: ReactNode; children: ReactNode }) {
  return (
    <details className={cx('details')}>
      <summary>{label}</summary>
      <div className={cx('detailsBody')}>{children}</div>
    </details>
  );
}
