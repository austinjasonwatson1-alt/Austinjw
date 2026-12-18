'use client';

import { addDays, fmtDate } from '@/lib/dates';
import { STATE_LABEL, type BoardSummary } from '@/lib/readiness';
import { cx } from './cx';
import { STATE_TONE, Status, toneClass } from './ui';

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
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const rows = summary.infos.slice().sort((a, b) => a.daysOut - b.daysOut);
  if (!rows.length) return <p className={cx('empty')}>No launches on the calendar yet. Switch to Sample data to explore.</p>;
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
                  aria-label={`${L.name}, ${L.milestone}, Tier ${L.tier}, launches ${fmtDate(L.launchDate)}, ${STATE_LABEL[x.state]}. Open launch.`}
                  onClick={() => onSelect(L.id)}
                >
                  <span className={cx('nm')}>
                    <b>{L.name}</b>
                    <small>
                      {L.milestone} · Tier {L.tier}
                    </small>
                  </span>
                  <span className={cx('trk')} aria-hidden="true">
                    <span className={cx('bar')} style={{ width: `${w}%` }}>
                      {x.gates.map((g) => (
                        <i key={g.gate.key} className={cx('seg', toneClass(STATE_TONE[g.state]))} title={`${g.gate.name}: ${g.why}`} />
                      ))}
                    </span>
                    {gng != null && <span className={cx('gng')} style={{ left: `${gng}%` }} title={`Go/no-go ${fmtDate(x.goNoGo)}`} />}
                  </span>
                  <span className={cx('dt')}>
                    <span className={cx('num')}>{fmtDate(L.launchDate)}</span>
                    <Status tone={STATE_TONE[x.state]}>{STATE_LABEL[x.state]}</Status>
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <p className={cx('legend')}>
        <Status tone="ok">Gate ready</Status>
        <Status tone="prog">In progress</Status>
        <Status tone="risk">At risk or missing</Status>
        <span>
          <i className={cx('gngKey')} aria-hidden="true" />
          Go/no-go review
        </span>
      </p>
    </>
  );
}
