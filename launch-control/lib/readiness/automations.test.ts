import { describe, expect, it } from 'vitest';
import { demoSnapshot } from '../tracker/demo';
import { shippedFeatures } from '../tracker/shipped';
import { docsUpdateDraft, fieldBriefDraft, logStamp, shippedFlags, triggersFor } from './automations';
import { launchInfo } from './gates';

const snap = demoSnapshot('2026-12-18');
const setStatus = (id: string, status: 'done' | 'in_review') => ({ ...snap, issues: snap.issues.map((i) => (i.id === id ? { ...i, status } : i)) });

describe('automatic triggers', () => {
  it('fires the Done rule only when a launch ticket moves to Done', () => {
    const L1 = snap.launches.find((l) => l.id === 'L1')!;
    const open = snap.issues.find((i) => i.launchId === 'L1' && i.status !== 'done')!;
    expect(triggersFor(L1, open.id, snap, setStatus(open.id, 'done')).done).toBe(true);
    expect(triggersFor(L1, open.id, snap, setStatus(open.id, 'in_review')).done).toBe(false);
  });

  it('fires the all-gates rule when the last open ticket on a launch finishes', () => {
    const L3 = snap.launches.find((l) => l.id === 'L3')!;
    let s = snap;
    const open = snap.issues.filter((i) => i.launchId === 'L3' && i.status !== 'done');
    let last = { done: false, allReady: false };
    for (const i of open) {
      const next = { ...s, issues: s.issues.map((x) => (x.id === i.id ? { ...x, status: 'done' as const } : x)) };
      last = triggersFor(L3, i.id, s, next);
      s = next;
    }
    const info = launchInfo(L3, s.issues, s.asOf);
    expect(info.ready).toBe(info.n);
    expect(last.allReady).toBe(true);
  });

  it('writes the docs update and field brief drafts', () => {
    const L1 = snap.launches.find((l) => l.id === 'L1')!;
    const i = snap.issues.find((x) => x.launchId === 'L1')!;
    expect(docsUpdateDraft(L1, i, snap)).toContain(`${i.id} "${i.title}" is done`);
    expect(fieldBriefDraft(L1, snap)).toMatch(/## What NOT to promise/);
  });

  it('flags each feature that shipped without a heads-up', () => {
    expect(shippedFlags(shippedFeatures(snap.asOf))).toHaveLength(3);
    expect(logStamp('2026-12-18', new Date(2026, 11, 18, 9, 14))).toBe('Dec 18, 9:14am');
  });
});
