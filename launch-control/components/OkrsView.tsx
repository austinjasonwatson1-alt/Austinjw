'use client';

import { useState } from 'react';
import { fmtDate } from '@/lib/dates';
import {
  DEFAULT_QUARTER,
  fmtKrValue,
  GATE_STATUS_LABEL,
  krLaunches,
  krProgress,
  krStatus,
  KR_STATUS_LABEL,
  lowerIsBetter,
  objectiveProgress,
  OKR_QUARTERS,
  okrsFor,
  pct,
  type KeyResult,
  type KrStatus,
  type LaunchInfo,
  teamKpis,
} from '@/lib/readiness';
import type { TrackerSnapshot } from '@/lib/tracker/types';
import TeamKpis from './TeamKpis';
import { cx } from './cx';
import { Details, SectionHead, STATE_TONE, Status, toneClass, type Tone } from './ui';

const KR_TONE: Record<KrStatus, Tone> = { on: 'ok', risk: 'risk', off: 'off' };

function Progress({ percent, status, label }: { percent: number; status: KrStatus; label: string }) {
  return (
    <span className={cx('okrProg')}>
      <span className={cx('meter')} role="img" aria-label={`${label}: ${percent}%`}>
        <i className={cx(toneClass(KR_TONE[status]))} style={{ width: `${percent}%` }} />
      </span>
      <b className={cx('num')}>{percent}%</b>
      <Status tone={KR_TONE[status]}>{KR_STATUS_LABEL[status]}</Status>
    </span>
  );
}

function KrCard({
  kr,
  n,
  infos,
  live,
  onSelectLaunch,
}: {
  kr: KeyResult;
  n: number;
  infos: LaunchInfo[];
  live: boolean;
  onSelectLaunch: (id: string) => void;
}) {
  const percent = pct(krProgress(kr));
  const status = krStatus(percent);
  const rows = krLaunches(kr, infos);
  return (
    <li className={cx('card', 'kr')}>
      <small>
        Key result {n} · {kr.owner}
      </small>
      <h3>{kr.name}</h3>
      <p className={cx('krNow')}>
        <b className={cx('num')}>{fmtKrValue(kr, kr.current)}</b> now, target {fmtKrValue(kr, kr.target)}
        {kr.targetNote && <small> ({kr.targetNote})</small>}
      </p>
      <Progress percent={percent} status={status} label="Progress from baseline to target" />
      <Details label={`Show details and launches (${rows.length})`}>
        <p>
          Baseline {fmtKrValue(kr, kr.baseline)}. {percent}% of the way from baseline to target{lowerIsBetter(kr) ? '; lower is better' : ''}.
        </p>
        <p>{kr.how}</p>
        {rows.length ? (
          <ul className={cx('pickList')}>
            {rows.map((r) => (
              <li key={r.info.launch.id}>
                <button type="button" className={cx('pickRow')} onClick={() => onSelectLaunch(r.info.launch.id)}>
                  <span>
                    {r.info.launch.name}
                    <small>
                      {fmtDate(r.info.launch.launchDate)} · {r.line}
                    </small>
                  </span>
                  <Status tone={STATE_TONE[r.state]}>{GATE_STATUS_LABEL[r.state]}</Status>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={cx('empty')}>No upcoming launch has the gates that move this key result.</p>
        )}
        <small>Launches and gates from the Launches tab ({live ? 'live from Linear' : 'sample data'}).</small>
      </Details>
    </li>
  );
}

export default function OkrsView({
  infos,
  snap,
  live,
  onSelectLaunch,
}: {
  infos: LaunchInfo[];
  snap: Pick<TrackerSnapshot, 'issues' | 'asOf'>;
  live: boolean;
  onSelectLaunch: (id: string) => void;
}) {
  const [quarter, setQuarter] = useState<string>(DEFAULT_QUARTER);
  const okrs = okrsFor(quarter);
  const objPercent = okrs ? pct(objectiveProgress(okrs.krs)) : 0;
  const objStatus = krStatus(objPercent);

  return (
    <>
      <section className={cx('band')}>
        <div className={cx('wrap')}>
          <header className={cx('pageHead')}>
            <p className={cx('eyebrow')}>OKRs: from launch readiness to company goals · Sample data, rough first pass</p>
            <h1>{okrs ? `Servicing objective: ${objPercent}% to target` : `No OKRs drafted for ${quarter}`}</h1>
            {okrs && <Progress percent={objPercent} status={objStatus} label="Objective progress, the average of its key results" />}
            <p className={cx('lede')}>
              {okrs
                ? `Company goal: ${okrs.goal}. Objective for ${okrs.quarter}: ${okrs.objective}.`
                : `This first pass only covers ${DEFAULT_QUARTER}.`}
            </p>
            <div className={cx('headTools')}>
              <span id="okr-quarter" className={cx('eyebrow')}>
                Quarter
              </span>
              <span className={cx('toggle')} role="group" aria-labelledby="okr-quarter">
                {OKR_QUARTERS.map((q) => (
                  <button key={q} type="button" aria-pressed={quarter === q} onClick={() => setQuarter(q)}>
                    {q}
                  </button>
                ))}
              </span>
            </div>
          </header>

          {okrs && (
            <section className={cx('sec')} aria-labelledby="krs-h">
              <SectionHead
                id="krs-h"
                title="Key results"
                line="The objective's progress is the average of these. Each shows how far it has moved from baseline to target. On track at 60%+, at risk at 30 to 59%, off track below 30%."
              />
              <ul className={cx('cards2', 'krs')} aria-label="Key results">
                {okrs.krs.map((kr, i) => (
                  <KrCard key={kr.id} kr={kr} n={i + 1} infos={infos} live={live} onSelectLaunch={onSelectLaunch} />
                ))}
              </ul>
            </section>
          )}

          <TeamKpis teams={teamKpis(snap)} />
        </div>
      </section>
    </>
  );
}
