import type { Launch } from '../tracker/types';

/**
 * Field readiness: whether Sales, CS and Support have opened the launch's field brief and finished
 * training. Sample data only (no tracker holds this today), keyed by launch name so it lines up
 * with both the built-in sample launches and the seeded Linear projects.
 */

export type FieldTeam = 'Sales' | 'CS' | 'Support';

export interface FieldTeamStat {
  team: FieldTeam;
  /** People on the team who should read the brief. */
  people: number;
  opened: number;
  trained: number;
}

/** The gate passes when at least this share of Sales and of CS have opened the brief. */
export const FIELD_THRESHOLD = 80;
/** Days before go/no-go from which an unmet threshold puts the gate at risk: the field needs a week. */
export const FIELD_LEAD_DAYS = 7;
/** Teams the gate counts. Support is shown but not counted: the support runbook gate covers it. */
export const FIELD_GATE_TEAMS: FieldTeam[] = ['Sales', 'CS'];

const t = (team: FieldTeam, people: number, opened: number, trained: number): FieldTeamStat => ({ team, people, opened, trained });

const SAMPLE: Record<string, FieldTeamStat[]> = {
  'L1 Triage Agent': [t('Sales', 40, 25, 14), t('CS', 24, 17, 11), t('Support', 18, 16, 11)],
  'Change Risk Insights': [t('Sales', 40, 16, 6), t('CS', 24, 13, 7), t('Support', 18, 12, 6)],
  'Knowledge Graph API v2': [t('Sales', 40, 35, 27), t('CS', 24, 22, 19), t('Support', 18, 17, 15)],
  'Service desk connector 3.1': [t('Sales', 40, 37, 33), t('CS', 24, 23, 22), t('Support', 18, 18, 17)],
  'Incident timeline refresh': [t('Sales', 40, 4, 0), t('CS', 24, 5, 1), t('Support', 18, 6, 2)],
};

/** The launch's field readiness, or null when no field brief has gone out for it. */
export const fieldStats = (launch: Pick<Launch, 'name'>): FieldTeamStat[] | null => SAMPLE[launch.name] ?? null;

export const share = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
