import type { GateKey } from '../tracker/types';
import { GATE_STATUS_LABEL, type GateState, type LaunchInfo } from './gates';

/**
 * OKRs tab: a rough, sample-data sketch of how launch readiness could ladder up to a company goal
 * through a Servicing objective. Not a claim about any real company's goals.
 */

export type KrStatus = 'on' | 'risk' | 'off';
export const KR_STATUS_LABEL: Record<KrStatus, string> = { on: 'On track', risk: 'At risk', off: 'Off track' };

export interface KeyResult {
  id: string;
  name: string;
  unit: 'percent' | 'days' | 'tickets';
  baseline: number;
  target: number;
  current: number;
  /** Extra words after the target, e.g. "25% fewer". */
  targetNote?: string;
  owner: 'Support' | 'Servicing' | 'Product Ops';
  /** Readiness gates that move this key result. Empty means every gate. */
  gates: GateKey[];
  /** One line on how launches move it. */
  how: string;
}

export interface OkrSet {
  quarter: string;
  goal: string;
  objective: string;
  krs: KeyResult[];
}

export const OKR_QUARTERS = ['Q4 2026', 'Q1 2027', 'Q2 2027'] as const;
export const DEFAULT_QUARTER = 'Q1 2027';

/** Sample data only. Only Q1 2027 has a sketch; the other quarters show an empty state. */
export const SAMPLE_OKRS: OkrSet[] = [
  {
    quarter: 'Q1 2027',
    goal: 'Grow revenue from existing customers',
    objective: 'Every launch lands ready for customers',
    krs: [
      {
        id: 'kr1',
        name: 'Launches that pass every readiness gate before GA',
        unit: 'percent',
        baseline: 55,
        target: 90,
        current: 72,
        owner: 'Product Ops',
        gates: [],
        how: 'Every gate counts: a launch passes when all of its gates are ready before go/no-go.',
      },
      {
        id: 'kr2',
        name: 'Days from launch to support-ready (docs and training done)',
        unit: 'days',
        baseline: 14,
        target: 3,
        current: 8,
        owner: 'Servicing',
        gates: ['docs', 'support', 'field'],
        how: 'The docs, support runbook and Field ready gates are what make a launch support-ready. Early docs notice helps most.',
      },
      {
        id: 'kr3',
        name: 'Launch-related support tickets in the first 30 days',
        unit: 'tickets',
        baseline: 120,
        target: 90,
        targetNote: '25% fewer',
        current: 104,
        owner: 'Support',
        gates: ['qa', 'support'],
        how: 'QA sign-off catches regressions before customers do; the support runbook answers the rest on first contact.',
      },
      {
        id: 'kr4',
        name: 'Adoption at 30 days among target customers',
        unit: 'percent',
        baseline: 35,
        target: 60,
        current: 44,
        owner: 'Product Ops',
        gates: ['enable', 'comms', 'field'],
        how: 'Sales enablement, customer comms and Field ready are the gates that get a launch in front of the customers it was built for.',
      },
    ],
  },
];

export const okrsFor = (quarter: string): OkrSet | undefined => SAMPLE_OKRS.find((o) => o.quarter === quarter);

/**
 * How far `current` has moved from `baseline` toward `target`, 0 to 1. Works for lower-is-better
 * metrics too (target below baseline): the sign of the move and of the gap cancel out.
 */
export function krProgress(kr: Pick<KeyResult, 'baseline' | 'target' | 'current'>): number {
  const gap = kr.target - kr.baseline;
  if (gap === 0) return kr.current === kr.target ? 1 : 0;
  return Math.min(1, Math.max(0, (kr.current - kr.baseline) / gap));
}

export const lowerIsBetter = (kr: Pick<KeyResult, 'baseline' | 'target'>) => kr.target < kr.baseline;

/** Whole-number percent, used for both the label and the status so they never disagree. */
export const pct = (p: number) => Math.round(p * 100);

/** On track at 60%+, At risk at 30 to 59%, Off track below 30%. */
export function krStatus(percent: number): KrStatus {
  if (percent >= 60) return 'on';
  if (percent >= 30) return 'risk';
  return 'off';
}

/** The objective's progress: the average of its key results (0 to 1). */
export const objectiveProgress = (krs: KeyResult[]): number =>
  krs.length ? krs.reduce((a, kr) => a + krProgress(kr), 0) / krs.length : 0;

export function fmtKrValue(kr: Pick<KeyResult, 'unit'>, v: number): string {
  if (kr.unit === 'percent') return `${v}%`;
  if (kr.unit === 'days') return `${v} day${v === 1 ? '' : 's'}`;
  return `${v}`;
}

export interface KrLaunch {
  info: LaunchInfo;
  /** The launch's state for this key result: the worst of the gates that move it. */
  state: GateState;
  line: string;
}

const WORST: GateState[] = ['risk', 'prog', 'ready'];

/**
 * Upcoming launches in the tracker that move a key result, soonest first. A launch counts when it
 * has at least one of the key result's gates (Tier 3 launches have no enablement or comms gate).
 */
export function krLaunches(kr: Pick<KeyResult, 'gates'>, infos: LaunchInfo[]): KrLaunch[] {
  return infos
    .filter((x) => x.daysOut >= 0)
    .sort((a, b) => a.daysOut - b.daysOut)
    .flatMap((info): KrLaunch[] => {
      if (!kr.gates.length) {
        const line = `${info.ready} of ${info.n} gates ready${info.risk ? ` · ${info.risk} at risk` : ''}`;
        return [{ info, state: info.state, line }];
      }
      const gs = info.gates.filter((g) => kr.gates.includes(g.gate.key));
      if (!gs.length) return [];
      const state = WORST.find((s) => gs.some((g) => g.state === s)) ?? 'ready';
      const line = gs.map((g) => `${g.gate.name}: ${GATE_STATUS_LABEL[g.state]}`).join(' · ');
      return [{ info, state, line }];
    });
}
