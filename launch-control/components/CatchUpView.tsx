'use client';

import { useState } from 'react';
import { addDays, daysBetween, fmtDate } from '@/lib/dates';
import { docsNotice, STATE_LABEL, type LaunchInfo } from '@/lib/readiness';
import type { ShippedFeature } from '@/lib/tracker/shipped';
import { cx } from './cx';
import DraftCard, { type Draft } from './DraftCard';

/** Monday of the week containing `iso` (calendar dates, no timezone). */
const weekStart = (iso: string) => {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(iso, -((dow + 6) % 7));
};

export default function CatchUpView({
  asOf,
  shipped,
  infos,
  live,
  latest,
  onDraft,
  onSelectLaunch,
}: {
  asOf: string;
  shipped: ShippedFeature[];
  infos: LaunchInfo[];
  live: boolean;
  latest?: Draft;
  onDraft: () => Promise<void>;
  onSelectLaunch: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const missed = shipped.filter((f) => !f.headsUpSent);
  const upcoming = infos
    .filter((x) => x.daysOut >= 0 && x.daysOut <= 30)
    .sort((a, b) => a.daysOut - b.daysOut);
  const weeks = new Map<string, LaunchInfo[]>();
  for (const x of upcoming) {
    const w = weekStart(x.launch.launchDate);
    weeks.set(w, [...(weeks.get(w) ?? []), x]);
  }

  return (
    <>
      <section className={cx('band')}>
        <div className={cx('wrap')}>
          <h1 className={cx('srOnly')}>Catch-up: what shipped and what&apos;s coming</h1>
          <p className={cx('step')}>
            <b>A</b> Shipped in the last 60 days
          </p>
          <p className={cx('intro')}>
            Servicing (support and customer success) needs to know what changed, including features that shipped without a
            heads-up. Sample data.
          </p>
          <div className={cx('panel')}>
            <div className={cx('lhead')}>
              <div>
                <h2>What already shipped</h2>
                <small>
                  {missed.length} of {shipped.length} shipped without a Servicing heads-up
                </small>
              </div>
            </div>
            <div className={cx('tablewrap')}>
              <table className={cx('tbl')}>
                <thead>
                  <tr>
                    <th>Feature</th>
                    <th>Heads-up sent?</th>
                    <th>Shipped</th>
                    <th>Tier</th>
                    <th>Who it affects</th>
                  </tr>
                </thead>
                <tbody>
                  {shipped.map((f) => (
                    <tr key={f.id} className={f.headsUpSent ? undefined : cx('missRow')}>
                      <td>
                        <strong>{f.name}</strong>
                      </td>
                      <td>{f.headsUpSent ? <span className={cx('yes')}>Yes</span> : <span className={cx('noBadge')}>No</span>}</td>
                      <td>
                        {fmtDate(f.shippedOn)}
                        <small> · {daysBetween(f.shippedOn, asOf)} d ago</small>
                      </td>
                      <td>Tier {f.tier}</td>
                      <td>{f.affects}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={cx('btns')}>
              <button
                type="button"
                className={cx('go', busy && 'working')}
                disabled={busy || !missed.length}
                onClick={async () => {
                  setBusy(true);
                  await onDraft();
                  setBusy(false);
                }}
              >
                {busy ? 'Drafting…' : `Draft catch-up note (${missed.length} feature${missed.length === 1 ? '' : 's'})`}
              </button>
            </div>
            <p className={cx('how')}>
              One note covering only the features Servicing wasn&apos;t told about: what shipped, who it affects, and what to
              tell customers. It stays a draft until the PM approves it; nothing is sent.
            </p>
            {latest && <DraftCard draft={latest} />}
          </div>
        </div>
      </section>

      <section className={cx('band', 'bandTight')}>
        <div className={cx('wrap')}>
          <p className={cx('step')}>
            <b>B</b> Shipping in the next 30 days
          </p>
          <div className={cx('panel')}>
            <div className={cx('lhead')}>
              <div>
                <h2>Launch calendar</h2>
                <small>
                  {upcoming.length} launch{upcoming.length === 1 ? '' : 'es'} by week, {live ? 'live from Linear' : 'sample data'}
                </small>
              </div>
            </div>
            {[...weeks.entries()].map(([w, list]) => (
              <div key={w} className={cx('week')}>
                <h3>Week of {fmtDate(w)}</h3>
                <ul>
                  {list.map((x) => {
                    const n = docsNotice(x.launch, asOf);
                    return (
                      <li key={x.launch.id}>
                        <button type="button" className={cx('weekRow')} onClick={() => onSelectLaunch(x.launch.id)}>
                          <span>
                            <strong>{x.launch.name}</strong>
                            <small>
                              {fmtDate(x.launch.launchDate)} · {x.launch.milestone} · Tier {x.launch.tier}
                            </small>
                            <small className={n.amber ? cx('amberText') : undefined}>{n.label}</small>
                          </span>
                          <span className={cx('statePill', x.state)}>{STATE_LABEL[x.state]}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {!upcoming.length && <p className={cx('how')}>Nothing ships in the next 30 days.</p>}
          </div>
        </div>
      </section>
    </>
  );
}
