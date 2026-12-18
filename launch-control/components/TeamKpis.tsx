'use client';

import { fmtKpi, kpiStatus, KPI_STATUS_LABEL, type KpiStatus, type TeamKpi, type TeamKpis as Teams } from '@/lib/readiness';
import { cx } from './cx';

const STATUS_CLASS: Record<KpiStatus, string> = { on: 'krOn', near: 'krRisk', off: 'krOff' };
const W = 96;
const H = 32;

/** Six-week trend as a small line, with the target as a dashed line on the same scale. */
function Spark({ k }: { k: TeamKpi }) {
  const vals = [...k.trend, k.target];
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const y = (v: number) => (hi === lo ? H / 2 : 3 + (1 - (v - lo) / (hi - lo)) * (H - 6));
  const x = (n: number) => 3 + (n * (W - 6)) / (k.trend.length - 1);
  const pts = k.trend.map((v, n) => `${x(n).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = k.trend.length - 1;
  return (
    <svg
      className={cx('spark')}
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      role="img"
      aria-label={`Last 6 weeks: ${k.trend.map((v) => fmtKpi(k, v)).join(', ')}. Target ${fmtKpi(k, k.target)}.`}
    >
      <line x1="0" x2={W} y1={y(k.target)} y2={y(k.target)} className={cx('sparkTarget')} />
      <polyline points={pts} fill="none" stroke="var(--c)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last)} cy={y(k.trend[last])} r="3" fill="var(--c)" />
    </svg>
  );
}

export default function TeamKpis({ teams }: { teams: Teams[] }) {
  return (
    <section className={cx('okrKpis')} aria-labelledby="team-kpis">
      <div className={cx('okrKpiHead')}>
        <span className={cx('okrSample')}>Sample data</span>
        <h2 id="team-kpis">Team KPIs: weekly health</h2>
        <p className={cx('intro')}>OKRs drive change each quarter. KPIs track team health every week.</p>
      </div>
      <div className={cx('kpiTeams')}>
        {teams.map((t) => (
          <div key={t.team} className={cx('panel', 'kpiTeam')}>
            <h3>{t.team}</h3>
            <ul>
              {t.kpis.map((k) => {
                const s = kpiStatus(k);
                const now = k.trend[k.trend.length - 1];
                return (
                  <li key={k.id} className={cx(STATUS_CLASS[s])}>
                    <div className={cx('kpiName')}>
                      <span>{k.name}</span>
                      <span className={cx('kpiKind', k.kind === 'Leading' && 'lead')}>{k.kind}</span>
                    </div>
                    <div className={cx('kpiRow')}>
                      <span className={cx('kpiNow')}>
                        <span className={cx('kpiVal')}>
                          <b>{fmtKpi(k, now)}</b>
                          <span className={cx('statePill')}>{KPI_STATUS_LABEL[s]}</span>
                        </span>
                        <small>
                          target {k.lowerIsBetter ? '≤' : '≥'} {fmtKpi(k, k.target)}
                          {k.fromTracker ? ' · this week from the board' : ''}
                        </small>
                      </span>
                      <Spark k={k} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <p className={cx('how', 'okrLegend')}>
        Leading KPIs move first and predict the lagging ones. Status compares this week with the target: on target, near (within
        20%), or off. The dashed line in each trend is the target.
      </p>
    </section>
  );
}
