import type { Call } from '../readiness/brief';

/**
 * Agreement with the rules across past launches. FICTIONAL SAMPLE: ten past launches, the call the
 * readiness rules made and the call the AI brief made. Shown in the agent check, labelled as sample.
 * (The measured eval is in docs/EVAL.md: 30 of 30 on current data.)
 */
export interface PastLaunchCall {
  name: string;
  rules: Call;
  ai: Call;
  note?: string;
}

export const PAST_LAUNCH_CALLS: PastLaunchCall[] = [
  { name: 'Alert noise filter presets', rules: 'GO', ai: 'GO' },
  { name: 'On-call handoff summary', rules: 'GO', ai: 'GO' },
  { name: 'Bulk incident export (CSV)', rules: 'GO WITH CONDITIONS', ai: 'GO WITH CONDITIONS' },
  { name: 'SSO session timeout setting', rules: 'GO', ai: 'GO' },
  { name: 'Maintenance window scheduler', rules: 'NO-GO', ai: 'NO-GO' },
  { name: 'Correlation rule test mode', rules: 'GO WITH CONDITIONS', ai: 'GO WITH CONDITIONS' },
  { name: 'Mobile push for P1 incidents', rules: 'GO', ai: 'GO' },
  { name: 'Status page widget', rules: 'NO-GO', ai: 'NO-GO' },
  {
    name: 'Webhook retry controls',
    rules: 'NO-GO',
    ai: 'GO WITH CONDITIONS',
    note: 'One gate was overdue by a day with sign-off already in hand; the check flagged the disagreement and the PM followed the rules.',
  },
  { name: 'Usage reports v2', rules: 'GO WITH CONDITIONS', ai: 'GO WITH CONDITIONS' },
];

export function pastAgreement(rows: PastLaunchCall[] = PAST_LAUNCH_CALLS) {
  const matched = rows.filter((r) => r.rules === r.ai).length;
  return { matched, total: rows.length, pct: Math.round((matched / rows.length) * 100) };
}
