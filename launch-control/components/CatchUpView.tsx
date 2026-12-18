'use client';

import { useState } from 'react';
import { daysBetween, fmtDate } from '@/lib/dates';
import type { ShippedFeature } from '@/lib/tracker/shipped';
import { cx } from './cx';
import DraftCard, { type Draft } from './DraftCard';
import { SectionHead, Status, useShowAll } from './ui';

/** Field readiness, first section: features that shipped without a Servicing heads-up, and one catch-up note. */
export default function CatchUpView({
  asOf,
  shipped,
  latest,
  onDraft,
  onApprove,
  onDiscard,
}: {
  asOf: string;
  shipped: ShippedFeature[];
  latest?: Draft;
  onDraft: () => Promise<void>;
  onApprove: (id: string) => void;
  onDiscard: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const missed = shipped.filter((f) => !f.headsUpSent);
  // Misses first, newest first within each group.
  const rows = shipped.slice().sort((a, b) => Number(a.headsUpSent) - Number(b.headsUpSent) || b.shippedOn.localeCompare(a.shippedOn));
  const [shown, more] = useShowAll(rows, 5, 'shipped features');

  return (
    <section className={cx('sec')} aria-labelledby="catchup-h">
      <SectionHead
        id="catchup-h"
        title="Shipped without telling Servicing"
        count={missed.length}
        countLabel={`${missed.length} features`}
        line={`${missed.length} of ${shipped.length} features shipped in the last 60 days went out with no heads-up to Support and CS. Sample data.`}
      />
      <div className={cx('card')}>
        {shipped.length ? (
          <div className={cx('tablewrap')}>
            <table className={cx('tbl')}>
              <thead>
                <tr>
                  <th>Feature</th>
                  <th>Heads-up sent</th>
                  <th className={cx('numCol')}>Shipped</th>
                  <th className={cx('numCol')}>Days ago</th>
                  <th>Who it affects</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((f) => (
                  <tr key={f.id}>
                    <td>
                      {f.name}
                      <small> · Tier {f.tier}</small>
                    </td>
                    <td>{f.headsUpSent ? <Status tone="ok">Yes</Status> : <span className={cx('noBadge')}><Status tone="off">No</Status></span>}</td>
                    <td className={cx('numCol')}>{fmtDate(f.shippedOn)}</td>
                    <td className={cx('numCol')}>{daysBetween(f.shippedOn, asOf)}</td>
                    <td>{f.affects}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={cx('empty')}>Nothing shipped in the last 60 days.</p>
        )}
        {more}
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
            {busy ? 'Drafting…' : missed.length ? `Draft one catch-up note (${missed.length})` : 'Nothing to catch up on'}
          </button>
        </div>
        <p className={cx('hint')}>One note covering only what Servicing missed. It stays a draft until a PM approves it.</p>
        {latest && (
          <DraftCard
            draft={latest}
            onApprove={latest.status === 'pending' ? () => onApprove(latest.id) : undefined}
            onDiscard={latest.status === 'pending' ? () => onDiscard(latest.id) : undefined}
          />
        )}
      </div>
    </section>
  );
}
