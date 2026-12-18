'use client';

import { fmtKpi, kpiStatus, KPI_STATUS_LABEL, type KpiStatus, type TeamKpi, type TeamKpis as Teams } from '@/lib/readiness';
import { cx } from './cx';
import { Details, SectionHead, Status, toneClass, type Tone } from './ui';

const KPI_TONE: Record<KpiStatus, Tone> = { on: 'ok', near: 'risk', off: 'off' };
const W = 96;
const H = 32;

/** Six-week trend as a small line, with the target as a dashed line on the same scale. */
function Spark({ k, tone }: { k: TeamKpi; tone: Tone }) {
  const vals = [...k.trend, k.target];
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const y = (v: number) => (hi === lo ? H / 2 : 3 + (1 - (v - lo) / (hi - lo)) * (H - 6));
  const x = (n: number) => 3 + (n * (W - 6)) / (k.trend.length - 1);
  const pts = k.trend.map((v, n) => `${x(n).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = k.trend.length - 1;
  return (
    <svg
      className={cx('spark', toneClass(tone))}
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
    <section className={cx('sec')} aria-labelledby="team-kpis">
      <SectionHead
        id="team-kpis"
        title="Team KPIs: weekly health"
        line="OKRs drive change each quarter. KPIs track team health every week. Sample data."
      />
      <div className={cx('cards3')}>
        {teams.map((t) => (
          <div key={t.team} className={cx('card', 'kpiTeam')}>
            <h3>{t.team}</h3>
            <ul>
              {t.kpis.map((k) => {
                const s = kpiStatus(k);
                const now = k.trend[k.trend.length - 1];
                return (
                  <li key={k.id}>
                    <span className={cx('kpiName')}>
                      {k.name} <small>· {k.kind}</small>
                    </span>
                    <span className={cx('kpiRow')}>
                      <span className={cx('kpiNow')}>
                        <b className={cx('num')}>{fmtKpi(k, now)}</b>
                        <Status tone={KPI_TONE[s]}>{KPI_STATUS_LABEL[s]}</Status>
                        <small>
                          Target {k.lowerIsBetter ? '≤' : '≥'} {fmtKpi(k, k.target)}
                        </small>
                      </span>
                      <Spark k={k} tone={KPI_TONE[s]} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <Details label="How to read these">
        <p>
          Leading KPIs move first and predict the lagging ones. Status compares this week with the target: on target, near (within 20%),
          or off. Each line shows the last 6 weeks; the dashed line is the target. Overdue launch tickets this week come from the Launches tab.
        </p>
      </Details>
    </section>
  );
}
