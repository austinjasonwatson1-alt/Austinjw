'use client';

import { useEffect, useRef, useState } from 'react';
import BriefText from './BriefText';
import { cx } from './cx';
import { Status } from './ui';

export type DraftKind = 'docs' | 'heads' | 'catchup' | 'docsUpdate' | 'field';
export const DRAFT_KIND_LABEL: Record<DraftKind, string> = {
  docs: 'Docs outline (source pack)',
  heads: 'Servicing heads-up',
  catchup: 'Catch-up note for Servicing',
  docsUpdate: 'Docs update',
  field: 'Field brief',
};

export interface Draft {
  id: string;
  kind: DraftKind;
  launchId?: string;
  title: string;
  text: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'discarded';
  /** How it was written: Claude or the template. */
  source: 'ai' | 'template';
  note?: string;
}

/** A draft: always labelled as needing PM approval. Text renders as text nodes, never HTML. */
export default function DraftCard({
  draft,
  onApprove,
  onDiscard,
  compact = false,
}: {
  draft: Draft;
  onApprove?: () => void;
  onDiscard?: () => void;
  compact?: boolean;
}) {
  const [copy, setCopy] = useState('Copy');
  const [open, setOpen] = useState(!compact);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = (t: string) => {
    setCopy(t);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopy('Copy'), 1500);
  };
  return (
    <div className={cx('draft')}>
      <div className={cx('draftHead')}>
        <span className={cx('draftLabel')}>
          <Status tone={draft.status === 'approved' ? 'ok' : 'idle'}>{draft.status === 'approved' ? 'Approved, not sent' : 'Draft: needs PM approval'}</Status>
        </span>
        <small>
          {DRAFT_KIND_LABEL[draft.kind]} · {draft.source === 'ai' ? 'written by Claude' : 'template'} · {draft.createdAt}
        </small>
      </div>
      <strong className={cx('draftTitle')}>{draft.title}</strong>
      {draft.note && <small className={cx('draftNote')}>{draft.note}</small>}
      {open ? (
        <div className={cx('out', 'draftBody')} tabIndex={0} role="region" aria-label={draft.title}>
          <BriefText text={draft.text} />
        </div>
      ) : (
        <button type="button" className={cx('linkish')} onClick={() => setOpen(true)}>
          Show draft
        </button>
      )}
      <div className={cx('btns')}>
        {onApprove && draft.status === 'pending' && (
          <button type="button" className={cx('go')} onClick={onApprove}>
            Approve
          </button>
        )}
        <button
          type="button"
          className={cx('ghost')}
          onClick={() =>
            navigator.clipboard?.writeText(draft.text).then(
              () => flash('Copied'),
              () => flash('Copy blocked here'),
            )
          }
        >
          {copy}
        </button>
        {onDiscard && draft.status === 'pending' && (
          <button type="button" className={cx('ghost')} onClick={onDiscard}>
            Discard
          </button>
        )}
      </div>
    </div>
  );
}
