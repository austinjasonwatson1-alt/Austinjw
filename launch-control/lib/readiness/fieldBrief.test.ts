import { describe, expect, it } from 'vitest';
import { demoSnapshot } from '../tracker/demo';
import { fieldBriefFacts, parseFieldBrief, templateFieldBrief } from './fieldBrief';

const snap = demoSnapshot('2026-11-24');
const L = (id: string) => snap.launches.find((l) => l.id === id)!;
const good = {
  what_changed: 'A thing changed.',
  who_its_for: 'Teams.',
  talk_track: 'We are launching a thing.',
  questions: [1, 2, 3].map((n) => ({ question: `Q${n}?`, answer: `A${n}.` })),
  do_not_promise: ['A date'],
};

describe('parseFieldBrief (Claude output is untrusted)', () => {
  it('accepts a complete brief and keeps at most 3 questions and 4 promises', () => {
    const b = parseFieldBrief({ ...good, questions: [...good.questions, { question: 'Q4?', answer: 'A4.' }], do_not_promise: ['a', 'b', 'c', 'd', 'e'] })!;
    expect(b.questions.map((q) => q.q)).toEqual(['Q1?', 'Q2?', 'Q3?']);
    expect(b.dontPromise).toHaveLength(4);
  });
  it('rejects missing, empty, wrong-typed or oversized fields', () => {
    expect(parseFieldBrief(null)).toBeNull();
    expect(parseFieldBrief({ ...good, talk_track: '' })).toBeNull();
    expect(parseFieldBrief({ ...good, questions: good.questions.slice(0, 2) })).toBeNull();
    expect(parseFieldBrief({ ...good, do_not_promise: [] })).toBeNull();
    expect(parseFieldBrief({ ...good, who_its_for: 42 })).toBeNull();
    expect(parseFieldBrief({ ...good, what_changed: 'x'.repeat(601) })).toBeNull();
  });
});

describe('field brief facts and template', () => {
  it('gives Claude the launch and every gate that is not ready, with its open work', () => {
    const f = fieldBriefFacts(L('L1'), snap);
    expect(f).toContain('Launch: L1 Triage Agent');
    expect(f).toContain('Readiness: 3 of 11 gates ready, 3 at risk');
    expect(f).toContain('- QA and performance sign-off: At risk (Blocked); open work: "Load test at 50k events per minute"');
    expect(f).not.toContain('PRD and scope signed off');
  });
  it('writes a usable brief with no AI, with risks first in what not to promise', () => {
    const b = templateFieldBrief(L('L1'), snap);
    expect(b.questions).toHaveLength(3);
    expect(b.dontPromise[0]).toBe('Anything that depends on "Load test at 50k events per minute" (QA and performance sign-off, at risk)');
    expect(b.dontPromise.at(-1)).toBe('A date earlier than Dec 10');
    expect(templateFieldBrief(L('L2'), snap).dontPromise).toContain('General availability: this is not a GA release');
  });
});
