'use client';

import { cx } from './cx';
import DraftCard, { type Draft } from './DraftCard';
import { Details, SectionHead } from './ui';

/** Field readiness: drafts made automatically by triggers, waiting for a PM. Nothing is sent from here. */
export default function ApprovalsView({
  drafts,
  onApprove,
  onDiscard,
}: {
  drafts: Draft[];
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
        line="Docs drafts, field briefs and Servicing heads-ups started by the automations above. Nothing is sent until a PM approves."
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
            Nothing waiting. Press <strong>Simulate: move … to Done</strong> above to watch a draft arrive.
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
      </div>
    </section>
  );
}
