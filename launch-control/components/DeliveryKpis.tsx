'use client';

import type { DeliveryKpi } from '@/lib/readiness';
import { cx } from './cx';
import { Details, Status, type Tone } from './ui';

const TONE: Record<DeliveryKpi['tone'], Tone> = { ok: 'ok', hot: 'risk', '': 'idle' };
const LABEL: Record<DeliveryKpi['tone'], string> = { ok: 'On target', hot: 'Below target', '': 'No data yet' };

/** Product delivery KPIs as of today. A snapshot: trends need stored history. */
export default function DeliveryKpis({ kpis }: { kpis: DeliveryKpi[] }) {
  return (
    <>
      <div className={cx('cards4')}>
        {kpis.map((k) => (
          <div key={k.key} className={cx('card', 'stat')}>
            <span className={cx('statLabel')}>{k.label.replace('go/no-go', 'go/no\u2011go')}</span>
            <b className={cx('statValue')}>{k.value}</b>
            <span className={cx('statFoot')}>
              <Status tone={TONE[k.tone]}>{LABEL[k.tone]}</Status>
              <small>{k.target}</small>
            </span>
          </div>
        ))}
      </div>
      <Details>
        <ul className={cx('plainList')}>
          {kpis.map((k) => (
            <li key={k.key}>
              <b>{k.label}:</b> {k.detail}.
            </li>
          ))}
        </ul>
        <p>
          These move as tickets change. Trends need stored history, which this version doesn&apos;t keep yet. Targets are examples to
          agree with each team.
        </p>
      </Details>
    </>
  );
}
