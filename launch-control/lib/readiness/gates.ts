import { addDays, daysBetween } from '../dates';
import type { GateKey, Issue, IssueStatus, Launch, Tier } from '../tracker/types';
import { FIELD_GATE_TEAMS, FIELD_LEAD_DAYS, FIELD_THRESHOLD, fieldStats, share } from './field';

export interface GateDef {
  key: GateKey;
  name: string;
  tiers: Tier[];
  /** The role accountable for the gate (sample org roles, not people). */
  owner: string;
  /** Time limit: the most days a ticket for this gate may stay open. */
  limitDays: number;
  /** One-line "how to complete" (the SOP). */
  sop: string;
  /** 'field': measured from the field brief (who opened it), not from tickets. */
  kind?: 'field';
}

/** Readiness gates scaled by tier: Tier 1 → 11, Tier 2 → 8, Tier 3 → 4 (Field ready applies to every launch). */
export const GATES: GateDef[] = [
  { key: 'prd', name: 'PRD and scope signed off', tiers: [1, 2], owner: 'Product manager', limitDays: 14, sop: 'Scope, success metrics and non-goals written in the PRD and signed off by the product lead.' },
  { key: 'eng', name: 'Engineering complete', tiers: [1, 2, 3], owner: 'Engineering lead', limitDays: 21, sop: 'All launch tickets merged and deployed behind the flag, with no open P1 bugs.' },
  { key: 'qa', name: 'QA and performance sign-off', tiers: [1, 2, 3], owner: 'QA lead', limitDays: 10, sop: 'Regression and load runs pass at target volume; sign-off posted on the ticket.' },
  { key: 'flag', name: 'Feature flag and rollout plan', tiers: [1, 2], owner: 'Product manager', limitDays: 7, sop: 'Rollout stages, cohorts and rollback steps written and reviewed with engineering.' },
  { key: 'sec', name: 'Security and legal review', tiers: [1], owner: 'Security lead', limitDays: 14, sop: 'Security and legal review complete, with every finding closed or accepted in writing.' },
  { key: 'docs', name: 'Docs and release notes', tiers: [1, 2, 3], owner: 'Docs lead', limitDays: 10, sop: 'Docs outline from the source pack, user docs and release notes reviewed by the PM.' },
  { key: 'enable', name: 'Sales and SE enablement', tiers: [1], owner: 'Enablement lead', limitDays: 10, sop: 'Talk track, demo environment and FAQ shared with sales and solutions engineers.' },
  { key: 'support', name: 'Support runbook and training', tiers: [1, 2], owner: 'Support lead', limitDays: 10, sop: 'Runbook, macros and escalation path published; Servicing team briefed.' },
  { key: 'price', name: 'Pricing and packaging', tiers: [1], owner: 'Product marketing', limitDays: 14, sop: 'SKU, price and packaging approved and set up in billing.' },
  { key: 'comms', name: 'Customer comms', tiers: [1, 2], owner: 'Product marketing', limitDays: 14, sop: 'Customer announcement and in-app message approved and scheduled.' },
  { key: 'field', name: 'Field ready', tiers: [1, 2, 3], owner: 'Product Ops', limitDays: 0, kind: 'field', sop: `Field brief sent to Sales, CS and Support; passes when ${FIELD_THRESHOLD}%+ of Sales and of CS have opened it.` },
];

export const gateName = (key: GateKey | null): string | undefined => GATES.find((g) => g.key === key)?.name;

/** Go/no-go happens this many days before the launch date. */
export const GO_NO_GO_LEAD_DAYS = 2;

export type GateState = 'ready' | 'prog' | 'risk';

export const STATE_LABEL: Record<GateState, string> = { ready: 'Ready', prog: 'On track', risk: 'At risk' };
export const GATE_STATUS_LABEL: Record<GateState, string> = { ready: 'Ready', prog: 'In progress', risk: 'At risk' };

export const STATUS_LABEL: Record<IssueStatus, string> = {
  backlog: 'Backlog',
  in_progress: 'In progress',
  in_review: 'In review',
  done: 'Done',
  blocked: 'Blocked',
};

/** The demo's status pill cycle: Backlog → In progress → In review → Done → Blocked → Backlog. */
export const NEXT_STATUS: Record<IssueStatus, IssueStatus> = {
  backlog: 'in_progress',
  in_progress: 'in_review',
  in_review: 'done',
  done: 'blocked',
  blocked: 'backlog',
};

export interface GateInfo {
  gate: GateDef;
  issues: Issue[];
  done: number;
  state: GateState;
  why: string;
  /** Open tickets that have been open longer than the gate's time limit. */
  overIssues: Issue[];
  /** At least one open ticket is past the time limit. A flag only: it doesn't change the gate's state. */
  overLimit: boolean;
}

export interface LaunchInfo {
  launch: Launch;
  gates: GateInfo[];
  risk: number;
  ready: number;
  n: number;
  state: GateState;
  daysOut: number;
  goNoGo: string;
}

export const goNoGoDate = (launch: Launch): string => addDays(launch.launchDate, -GO_NO_GO_LEAD_DAYS);

/** Days a ticket has been open (0 if the open date is unknown). */
export const openDays = (i: Issue, asOf: string): number => (i.createdAt ? daysBetween(i.createdAt, asOf) : 0);

export const isOverdue = (i: Issue, asOf: string): boolean => i.status !== 'done' && i.due != null && i.due < asOf;

/**
 * A gate is at risk if it has no ticket, or any open ticket is blocked, overdue,
 * or due after go/no-go. Ready when every ticket is done. Otherwise in progress.
 * Reasons are checked in that order, so the first one found is the one reported.
 */
/**
 * Field ready: passes when 80%+ of Sales and of CS have opened the field brief. Below that it is at
 * risk from a week before go/no-go (the field needs time to read and train), in progress before then.
 */
function fieldGateInfo(launch: Launch, gate: GateDef, asOf: string): GateInfo {
  const stats = fieldStats(launch);
  const toGo = daysBetween(asOf, goNoGoDate(launch));
  const late = toGo <= FIELD_LEAD_DAYS;
  const base = { gate, issues: [], done: 0, overIssues: [], overLimit: false };
  if (!stats) return { ...base, state: late ? 'risk' : 'prog', why: 'No field brief sent yet' };
  const counted = stats.filter((s) => FIELD_GATE_TEAMS.includes(s.team));
  const opened = counted.map((s) => `${s.team} ${share(s.opened, s.people)}%`).join(', ');
  if (counted.every((s) => share(s.opened, s.people) >= FIELD_THRESHOLD)) return { ...base, state: 'ready', why: `Brief opened by ${opened}` };
  const why = `Brief opened by ${opened}; needs ${FIELD_THRESHOLD}%+`;
  return late ? { ...base, state: 'risk', why: `${why}, go/no-go in ${Math.max(0, toGo)} days` } : { ...base, state: 'prog', why };
}

export function gateInfo(launch: Launch, gate: GateDef, issues: Issue[], asOf: string): GateInfo {
  if (gate.kind === 'field') return fieldGateInfo(launch, gate, asOf);
  const its = issues.filter((i) => i.launchId === launch.id && i.gate === gate.key);
  const done = its.filter((i) => i.status === 'done').length;
  const open = its.filter((i) => i.status !== 'done');
  const cutoff = goNoGoDate(launch);
  let state: GateState;
  let why: string;
  if (!its.length) [state, why] = ['risk', 'No ticket exists'];
  else if (!open.length) [state, why] = ['ready', 'Done'];
  else if (open.some((i) => i.status === 'blocked')) [state, why] = ['risk', 'Blocked'];
  else if (open.some((i) => isOverdue(i, asOf))) [state, why] = ['risk', 'Overdue'];
  else if (open.some((i) => i.due != null && i.due > cutoff)) [state, why] = ['risk', 'Due after go/no-go'];
  else [state, why] = ['prog', `${open.length} open`];
  const overIssues = open.filter((i) => openDays(i, asOf) > gate.limitDays);
  return { gate, issues: its, done, state, why, overIssues, overLimit: overIssues.length > 0 };
}

export function launchInfo(launch: Launch, issues: Issue[], asOf: string): LaunchInfo {
  const gates = GATES.filter((g) => g.tiers.includes(launch.tier)).map((g) => gateInfo(launch, g, issues, asOf));
  const risk = gates.filter((g) => g.state === 'risk').length;
  const ready = gates.filter((g) => g.state === 'ready').length;
  const state: GateState = risk ? 'risk' : ready === gates.length ? 'ready' : 'prog';
  return {
    launch,
    gates,
    risk,
    ready,
    n: gates.length,
    state,
    daysOut: daysBetween(asOf, launch.launchDate),
    goNoGo: goNoGoDate(launch),
  };
}
