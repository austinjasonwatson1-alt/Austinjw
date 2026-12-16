'use client';

import { addDays, fmtDate } from '@/lib/dates';
import { docsNotice, STATE_LABEL, type BoardSummary } from '@/lib/readiness';
import { cx } from './cx';

/** Days shown on the calendar axis. Launches further out are pinned to the right edge. */
const AXIS_DAYS = 35;
const TICKS = [0, 7, 14, 21, 28, 35];

export default function Calendar({
  summary,
  asOf,
  selected,
  onSelect,
}: {
  summary: BoardSummary;
  asOf: string;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const rows = summary.infos.slice().sort((a, b) => a.daysOut - b.daysOut);
  return (
    <>
      <div className={cx('cal')} data-tour="calendar">
        <div className={cx('axis')} aria-hidden="true">
          <span />
          <div className={cx('ticks')}>
            {TICKS.map((d) => (
              <span key={d} style={{ left: `${(d / AXIS_DAYS) * 100}%` }}>
                {d ? fmtDate(addDays(asOf, d)) : 'Today'}
              </span>
            ))}
          </div>
          <span />
        </div>
        <div role="list" aria-label="Launch calendar">
        {rows.map((x) => {
          const L = x.launch;
          const on = L.id === selected;
          const w = (Math.min(Math.max(x.daysOut, 0), AXIS_DAYS) / AXIS_DAYS) * 100;
          const gng = x.daysOut - 2 > 0 && x.daysOut <= AXIS_DAYS ? ((x.daysOut - 2) / AXIS_DAYS) * 100 : null;
          return (
            <div key={L.id} role="listitem">
            <button
              type="button"
              className={cx('row', on && 'on')}
              aria-pressed={on}
              onClick={() => onSelect(L.id)}
            >
              <span className={cx('nm')}>
                <b>{L.name}</b>
                <small>
                  {L.milestone} · Tier {L.tier}
                </small>
              </span>
              <span className={cx('trk')}>
                <span className={cx('bar')} style={{ width: `${w}%` }}>
                  {x.gates.map((g) => (
                    <i key={g.gate.key} className={cx('seg', g.state)} title={`${g.gate.name}: ${g.why}`} />
                  ))}
                </span>
                <span className={cx('mk', x.state)} style={{ left: `${w}%` }} />
                {gng != null && <span className={cx('gng')} style={{ left: `${gng}%` }} title={`Go/no-go ${fmtDate(x.goNoGo)}`} />}
              </span>
              <span className={cx('dt')}>
                {fmtDate(L.launchDate)}
                <small className={cx(x.state)}>{STATE_LABEL[x.state]}</small>
                {(() => {
                  const n = docsNotice(L, asOf);
                  return (
                    <small className={n.amber ? cx('amberText') : cx('dnote')} title={n.label}>
                      {n.amber && '⚑ '}
                      {n.label.replace('Docs notice: ', 'Docs: ').replace(' before launch', ' notice')}
                    </small>
                  );
                })()}
              </span>
            </button>
            </div>
          );
        })}
        </div>
      </div>
      <div className={cx('legend')}>
        <span className={cx('ready')}>
          <i />
          Gate ready
        </span>
        <span className={cx('prog')}>
          <i />
          In progress
        </span>
        <span className={cx('risk')}>
          <i />
          At risk or missing
        </span>
        <span>
          <i className={cx('gngKey')} />
          Go/no-go
        </span>
        <span>
          Each bar runs from today to the launch date and is built from that launch&apos;s gates. Tier 1 launches are the
          biggest and have the most gates. Click a launch to inspect it.
        </span>
      </div>
    </>
  );
}
