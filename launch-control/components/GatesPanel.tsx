'use client';

import { fmtDate } from '@/lib/dates';
import { daysSinceUpdate, docsNotice, isOverdue, openDays, STALE_DAYS, STATUS_LABEL, type LaunchInfo, type RiskAlert } from '@/lib/readiness';
import { fieldStats, share } from '@/lib/readiness/field';
import type { Issue } from '@/lib/tracker/types';
import { cx } from './cx';
import ReviewList, { type Outcome } from './ReviewList';

const PILL: Partial<Record<Issue['status'], string>> = { done: 'sD', blocked: 'sX' };

function IssueRow({ i, asOf, onCycle, limitDays }: { i: Issue; asOf: string; onCycle?: (id: string) => void; limitDays?: number }) {
  const age = openDays(i, asOf);
  const over = limitDays != null && i.status !== 'done' && age > limitDays;
  const upd = daysSinceUpdate(i, asOf);
  return (
    <li>
      <code>
        {i.url ? (
          <a className={cx('idlink')} href={i.url} target="_blank" rel="noopener noreferrer">
            {i.id}
          </a>
        ) : (
          i.id
        )}
      </code>
      <span className={cx('it')}>
        {i.title}
        <small>
          {i.owner ? i.owner : <span className={cx('bad')}>No owner</span>}
          {' · '}
          {i.due == null ? (
            <span className={cx('bad')}>No due date</span>
          ) : isOverdue(i, asOf) ? (
            <span className={cx('bad')}>Overdue, was due {fmtDate(i.due)}</span>
          ) : (
            `Due ${fmtDate(i.due)}`
          )}
          {over && (
            <>
              {' · '}
              <span className={cx('amberText')}>
                Open {age} days, over the {limitDays}-day limit
              </span>
            </>
          )}
          {i.status !== 'done' && upd >= STALE_DAYS && (
            <>
              {' · '}
              <span className={cx('bad')}>No update in {upd} days</span>
            </>
          )}
        </small>
      </span>
      {onCycle ? (
        <button
          type="button"
          className={cx('st', PILL[i.status])}
          aria-label={`${i.id} status ${STATUS_LABEL[i.status]}, tap to change`}
          onClick={() => onCycle(i.id)}
        >
          {STATUS_LABEL[i.status]}
        </button>
      ) : (
        <span className={cx('st', 'ro', PILL[i.status])} aria-label={`${i.id} status ${STATUS_LABEL[i.status]}`}>
          {STATUS_LABEL[i.status]}
        </span>
      )}
    </li>
  );
}

export interface AlertProps {
  alerts: RiskAlert[];
  noTicketGates: string[];
  /** True when alerts post to Linear; false when they're only logged (demo data). */
  live: boolean;
  send: (ids: string[]) => Promise<Outcome>;
}

function RiskAlerts({ a, launchId }: { a: AlertProps; launchId: string }) {
  const n = a.noTicketGates.length;
  return (
    <div className={cx('alertbox')} data-tour="alerts">
      <h3>Risk alerts</h3>
      <ReviewList
        key={launchId}
        items={a.alerts.map((x) => ({ id: x.id, title: x.summary, detail: x.message }))}
        label="Proposed risk alerts"
        openLabel={(k) => `Review ${k} alert${k > 1 ? 's' : ''} to owners`}
        emptyLabel="No owners to alert"
        confirmLabel={(k) => (a.live ? `Send ${k} to Linear` : `Send ${k} alert${k > 1 ? 's' : ''}`)}
        busyLabel="Sending…"
        note={
          (a.live
            ? 'Each alert is posted as a comment on its ticket in Linear, so the owner is notified. Nothing is sent until you confirm.'
            : 'Sample data: alerts are logged, not sent. On live data they post as comments on each ticket.') +
          (n ? ` ${n} at-risk gate${n > 1 ? 's have' : ' has'} no ticket to alert on: someone has to create ${n > 1 ? 'them' : 'it'}.` : '')
        }
        onConfirm={a.send}
      />
    </div>
  );
}

export default function GatesPanel({
  info,
  asOf,
  onCycle,
  alerts,
  onEarlyAccess,
  triggerNote,
}: {
  info: LaunchInfo;
  asOf: string;
  /** Omit to show statuses read-only (live Linear data). */
  onCycle?: (id: string) => void;
  /** Shown when the launch has at-risk gates. */
  alerts?: AlertProps;
  /** Marks the launch as in early access, which triggers the docs and Servicing drafts. */
  onEarlyAccess?: () => void;
  /** One line after a trigger fired, e.g. "Drafted docs outline + heads-up". */
  triggerNote?: string;
}) {
  const L = info.launch;
  const notice = docsNotice(L, asOf);
  return (
    <div className={cx('panel')} id="gates" data-tour="gates">
      <div className={cx('lhead')}>
        <div>
          <h2>
            {L.name} · {L.milestone}
          </h2>
          {L.summary && <p className={cx('about')}>{L.summary}</p>}
          <small>
            Tier {L.tier} · launches {fmtDate(L.launchDate)} · go/no-go {fmtDate(info.goNoGo)} · PM {L.pm ?? 'unassigned'}
          </small>
          <p className={cx('noticeRow')}>
            <span className={cx('noticeTag', notice.amber && 'amber')}>
              {notice.amber && '⚑ '}
              {notice.label}
            </span>
            {L.earlyAccess ? (
              <span className={cx('eaTag')}>Early access</span>
            ) : (
              onEarlyAccess && (
                <button type="button" className={cx('refresh')} onClick={onEarlyAccess}>
                  Mark early access
                </button>
              )
            )}
          </p>
        </div>
        <small>
          {info.n} gates: {info.ready} ready · {info.n - info.ready - info.risk} in progress · {info.risk} at risk
        </small>
      </div>
      <div className={cx('meter')}>
        <i style={{ width: `${(info.ready / info.n) * 100}%` }} />
      </div>
      <p className={cx('tryit')}>
        {onCycle
          ? 'Try it: click a status on any ticket to change it, and watch the gates, the calendar and the brief update.'
          : 'Live from Linear. To change a ticket, click its ID to open it in Linear, then press Refresh.'}
      </p>
      {triggerNote && (
        <p className={cx('trigNote')} role="status">
          {triggerNote}
        </p>
      )}
      {alerts && <RiskAlerts a={alerts} launchId={L.id} />}
      <div>
        {info.gates.map((g) => (
          <details
            key={`${L.id}-${g.gate.key}`}
            className={cx('gate', g.state)}
            // Focus on what needs action: open the at-risk gates; if none, open what's in progress.
            open={info.risk ? g.state === 'risk' : g.state === 'prog'}
          >
            <summary>
              <span className={cx('dot')} />
              <span className={cx('gn')}>{g.gate.name}</span>
              <span className={cx('gw')}>
                {g.overLimit && <span className={cx('overTag')}>Over time limit</span>}
                {g.why}
              </span>
              <span className={cx('gc')}>{g.gate.kind === 'field' ? 'brief' : `${g.done}/${g.issues.length}`}</span>
            </summary>
            <div className={cx('sopLine')}>
              <span>
                <b>Owner</b> {g.gate.owner}
              </span>
              {g.gate.kind === 'field' ? (
                <span>
                  <b>Measured by</b> who opened the field brief, not tickets
                </span>
              ) : (
                <span className={g.overLimit ? cx('amberText') : undefined}>
                  <b>Limit</b> {g.gate.limitDays} days per ticket
                  {g.overLimit && ` · over: ${g.overIssues.map((i) => i.id).join(', ')}`}
                </span>
              )}
              <details className={cx('sopHow')}>
                <summary>How to complete</summary>
                <p>{g.gate.sop}</p>
              </details>
            </div>
            {g.gate.kind === 'field' ? (
              <p className={cx('fieldGateNote')}>
                {(fieldStats(L) ?? []).map((t) => `${t.team} ${t.opened} of ${t.people} opened (${share(t.opened, t.people)}%)`).join(' · ') ||
                  'No field brief sent yet.'}{' '}
                <a
                  href="#field"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById('field')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                >
                  Open field readiness
                </a>
              </p>
            ) : g.issues.length ? (
              <ul>
                {g.issues.map((i) => (
                  <IssueRow key={i.id} i={i} asOf={asOf} onCycle={onCycle} limitDays={g.gate.limitDays} />
                ))}
              </ul>
            ) : (
              <p className={cx('none')}>No ticket exists for this gate. Someone has to create and own it.</p>
            )}
          </details>
        ))}
      </div>
      {info.risk > 0 && info.gates.some((g) => g.state === 'prog') && (
        <p className={cx('collapsedNote')}>Gates in progress are collapsed so the risks stand out. Open any gate to see its tickets.</p>
      )}
      <p className={cx('how')}>
        A gate is a checkpoint a launch must pass before go/no-go. It is at risk if a ticket is blocked, overdue or due after
        go/no-go, or if nobody has filed a ticket for it. Bigger launches have more gates: Tier 1 has 11, Tier 2 has 8, Tier 3 has 4.
        Field ready is the one gate measured without tickets: it passes when 80%+ of Sales and CS have opened the field brief.
      </p>
    </div>
  );
}
