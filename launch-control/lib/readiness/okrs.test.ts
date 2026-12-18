import { describe, expect, it } from 'vitest';
import { demoSnapshot } from '../tracker/demo';
import { boardSummary } from './summary';
import { DEFAULT_QUARTER, krLaunches, krProgress, krStatus, objectiveProgress, okrsFor, pct } from './okrs';

const okrs = okrsFor(DEFAULT_QUARTER)!;
const kr = (id: string) => okrs.krs.find((k) => k.id === id)!;

describe('OKR progress', () => {
  it('measures how far current has moved from baseline toward target', () => {
    expect(pct(krProgress(kr('kr1')))).toBe(49); // 55% → 72% of the way to 90%
    expect(pct(krProgress(kr('kr4')))).toBe(20); // 35% → 40% of the way to 60%
  });

  it('handles lower-is-better metrics', () => {
    expect(pct(krProgress(kr('kr2')))).toBe(55); // 14 days → 8, target 3
    expect(pct(krProgress(kr('kr3')))).toBe(80); // 120 tickets → 96, target 90
    expect(krProgress({ baseline: 14, target: 3, current: 16 })).toBe(0); // got worse
    expect(krProgress({ baseline: 14, target: 3, current: 2 })).toBe(1); // beat the target
    expect(krProgress({ baseline: 5, target: 5, current: 5 })).toBe(1);
  });

  it('uses 60% and 30% as the status thresholds', () => {
    expect([krStatus(60), krStatus(59), krStatus(30), krStatus(29)]).toEqual(['on', 'risk', 'risk', 'off']);
  });

  it('averages the key results for the objective', () => {
    expect(pct(objectiveProgress(okrs.krs))).toBe(51);
    expect(okrs.krs.map((k) => krStatus(pct(krProgress(k))))).toEqual(['risk', 'risk', 'on', 'off']);
    expect(objectiveProgress([])).toBe(0);
  });

  it('only has a sketch for Q1 2027', () => {
    expect(okrsFor('Q4 2026')).toBeUndefined();
  });
});

describe('krLaunches', () => {
  const { infos } = boardSummary(demoSnapshot('2026-12-16'));

  it('lists every upcoming launch for the "pass every gate" key result', () => {
    const rows = krLaunches(kr('kr1'), infos);
    expect(rows.map((r) => r.info.launch.id)).toEqual(['L4', 'L3', 'L1', 'L2', 'L5']);
    expect(rows.find((r) => r.info.launch.id === 'L1')?.line).toBe('3 of 11 gates ready · 3 at risk');
  });

  it('uses the gates that move the key result, worst state first', () => {
    const l1 = krLaunches(kr('kr2'), infos).find((r) => r.info.launch.id === 'L1')!;
    expect(l1.state).toBe('risk'); // the support runbook gate has no ticket
    expect(l1.line).toContain('Support runbook and training: At risk');
  });

  it('only shows the gates that move the key result (Tier 3 has Field ready but no enablement or comms gate)', () => {
    const l4 = krLaunches(kr('kr4'), infos).find((r) => r.info.launch.id === 'L4')!;
    expect(l4.line).toBe('Field ready: Ready');
    expect(krLaunches({ gates: ['enable'] }, infos).map((r) => r.info.launch.id)).not.toContain('L4');
  });
});
