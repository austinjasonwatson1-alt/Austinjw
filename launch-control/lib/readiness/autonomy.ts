/**
 * AI autonomy levels: how much each automated action may do without a person, and why.
 * The level follows the risk: who sees the output, and whether a mistake can be undone.
 */
export interface AutonomyLevel {
  level: 1 | 2 | 3 | 4;
  name: string;
  rule: string;
}

export const AUTONOMY_LEVELS: AutonomyLevel[] = [
  { level: 1, name: 'Automatic', rule: 'Reads and scores. Nothing leaves the app, so no approval is needed.' },
  { level: 2, name: 'Draft', rule: 'Writes a draft automatically. A person approves before anyone sees it.' },
  { level: 3, name: 'Write with confirmation', rule: 'Changes the tracker only after a person confirms; the server re-checks first.' },
  { level: 4, name: 'Fully autonomous', rule: 'Acts and sends with no person involved. Not used anywhere in this app.' },
];

export interface AutonomyAction {
  action: string;
  level: 1 | 2 | 3;
  audience: string;
  reversible: string;
}

export const AUTONOMY_ACTIONS: AutonomyAction[] = [
  { action: 'Gate scoring, risk flags and time limits', level: 1, audience: 'This screen', reversible: 'Nothing to undo' },
  { action: 'Tracker data-quality checks', level: 1, audience: 'This screen', reversible: 'Nothing to undo' },
  { action: 'Go/no-go brief (Claude, read-only tools)', level: 2, audience: 'PM, then leadership', reversible: 'Draft: discard and rerun' },
  { action: 'Docs source pack and Servicing heads-up (on trigger)', level: 2, audience: 'Docs, Servicing', reversible: 'Draft: discard' },
  { action: 'Catch-up note for Servicing', level: 2, audience: 'Servicing', reversible: 'Draft: discard' },
  { action: 'Risk alerts to ticket owners', level: 3, audience: 'Ticket owners', reversible: 'A sent comment can be deleted' },
  { action: 'Tracker fixes (owner, due date, nudge)', level: 3, audience: 'Everyone in the tracker', reversible: 'Each field can be changed back' },
  { action: 'Go/no-go decision posted to leadership', level: 3, audience: 'Leadership', reversible: 'An update can be archived, not unread' },
];
