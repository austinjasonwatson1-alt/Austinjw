// Off the field (NFL): salary in the bank, staff you pay for, endorsement deals with strings attached.

import { CONFIG } from '../config';
import type { Rng } from '../sim/rng';
import type { Career } from './types';

export interface Staff {
  coach: number; // 0 = none, 1-3 = tier
  psych: boolean;
  trainer: boolean;
}

export type DealCatch = 'none' | 'camp' | 'trust';

export interface Deal {
  id: string;
  brand: string;
  pay: number; // $M
  catch: DealCatch;
  text: string;
}

export const noStaff = (): Staff => ({ coach: 0, psych: false, trainer: false });

/** What the staff costs per season, in $M. */
export function staffCost(s: Staff): number {
  const B = CONFIG.business;
  return +((s.coach ? B.coach[s.coach - 1].cost : 0) + (s.psych ? B.psych.cost : 0) + (s.trainer ? B.trainer.cost : 0)).toFixed(2);
}

/** Skill-point multiplier: the global earn rate times your kicking coach. */
export function earnMult(c: Career): number {
  const tier = c.staff?.coach ?? 0;
  return CONFIG.career.points.earnMult * (tier ? 1 + CONFIG.business.coach[tier - 1].bonus : 1) * topTaper(c);
}

/** Elite kickers improve slower: the last few points of overall are a grind. */
export function topTaper(c: Career): number {
  const T = CONFIG.career.points.topTaper;
  const ovr = Math.round((c.skills.power + c.skills.accuracy + c.skills.composure + c.skills.windControl + c.skills.consistency) / 5);
  return Math.max(T.floor, 1 - Math.max(0, ovr - T.from) * T.perPoint);
}

export type StaffKey = 'coach' | 'psych' | 'trainer';

/** What it costs today to hire (or upgrade to) this. Staff you already pay for costs nothing more. */
export function hireCost(c: Career, key: StaffKey, tier = 1): number {
  const B = CONFIG.business;
  const s = c.staff ?? noStaff();
  if (key === 'coach') return +Math.max(0, B.coach[tier - 1].cost - (s.coach ? B.coach[s.coach - 1].cost : 0)).toFixed(2);
  return s[key] ? 0 : B[key].cost;
}

/** Hire now: pay for this season up front. The contract renews at the start of every season. */
export function hire(c0: Career, key: StaffKey, tier = 1): Career {
  const cost = hireCost(c0, key, tier);
  if (c0.stage !== 'nfl' || (c0.money ?? 0) < cost) return c0;
  const c: Career = JSON.parse(JSON.stringify(c0));
  const s = (c.staff ??= noStaff());
  if (key === 'coach') {
    if (tier <= s.coach) return c0;
    s.coach = tier;
  } else {
    if (s[key]) return c0;
    s[key] = true;
  }
  c.money = +((c.money ?? 0) - cost).toFixed(2);
  c.staffFresh = [...new Set([...(c.staffFresh ?? []), key])];
  const name = key === 'coach' ? CONFIG.business.coach[tier - 1].name.toLowerCase() : key === 'psych' ? 'sports psychologist' : 'personal trainer';
  c.news = [`${c.year} · ${c.kicker.name} hires a ${name}.`, ...c.news].slice(0, 40);
  return c;
}

export function fire(c0: Career, key: StaffKey): Career {
  const c: Career = JSON.parse(JSON.stringify(c0));
  const s = (c.staff ??= noStaff());
  if (key === 'coach') s.coach = 0;
  else s[key] = false;
  c.staffFresh = (c.staffFresh ?? []).filter((k) => k !== key);
  return c;
}

const BRANDS = ['Ridgeline Trucks', 'Volt Energy', 'Summit Boots', 'First Coast Bank', 'Harbor Insurance', 'Big Sky Burgers', 'Northline Wireless', 'Cedar Creek Coffee'];

/** End of an NFL season: bank the salary and see who wants to put your face on something. */
export function endOfSeasonBusiness(c: Career, rng: Rng): string[] {
  const B = CONFIG.business;
  const notes: string[] = [];
  if (c.stage !== 'nfl') return notes;
  const last = c.history[c.history.length - 1];
  if (c.contract && last && last.role !== 'unsigned') {
    c.money = +((c.money ?? 0) + c.contract.salary).toFixed(2);
    notes.push(`Salary banked: $${c.contract.salary.toFixed(2)}M.`);
  }
  // Fame from the season just played
  const fame = (last?.honors.length ?? 0) * 2 + (last && /Champion/.test(last.postseason) ? 3 : 0) + (c.recordsBroken ?? []).filter((r) => r.startsWith(String(last?.year))).length + (last && last.fga >= 20 && last.fgm / last.fga >= 0.88 ? 1 : 0);
  const n = fame >= 5 ? 2 : fame >= 1 ? 1 : rng.next() < 0.15 ? 1 : 0;
  const deals: Deal[] = [];
  const brands = [...BRANDS].sort(() => rng.next() - 0.5);
  for (let i = 0; i < n; i++) {
    const kind: DealCatch = rng.pick(['none', 'camp', 'trust'] as const);
    const base = B.dealBase + fame * B.dealPerFame;
    const pay = +(base * (kind === 'none' ? 1 : kind === 'camp' ? 2.2 : 1.7) * rng.range(0.8, 1.2)).toFixed(2);
    deals.push({
      id: `deal${c.year}-${i}`,
      brand: brands[i],
      pay,
      catch: kind,
      text:
        kind === 'none'
          ? 'A simple local spot. One afternoon of your time.'
          : kind === 'camp'
            ? 'A national campaign that shoots all offseason. You would miss offseason camp and its skill points.'
            : `A loud ad campaign. Your coach hates distractions: coach trust drops ${B.dealTrustHit}.`,
    });
  }
  c.deals = deals;
  if (deals.length) notes.push(`${deals.length} endorsement offer${deals.length > 1 ? 's' : ''} on the table.`);
  return notes;
}

export function answerDeal(c0: Career, id: string, accept: boolean): Career {
  const c: Career = JSON.parse(JSON.stringify(c0));
  const d = (c.deals ?? []).find((x) => x.id === id);
  if (!d) return c0;
  c.deals = (c.deals ?? []).filter((x) => x.id !== id);
  if (!accept) return c;
  // A campaign that costs you camp is off the table once camp is done.
  if (d.catch === 'camp' && !(c.pending?.kind === 'offseason' && !c.pending.campDone)) return c0;
  c.money = +((c.money ?? 0) + d.pay).toFixed(2);
  if (d.catch === 'camp' && c.pending?.kind === 'offseason') c.pending = { kind: 'offseason', campDone: true };
  if (d.catch === 'trust') c.trust = Math.max(0, c.trust - CONFIG.business.dealTrustHit);
  c.news = [`${c.year} · ${c.kicker.name} signs an endorsement deal with ${d.brand} ($${d.pay.toFixed(2)}M).`, ...c.news].slice(0, 40);
  return c;
}

/** Start of a season: renew the staff. Anyone hired this offseason is already paid. If the money isn't there, they walk. */
export function payStaff(c: Career): string | null {
  if (c.stage !== 'nfl') return null;
  c.deals = [];
  if (!c.staff) return null;
  const fresh = c.staffFresh ?? [];
  c.staffFresh = [];
  const due: Staff = { coach: fresh.includes('coach') ? 0 : c.staff.coach, psych: !fresh.includes('psych') && c.staff.psych, trainer: !fresh.includes('trainer') && c.staff.trainer };
  const cost = staffCost(due);
  if (cost === 0) return null;
  if ((c.money ?? 0) < cost) {
    c.staff = { coach: fresh.includes('coach') ? c.staff.coach : 0, psych: fresh.includes('psych') && c.staff.psych, trainer: fresh.includes('trainer') && c.staff.trainer };
    return `You can't cover $${cost.toFixed(2)}M to keep your staff this year. They move on.`;
  }
  c.money = +((c.money ?? 0) - cost).toFixed(2);
  return `Paid $${cost.toFixed(2)}M to keep your staff for the season.`;
}
