import { describe, expect, it } from 'vitest';
import { demoSnapshot } from '../tracker/demo';
import { shippedFeatures } from '../tracker/shipped';
import { AUTONOMY_ACTIONS } from './autonomy';
import { catchUpTemplate, docsNotice, docsOutline, headsUpDraft } from './drafts';
import { launchInfo } from './gates';

const AS_OF = '2026-11-24';
const snap = demoSnapshot(AS_OF);
const L = (id: string) => snap.launches.find((l) => l.id === id)!;

describe('gate time limits', () => {
  it('flags only gates that are not ready after their time limit, without changing gate state', () => {
    const over = snap.launches.flatMap((l) => launchInfo(l, snap.issues, AS_OF).gates.filter((g) => g.overLimit).map((g) => `${l.id}:${g.gate.key}`));
    expect(over).toEqual(['L1:sec', 'L3:docs']);
    const sec = launchInfo(L('L1'), snap.issues, AS_OF).gates.find((g) => g.gate.key === 'sec')!;
    expect([sec.state, sec.readyBy, sec.gate.owner]).toEqual(['risk', '2026-11-19', 'Security lead']);
    expect(launchInfo(L('L1'), snap.issues, AS_OF).risk).toBe(3); // unchanged by the new flag
  });
});

describe('catch-up note', () => {
  it('covers only the features Servicing was not told about', () => {
    const f = shippedFeatures(AS_OF);
    expect(f).toHaveLength(7);
    const note = catchUpTemplate(f, AS_OF);
    expect(note).toContain('3 features shipped without a heads-up');
    for (const name of ['Alert noise filter presets', 'Bulk incident export (CSV)', 'Maintenance window scheduler']) expect(note).toContain(name);
    for (const name of ['On-call handoff summary', 'SSO session timeout setting']) expect(note).not.toContain(name);
    expect(catchUpTemplate(f.map((x) => ({ ...x, headsUpSent: true })), AS_OF)).toMatch(/Nothing to catch up on/);
  });
});

describe('trigger drafts', () => {
  it('docs source pack lists what ships, linked tickets and open questions', () => {
    const t = docsOutline(L('L1'), snap);
    expect(t).toContain('## Source pack: L1 Triage Agent');
    expect(t).toContain('Docs time limit: ready by Nov 30.');
    expect(t).toContain('- LCH-114 Runbook executor for auto-remediation (Engineering complete, In review)');
    expect(t).toContain('Security and legal review is at risk (overdue)');
    expect(t).toContain('LCH-121 has no owner');
  });
  it('heads-up says who it affects and not to promise a date before go/no-go', () => {
    const t = headsUpDraft(L('L2'), snap);
    expect(t).toContain('Design-partner customers in the early access group');
    expect(t).toContain("Don't promise a date until go/no-go on Dec 15.");
  });
});

describe('docs notice', () => {
  it('reports days of notice, amber under 7, and "not sent yet" otherwise', () => {
    expect(docsNotice(L('L1'), AS_OF)).toEqual({ label: 'Docs notice: 21 days before launch', amber: false });
    expect(docsNotice(L('L4'), AS_OF)).toEqual({ label: 'Docs notice: 5 days before launch', amber: true });
    expect(docsNotice(L('L2'), AS_OF)).toEqual({ label: 'Docs notice: not sent yet', amber: false });
  });
});

describe('autonomy levels', () => {
  it('uses no fully autonomous action', () => {
    expect(AUTONOMY_ACTIONS.every((a) => a.level <= 3)).toBe(true);
  });
});
