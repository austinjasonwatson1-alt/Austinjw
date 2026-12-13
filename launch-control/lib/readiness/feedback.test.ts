import { describe, expect, it } from 'vitest';
import { demoSnapshot } from '../tracker/demo';
import { shippedFeatures } from '../tracker/shipped';
import { AUTOMATION_LEVELS } from './autonomy';
import { pastAgreement } from '../agent/pastAgreement';
import { catchUpTemplate, docsNotice, docsOutline, headsUpDraft } from './drafts';
import { launchInfo } from './gates';

const AS_OF = '2026-11-24';
const snap = demoSnapshot(AS_OF);
const L = (id: string) => snap.launches.find((l) => l.id === id)!;

describe('gate time limits', () => {
  it('flags gates with an open ticket past the limit, without changing gate state', () => {
    const over = snap.launches.flatMap((l) =>
      launchInfo(l, snap.issues, AS_OF).gates.filter((g) => g.overLimit).map((g) => `${l.id}:${g.gate.key}:${g.overIssues.map((i) => i.id).join('+')}`),
    );
    expect(over).toEqual(['L1:docs:LCH-139', 'L3:docs:LCH-312', 'L5:qa:LCH-503', 'L5:docs:LCH-505']);
    const docs = launchInfo(L('L1'), snap.issues, AS_OF).gates.find((g) => g.gate.key === 'docs')!;
    expect([docs.state, docs.gate.limitDays, docs.gate.owner]).toEqual(['prog', 10, 'Docs lead']);
    expect(launchInfo(L('L1'), snap.issues, AS_OF).risk).toBe(3); // unchanged by the flag
  });
  it('ignores done tickets and tickets with no open date', () => {
    const issues = snap.issues.map((i) => (i.id === 'LCH-139' ? { ...i, status: 'done' as const } : i.id === 'LCH-312' ? { ...i, createdAt: undefined } : i));
    const over = (id: string, g: string) => launchInfo(L(id), issues, AS_OF).gates.find((x) => x.gate.key === g)!.overLimit;
    expect([over('L1', 'docs'), over('L3', 'docs')]).toEqual([false, false]);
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
    expect(t).toContain('Docs time limit: 10 days per ticket (over: LCH-139).');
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

describe('automation levels and past agreement', () => {
  it('has three levels; only auto-fix acts on its own', () => {
    expect(AUTOMATION_LEVELS.map((g) => g.name)).toEqual(['Read-only', 'Drafts for approval', 'Acts on its own']);
    expect(AUTOMATION_LEVELS[2].items.map((i) => i.name)).toEqual(['Auto-fix: assign owners and due dates']);
  });
  it('past-launch sample: 9 of 10 matched', () => {
    expect(pastAgreement()).toEqual({ matched: 9, total: 10, pct: 90 });
  });
});
