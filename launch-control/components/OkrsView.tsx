'use client';

import { useEffect, useRef, useState } from 'react';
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

const STATUS_CLASS: Record<KrStatus, string> = { on: 'krOn', risk: 'krRisk', off: 'krOff' };

function Progress({ percent, status, label }: { percent: number; status: KrStatus; label: string }) {
  return (
    <span className={cx('okrProg', STATUS_CLASS[status])}>
      <span className={cx('meter', 'okrMeter')} role="img" aria-label={`${label}: ${percent}%`}>
        <i style={{ width: `${percent}%` }} />
      </span>
      <span className={cx('okrPct')}>{percent}%</span>
      <span className={cx('statePill')}>{KR_STATUS_LABEL[status]}</span>
    </span>
  );
}

function KrCard({
  kr,
  n,
  infos,
  live,
  open,
  onToggle,
  onSelectLaunch,
}: {
  kr: KeyResult;
  n: number;
  infos: LaunchInfo[];
  live: boolean;
  open: boolean;
  onToggle: () => void;
  onSelectLaunch: (id: string) => void;
}) {
  const percent = pct(krProgress(kr));
  const status = krStatus(percent);
  const rows = krLaunches(kr, infos);
  const panelId = `kr-${kr.id}-launches`;
  return (
    <li className={cx('kr', 'panel', open && 'krOpen')}>
      <button type="button" className={cx('krHead')} aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
        <span className={cx('okrKind')}>
          Key result {n} · {kr.owner}
        </span>
        <span className={cx('krName')}>{kr.name}</span>
        <span className={cx('krStats')}>
          <span>
            <small>Baseline</small>
            {fmtKrValue(kr, kr.baseline)}
          </span>
          <span>
            <small>Current</small>
            <b>{fmtKrValue(kr, kr.current)}</b>
          </span>
          <span>
            <small>Target</small>
            {fmtKrValue(kr, kr.target)}
            {kr.targetNote && <small className={cx('krNote')}>{kr.targetNote}</small>}
          </span>
          <span>
            <small>Owner</small>
            {kr.owner}
          </span>
        </span>
        <Progress percent={percent} status={status} label="Progress from baseline to target" />
        <span className={cx('krFoot')}>
          {percent}% of the way from baseline to target{lowerIsBetter(kr) ? ' · lower is better' : ''}
          <span className={cx('krMore')}>
            {open ? 'Hide launches' : `Launches moving it (${rows.length})`}
          </span>
        </span>
      </button>
      {open && (
        <div id={panelId} className={cx('krBody')}>
          <p>{kr.how}</p>
          {rows.length ? (
            <ul>
              {rows.map((r) => (
                <li key={r.info.launch.id}>
                  <button type="button" className={cx('weekRow')} onClick={() => onSelectLaunch(r.info.launch.id)}>
                    <span>
                      <strong>{r.info.launch.name}</strong>
                      <small>
                        {fmtDate(r.info.launch.launchDate)} · {r.info.launch.milestone} · Tier {r.info.launch.tier}
                      </small>
                      <small>{r.line}</small>
                    </span>
                    <span className={cx('statePill', r.state)}>{GATE_STATUS_LABEL[r.state]}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={cx('how')}>No upcoming launch has the gates that move this key result.</p>
          )}
          <small className={cx('krSrc')}>
            Launches and gates from the readiness board ({live ? 'live from Linear' : 'sample data'}). Click one to open it.
          </small>
        </div>
      )}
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
  const [open, setOpen] = useState<Set<string>>(new Set());
  const okrs = okrsFor(quarter);
  // End the ladder line at the last key result's connector, however tall the open cards are.
  const krList = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const ul = krList.current;
    if (!ul) return;
    const fit = () => {
      const last = ul.lastElementChild as HTMLElement | null;
      if (last) ul.style.setProperty('--rail', `${last.offsetTop + 31}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    for (const li of Array.from(ul.children)) ro.observe(li);
    ro.observe(ul);
    return () => ro.disconnect();
  }, [okrs]);
  const objPercent = okrs ? pct(objectiveProgress(okrs.krs)) : 0;
  const objStatus = krStatus(objPercent);
  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section className={cx('band')}>
      <div className={cx('wrap')}>
        <div className={cx('okrTop')}>
          <div>
            <span className={cx('okrSample')}>Sample data · rough first pass</span>
            <h1 className={cx('okrTitle')}>OKRs: from launch readiness to company goals</h1>
            <p className={cx('intro')}>
              How launch readiness work could ladder up to company goals. The real OKRs would be built with the team.
            </p>
          </div>
          <div className={cx('okrQuarter')}>
            <span id="okr-quarter">Quarter</span>
            <span className={cx('toggle')} role="group" aria-labelledby="okr-quarter">
              {OKR_QUARTERS.map((q) => (
                <button key={q} type="button" aria-pressed={quarter === q} onClick={() => setQuarter(q)}>
                  {q}
                </button>
              ))}
            </span>
          </div>
        </div>

        {okrs ? (
          <div className={cx('okrTree')}>
            <div className={cx('panel', 'okrNode', 'okrGoal')}>
              <span className={cx('okrKind')}>Company goal</span>
              <h2>{okrs.goal}</h2>
              <Progress percent={objPercent} status={objStatus} label="Progress through the Servicing objective" />
              <small className={cx('okrSub')}>Progress shown through the Servicing objective below</small>
            </div>
            <div className={cx('okrStem')} aria-hidden="true" />
            <div className={cx('panel', 'okrNode')}>
              <span className={cx('okrKind')}>Servicing objective · {okrs.quarter}</span>
              <h2>{okrs.objective}</h2>
              <Progress percent={objPercent} status={objStatus} label="Objective progress" />
              <small className={cx('okrSub')}>Average of its {okrs.krs.length} key results</small>
            </div>
            <div className={cx('okrStem')} aria-hidden="true" />
            <ul className={cx('krs')} aria-label="Key results" ref={krList}>
              {okrs.krs.map((kr, i) => (
                <KrCard
                  key={kr.id}
                  kr={kr}
                  n={i + 1}
                  infos={infos}
                  live={live}
                  open={open.has(kr.id)}
                  onToggle={() => toggle(kr.id)}
                  onSelectLaunch={onSelectLaunch}
                />
              ))}
            </ul>
            <p className={cx('how', 'okrLegend')}>
              Progress is how far the current value has moved from baseline toward target. On track at 60% or more, at
              risk at 30 to 59%, off track below 30%. Owners are teams, not people.
            </p>
          </div>
        ) : (
          <div className={cx('panel', 'okrEmpty')}>
            <h2>No OKRs drafted for {quarter}</h2>
            <p className={cx('intro')}>This first pass only covers {DEFAULT_QUARTER}.</p>
            <button type="button" className={cx('ghost')} onClick={() => setQuarter(DEFAULT_QUARTER)}>
              Show {DEFAULT_QUARTER}
            </button>
          </div>
        )}
        <TeamKpis teams={teamKpis(snap)} />
      </div>
    </section>
  );
}
