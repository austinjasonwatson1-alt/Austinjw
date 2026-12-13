import { addDays } from '../dates';
import type { Tier } from './types';

/** A feature that already shipped, with whether Servicing (support and CSMs) was told. Sample data. */
export interface ShippedFeature {
  id: string;
  name: string;
  /** ISO date it shipped. */
  shippedOn: string;
  tier: Tier;
  headsUpSent: boolean;
  /** Who it affects, in Servicing's words. */
  affects: string;
  /** What to tell customers, one or two sentences. */
  tellCustomers: string;
}

const ROWS: { id: string; name: string; d: number; tier: Tier; sent: boolean; affects: string; tell: string }[] = [
  { id: 'S1', name: 'Alert noise filter presets', d: -6, tier: 2, sent: false, affects: 'Admins who tune alert filters', tell: 'Three ready-made filter presets now cut duplicate alerts; existing custom filters are unchanged.' },
  { id: 'S2', name: 'On-call handoff summary', d: -12, tier: 3, sent: true, affects: 'On-call engineers at shift change', tell: 'A short summary of open incidents is posted at every shift handoff.' },
  { id: 'S3', name: 'Bulk incident export (CSV)', d: -19, tier: 3, sent: false, affects: 'Customers who report on incidents outside the app', tell: 'Any incident list can now be exported to CSV, up to 10,000 rows at a time.' },
  { id: 'S4', name: 'SSO session timeout setting', d: -27, tier: 2, sent: true, affects: 'Security admins', tell: 'Admins can set the single sign-on session timeout between 1 and 24 hours.' },
  { id: 'S5', name: 'Maintenance window scheduler', d: -34, tier: 1, sent: false, affects: 'Teams that pause alerting during planned work', tell: 'Maintenance windows can now be scheduled ahead; alerts in a window are held, not dropped.' },
  { id: 'S6', name: 'Correlation rule test mode', d: -45, tier: 2, sent: true, affects: 'Admins who write correlation rules', tell: 'New rules can run in test mode on live data without changing any incidents.' },
  { id: 'S7', name: 'Mobile push for P1 incidents', d: -58, tier: 3, sent: true, affects: 'Responders using the mobile app', tell: 'P1 incidents now trigger a push notification on the mobile app.' },
];

/** The last 60 days of shipped features, newest first, dated relative to `asOf`. */
export function shippedFeatures(asOf: string): ShippedFeature[] {
  return ROWS.map((r) => ({
    id: r.id,
    name: r.name,
    shippedOn: addDays(asOf, r.d),
    tier: r.tier,
    headsUpSent: r.sent,
    affects: r.affects,
    tellCustomers: r.tell,
  }));
}
