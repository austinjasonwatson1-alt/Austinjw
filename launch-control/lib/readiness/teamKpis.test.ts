import { describe, expect, it } from 'vitest';
import { demoSnapshot } from '../tracker/demo';
import { kpiStatus, teamKpis } from './teamKpis';

const status = (target: number, v: number, lowerIsBetter = false) => kpiStatus({ target, lowerIsBetter, trend: [0, v] });

describe('team KPI status', () => {
  it('is on target when the target is met, near within 20%, off beyond', () => {
    expect([status(90, 92), status(90, 90), status(90, 72), status(90, 71)]).toEqual(['on', 'on', 'near', 'off']);
  });
  it('handles lower-is-better KPIs', () => {
    expect([status(4, 3.2, true), status(20, 24, true), status(20, 25, true), status(3, 8, true)]).toEqual(['on', 'near', 'off', 'off']);
  });
});

describe('teamKpis', () => {
  it('has three teams with three KPIs each, six weeks of trend, tagged leading or lagging', () => {
    const t = teamKpis();
    expect(t.map((x) => x.team)).toEqual(['Support', 'Servicing', 'Product Ops']);
    expect(t.flatMap((x) => x.kpis).every((k) => k.trend.length === 6 && ['Leading', 'Lagging'].includes(k.kind))).toBe(true);
    expect(t.flatMap((x) => x.kpis).map((k) => kpiStatus(k))).toEqual(['near', 'on', 'on', 'off', 'off', 'near', 'near', 'on', 'off']);
  });
  it('counts this week\'s overdue gate items from the tracker', () => {
    const snap = demoSnapshot('2026-11-24');
    const k = teamKpis(snap)[2].kpis.find((x) => x.id === 'overdue')!;
    expect(k.fromTracker).toBe(true);
    expect(k.trend.slice(0, 5)).toEqual([7, 6, 6, 5, 4]);
    expect(k.trend[5]).toBe(snap.issues.filter((i) => i.launchId && i.gate && i.status !== 'done' && i.due != null && i.due < snap.asOf).length);
  });
});
