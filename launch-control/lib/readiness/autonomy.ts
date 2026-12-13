/**
 * Automation levels: how much each automated step may do on its own, and why.
 * The level follows the risk: who sees the output, and whether a mistake can be undone.
 */
export type AutomationLevel = 'read' | 'draft' | 'acts';

export interface AutomationGroup {
  level: AutomationLevel;
  name: string;
  rule: string;
  items: { name: string; why: string }[];
}

export const AUTOMATION_LEVELS: AutomationGroup[] = [
  {
    level: 'read',
    name: 'Read-only',
    rule: 'Reads the tracker and reports. Changes nothing, so it needs no approval.',
    items: [
      { name: 'Rules checks', why: 'Gate scoring, time limits and data-quality checks only read tickets and show results on this screen.' },
      { name: 'Readiness checker', why: 'Checks every AI brief against the tracker: ticket IDs must exist and the call must match the rules.' },
    ],
  },
  {
    level: 'draft',
    name: 'Drafts for approval',
    rule: 'Writes a draft automatically. A PM approves before anyone sees it, so a wrong draft costs nothing.',
    items: [
      { name: 'Go/no-go brief', why: 'Goes to leadership; a person reads it and makes the call.' },
      { name: 'Servicing heads-up', why: 'Reaches customers through Servicing, so a PM checks the wording first.' },
      { name: 'Docs outline (source pack)', why: 'Sets what docs write; the PM confirms scope before docs start.' },
      { name: 'Catch-up note', why: 'Tells Servicing what to say to customers; a PM approves it before it goes out.' },
    ],
  },
  {
    level: 'acts',
    name: 'Acts on its own',
    rule: 'Low risk, easy to undo: it acts without asking, and every change is logged.',
    items: [
      {
        name: 'Auto-fix: assign owners and due dates',
        why: 'Limited to internal ticket fields (owner, due date, a nudge). Nothing reaches customers, each change is logged with its time saved, and any field can be changed back. On live Linear data it still asks first.',
      },
    ],
  },
];
