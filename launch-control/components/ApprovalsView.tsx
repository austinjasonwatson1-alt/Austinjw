'use client';

import { cx } from './cx';
import DraftCard, { type Draft } from './DraftCard';
import type { LogEntry } from './HygienePanel';
import { Details, SectionHead } from './ui';

/** Field readiness: drafts made automatically by triggers, waiting for a PM. Nothing is sent from here. */
export default function ApprovalsView({
  drafts,
  triggers,
  onApprove,
  onDiscard,
}: {
  drafts: Draft[];
  triggers: LogEntry[];
  onApprove: (id: string) => void;
  onDiscard: (id: string) => void;
}) {
  const pending = drafts.filter((d) => d.status === 'pending' && d.kind !== 'catchup');
  const approved = drafts.filter((d) => d.status === 'approved');
  return (
    <section className={cx('sec')} aria-labelledby="approvals-h">
      <SectionHead
        id="approvals-h"
        title="Waiting for approval"
        count={pending.length}
        countLabel={`${pending.length} drafts`}
        line="Docs outlines and Servicing heads-ups, drafted when a ticket moves to In review or a launch enters early access. Nothing is sent until a PM approves."
      />
      <div className={cx('card')}>
        {pending.length ? (
          <div className={cx('drafts')}>
            {pending.map((d) => (
              <DraftCard key={d.id} draft={d} compact onApprove={() => onApprove(d.id)} onDiscard={() => onDiscard(d.id)} />
            ))}
          </div>
        ) : (
          <p className={cx('empty')}>
            Nothing waiting. To see one, open the Launches tab and move a ticket to <strong>In review</strong>.
          </p>
        )}
        {approved.length > 0 && (
          <Details label={`Approved (${approved.length}): ready to share, not sent`}>
            <div className={cx('drafts')}>
              {approved.map((d) => (
                <DraftCard key={d.id} draft={d} compact />
              ))}
            </div>
          </Details>
        )}
        <Details label="Show trigger log">
          {triggers.length ? (
            <ul className={cx('log')}>
              {triggers.map((t, n) => (
                <li key={triggers.length - n}>
                  <time>{t.at}</time>
                  {t.text}
                </li>
              ))}
            </ul>
          ) : (
            <p className={cx('empty')}>No automatic drafts yet this session.</p>
          )}
        </Details>
      </div>
    </section>
  );
}
