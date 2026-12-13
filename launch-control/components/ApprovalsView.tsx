'use client';

import { AUTONOMY_ACTIONS, AUTONOMY_LEVELS } from '@/lib/readiness';
import { cx } from './cx';
import DraftCard, { type Draft } from './DraftCard';
import type { LogEntry } from './HygienePanel';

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
  const pending = drafts.filter((d) => d.status === 'pending');
  const approved = drafts.filter((d) => d.status === 'approved');
  return (
    <>
      <section className={cx('band')}>
        <div className={cx('wrap')}>
          <p className={cx('step')}>
            <b>1</b> Waiting for approval
          </p>
          <p className={cx('intro')}>
            Drafts are created automatically when a ticket moves to In review or a launch moves to early access, so Docs and
            Servicing hear earlier. Nothing is sent: a PM approves or discards each one.
          </p>
          <div className={cx('panel')}>
            <div className={cx('lhead')}>
              <div>
                <h2>Waiting for approval</h2>
                <small>
                  {pending.length} draft{pending.length === 1 ? '' : 's'} waiting · {approved.length} approved
                </small>
              </div>
            </div>
            {pending.length ? (
              pending.map((d) => <DraftCard key={d.id} draft={d} compact onApprove={() => onApprove(d.id)} onDiscard={() => onDiscard(d.id)} />)
            ) : (
              <p className={cx('how')}>
                Nothing waiting. Try it: on the Readiness board, move a ticket to <strong>In review</strong>, or mark a launch as
                in early access.
              </p>
            )}
            {approved.length > 0 && (
              <details className={cx('approvedList')}>
                <summary>Approved ({approved.length}) · ready to share, not sent</summary>
                {approved.map((d) => (
                  <DraftCard key={d.id} draft={d} compact />
                ))}
              </details>
            )}
          </div>
        </div>
      </section>

      <section className={cx('band', 'bandTight')}>
        <div className={cx('wrap', 'hyg')}>
          <div className={cx('panel')}>
            <h2>Trigger log</h2>
            <small>Every automatic draft, and what set it off</small>
            <ul className={cx('log')}>
              {triggers.length ? (
                triggers.map((t, n) => (
                  <li key={triggers.length - n}>
                    <time>{t.at}</time>
                    {t.text}
                  </li>
                ))
              ) : (
                <li>No triggers yet this session.</li>
              )}
            </ul>
          </div>
          <div className={cx('panel')}>
            <h2>AI autonomy levels</h2>
            <small>How much each automated step may do alone, judged by who sees it and whether it can be undone</small>
            <ol className={cx('levels')}>
              {AUTONOMY_LEVELS.map((l) => (
                <li key={l.level}>
                  <span className={cx('lvl', `lvl${l.level}`)}>L{l.level}</span>
                  <span>
                    <strong>{l.name}.</strong> {l.rule}
                  </span>
                </li>
              ))}
            </ol>
            <div className={cx('tablewrap')}>
              <table className={cx('tbl', 'tblFit')}>
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Level</th>
                    <th>Who sees it</th>
                    <th>If it&apos;s wrong</th>
                  </tr>
                </thead>
                <tbody>
                  {AUTONOMY_ACTIONS.map((a) => (
                    <tr key={a.action}>
                      <td>{a.action}</td>
                      <td>
                        <span className={cx('lvl', `lvl${a.level}`)}>L{a.level}</span>
                      </td>
                      <td>{a.audience}</td>
                      <td>{a.reversible}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
