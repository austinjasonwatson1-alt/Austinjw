'use client';

import { fmtDate } from '@/lib/dates';
import {
  daysSinceUpdate,
  docsNotice,
  GATE_STATUS_LABEL,
  isOverdue,
  openDays,
  STALE_DAYS,
  STATUS_LABEL,
  type GateInfo,
  type LaunchInfo,
  type RiskAlert,
} from '@/lib/readiness';
import { fieldStats, share } from '@/lib/readiness/field';
import type { Issue } from '@/lib/tracker/types';
import { cx } from './cx';
import ReviewList, { type Outcome } from './ReviewList';
import { STATE_TONE, Status, toneClass, useShowAll, type Tone } from './ui';

const ISSUE_TONE: Record<Issue['status'], Tone> = { backlog: 'idle', in_progress: 'prog', in_review: 'prog', done: 'ok', blocked: 'off' };
const SEVERITY: Record<GateInfo['state'], number> = { risk: 0, prog: 1, ready: 2 };

function IssueRow({ i, asOf, onCycle, limitDays }: { i: Issue; asOf: string; onCycle?: (id: string) => void; limitDays?: number }) {
  const age = openDays(i, asOf);
  const over = limitDays != null && i.status !== 'done' && age > limitDays;
  const upd = daysSinceUpdate(i, asOf);
  const flags = [
    !i.owner && 'No owner',
    i.due == null ? 'No due date' : isOverdue(i, asOf) ? `Overdue since ${fmtDate(i.due)}` : null,
    over && `Open ${age} days, over the ${limitDays}-day limit`,
    i.status !== 'done' && upd >= STALE_DAYS && `No update in ${upd} days`,
  ].filter(Boolean) as string[];
  const label = STATUS_LABEL[i.status];
  return (
    <li>
      <code>
        {i.url ? (
          <a href={i.url} target="_blank" rel="noopener noreferrer">
            {i.id}
          </a>
        ) : (
          i.id
        )}
      </code>
      <span className={cx('it')}>
        {i.title}
        <small>
          {i.owner ?? 'No owner'}
          {i.due != null && !isOverdue(i, asOf) && ` · due ${fmtDate(i.due)}`}
          {flags.filter((f) => f !== 'No owner').length > 0 && (
            <span className={cx('flag')}> · {flags.filter((f) => f !== 'No owner').join(' · ')}</span>
          )}
        </small>
      </span>
      {onCycle ? (
        <button type="button" className={cx('st')} aria-label={`${i.id} status ${label}, tap to change`} onClick={() => onCycle(i.id)}>
          <Status tone={ISSUE_TONE[i.status]}>{label}</Status>
        </button>
      ) : (
        <span className={cx('st', 'ro')} aria-label={`${i.id} status ${label}`}>
          <Status tone={ISSUE_TONE[i.status]}>{label}</Status>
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
      <h3>Tell the owners</h3>
      <ReviewList
        key={launchId}
        items={a.alerts.map((x) => ({ id: x.id, title: x.summary, detail: x.message }))}
        label="Proposed risk alerts"
        openLabel={(k) => `Review ${k} alert${k > 1 ? 's' : ''} to owners`}
        emptyLabel="No owners to alert"
        confirmLabel={(k) => (a.live ? `Send ${k} to Linear` : `Send ${k} alert${k > 1 ? 's' : ''}`)}
        busyLabel="Sending…"
        note={
          (a.live ? 'Each alert posts as a comment on its ticket. Nothing is sent until you confirm.' : 'Sample data: alerts are logged, not sent.') +
          (n ? ` ${n} at-risk gate${n > 1 ? 's have' : ' has'} no ticket yet, so someone has to create ${n > 1 ? 'them' : 'it'}.` : '')
        }
        onConfirm={a.send}
      />
    </div>
  );
}

function GateRow({ g, info, asOf, onCycle, onOpenField }: { g: GateInfo; info: LaunchInfo; asOf: string; onCycle?: (id: string) => void; onOpenField?: () => void }) {
  const field = g.gate.kind === 'field';
  return (
    <details className={cx('gate', toneClass(STATE_TONE[g.state]))} open={info.risk ? g.state === 'risk' : g.state === 'prog'}>
      <summary>
        <span className={cx('gn')}>{g.gate.name}</span>
        <span className={cx('gw')}>{g.why}</span>
        <Status tone={STATE_TONE[g.state]}>{GATE_STATUS_LABEL[g.state]}</Status>
      </summary>
      <div className={cx('gateBody')}>
        <p className={cx('sopLine')}>
          Owner: {g.gate.owner}
          {field ? ' · measured by who opened the field brief' : ` · limit ${g.gate.limitDays} days per ticket`}
          {g.overLimit && <span className={cx('flag')}> · over the limit: {g.overIssues.map((i) => i.id).join(', ')}</span>}
        </p>
        <details className={cx('sopHow')}>
          <summary>How to complete it</summary>
          <p>{g.gate.sop}</p>
        </details>
        {field ? (
          <p className={cx('sopLine')}>
            {(fieldStats(info.launch) ?? []).map((t) => `${t.team} ${share(t.opened, t.people)}% opened`).join(' · ') || 'No field brief sent yet.'}{' '}
            {onOpenField && (
              <button type="button" className={cx('linkish')} onClick={onOpenField}>
                Open field readiness
              </button>
            )}
          </p>
        ) : g.issues.length ? (
          <ul className={cx('issues')}>
            {g.issues.map((i) => (
              <IssueRow key={i.id} i={i} asOf={asOf} onCycle={onCycle} limitDays={g.gate.limitDays} />
            ))}
          </ul>
        ) : (
          <p className={cx('flag')}>No ticket yet. Someone needs to create and own one.</p>
        )}
      </div>
    </details>
  );
}

export default function GatesPanel({
  info,
  asOf,
  onCycle,
  alerts,
  onEarlyAccess,
  triggerNote,
  onOpenField,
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
  onOpenField?: () => void;
}) {
  const L = info.launch;
  const notice = docsNotice(L, asOf);
  const sorted = info.gates.slice().sort((a, b) => SEVERITY[a.state] - SEVERITY[b.state]);
  const [shown, more] = useShowAll(sorted, 5, 'gates');
  const prog = info.n - info.ready - info.risk;
  return (
    <div className={cx('card')} data-tour="gates">
      <div className={cx('gateSum')}>
        <span className={cx('meter')} role="img" aria-label={`${info.ready} of ${info.n} gates ready`}>
          <i className={cx('tOk')} style={{ width: `${(info.ready / info.n) * 100}%` }} />
          <i className={cx('tProg')} style={{ width: `${(prog / info.n) * 100}%` }} />
          <i className={cx('tRisk')} style={{ width: `${(info.risk / info.n) * 100}%` }} />
        </span>
        <span className={cx('gateCounts')}>
          <Status tone="risk">{info.risk} at risk</Status>
          <Status tone="prog">{prog} in progress</Status>
          <Status tone="ok">{info.ready} ready</Status>
        </span>
      </div>
      <p className={cx('metaRow')}>
        <span className={notice.amber ? cx('flag') : undefined}>{notice.label}</span>
        {L.earlyAccess ? (
          <span>In early access</span>
        ) : (
          onEarlyAccess && (
            <button type="button" className={cx('linkish')} onClick={onEarlyAccess}>
              Mark early access
            </button>
          )
        )}
      </p>
      {triggerNote && (
        <p className={cx('trigNote')} role="status">
          {triggerNote}
        </p>
      )}
      {alerts && <RiskAlerts a={alerts} launchId={L.id} />}
      <p className={cx('hint')}>
        {onCycle ? 'Try it: click a ticket’s status to change it. The gates, calendar and brief update.' : 'Live from Linear. Click a ticket ID to open it, then press Refresh.'}
      </p>
      <div className={cx('gates')}>
        {shown.map((g) => (
          <GateRow key={`${L.id}-${g.gate.key}`} g={g} info={info} asOf={asOf} onCycle={onCycle} onOpenField={onOpenField} />
        ))}
      </div>
      {more}
    </div>
  );
}
