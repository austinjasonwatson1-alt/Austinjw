import type { TrackerSnapshot } from '../tracker/types';
import { isOverdue } from './gates';

/**
 * Team KPIs on the OKRs tab: weekly health for Support, Servicing and Product Ops. OKRs drive
 * change each quarter; KPIs track team health every week. Sample data (six weeks, the last one is
 * this week), except "Gate items overdue", whose this-week value is counted from the tracker.
 */

export type KpiTeam = 'Support' | 'Servicing' | 'Product Ops';
export type KpiStatus = 'on' | 'near' | 'off';
export const KPI_STATUS_LABEL: Record<KpiStatus, string> = { on: 'On target', near: 'Near target', off: 'Off target' };

export interface TeamKpi {
  id: string;
  name: string;
  kind: 'Leading' | 'Lagging';
  unit: 'percent' | 'days' | 'hours' | 'count';
  target: number;
  lowerIsBetter: boolean;
  /** Six weekly values, oldest first; the last is this week. */
  trend: number[];
  /** True when this week's value is counted from the tracker rather than sample data. */
  fromTracker?: boolean;
}

export interface TeamKpis {
  team: KpiTeam;
  kpis: TeamKpi[];
}

/** Within 20% of target counts as near. */
export const NEAR_BAND = 0.2;

export function kpiStatus(k: Pick<TeamKpi, 'target' | 'lowerIsBetter' | 'trend'>): KpiStatus {
  const v = k.trend[k.trend.length - 1];
  if (k.lowerIsBetter ? v <= k.target : v >= k.target) return 'on';
  if (k.lowerIsBetter ? v <= k.target * (1 + NEAR_BAND) : v >= k.target * (1 - NEAR_BAND)) return 'near';
  return 'off';
}

export function fmtKpi(k: Pick<TeamKpi, 'unit'>, v: number): string {
  if (k.unit === 'percent') return `${v}%`;
  if (k.unit === 'days') return `${v} day${v === 1 ? '' : 's'}`;
  if (k.unit === 'hours') return `${v} h`;
  return `${v}`;
}

const SAMPLE: TeamKpis[] = [
  {
    team: 'Support',
    kpis: [
      { id: 'tickets', name: 'Tickets per launch in the first 30 days', kind: 'Lagging', unit: 'count', target: 20, lowerIsBetter: true, trend: [28, 27, 25, 24, 23, 22] },
      { id: 'docsBeforeGa', name: 'Launch docs published before GA', kind: 'Leading', unit: 'percent', target: 90, lowerIsBetter: false, trend: [74, 79, 83, 86, 90, 92] },
      { id: 'firstResponse', name: 'Median time to first response on launch tickets', kind: 'Lagging', unit: 'hours', target: 4, lowerIsBetter: true, trend: [5.1, 4.8, 4.4, 3.9, 3.5, 3.2] },
    ],
  },
  {
    team: 'Servicing',
    kpis: [
      { id: 'trained', name: 'Customer-facing teams trained before GA', kind: 'Leading', unit: 'percent', target: 85, lowerIsBetter: false, trend: [48, 51, 55, 58, 61, 64] },
      { id: 'supportReady', name: 'Days from launch to support-ready', kind: 'Lagging', unit: 'days', target: 3, lowerIsBetter: true, trend: [14, 12, 11, 10, 9, 8] },
      { id: 'enablementBrief', name: 'Launches with an enablement brief sent', kind: 'Leading', unit: 'percent', target: 90, lowerIsBetter: false, trend: [40, 50, 60, 60, 80, 80] },
    ],
  },
  {
    team: 'Product Ops',
    kpis: [
      { id: 'allGates', name: 'Launches passing every readiness gate', kind: 'Leading', unit: 'percent', target: 90, lowerIsBetter: false, trend: [55, 58, 63, 66, 70, 72] },
      { id: 'overdue', name: 'Gate items overdue', kind: 'Leading', unit: 'count', target: 2, lowerIsBetter: true, trend: [7, 6, 6, 5, 4, 2] },
      { id: 'adoption', name: '30-day adoption among target customers', kind: 'Lagging', unit: 'percent', target: 60, lowerIsBetter: false, trend: [35, 37, 38, 40, 41, 40] },
    ],
  },
];

/** The team KPIs, with this week's "Gate items overdue" counted from the tracker's open launch tickets. */
export function teamKpis(snap?: Pick<TrackerSnapshot, 'issues' | 'asOf'>): TeamKpis[] {
  if (!snap) return SAMPLE;
  const overdue = snap.issues.filter((i) => i.launchId && i.gate && isOverdue(i, snap.asOf)).length;
  return SAMPLE.map((t) => ({
    ...t,
    kpis: t.kpis.map((k) => (k.id === 'overdue' ? { ...k, trend: [...k.trend.slice(0, -1), overdue], fromTracker: true } : k)),
  }));
}
