import { daysBetween, fmtDate } from '../dates';
import type { ShippedFeature } from '../tracker/shipped';
import type { Launch, TrackerSnapshot } from '../tracker/types';
import { gateName, launchInfo, STATUS_LABEL } from './gates';

/**
 * Template drafts. Each is a draft for a person to approve: nothing here is sent anywhere.
 * Plain text with "## " headings and "- " bullets, so it reads well when copied anywhere.
 */

/** One catch-up note for Servicing covering only the shipped features nobody told them about. */
export function catchUpTemplate(features: ShippedFeature[], asOf: string): string {
  const missed = features.filter((f) => !f.headsUpSent);
  if (!missed.length) return 'Servicing has been told about every feature that shipped in the last 60 days. Nothing to catch up on.';
  const lines = [
    `## Catch-up for Servicing: ${missed.length} feature${missed.length === 1 ? '' : 's'} shipped without a heads-up`,
    `These went live in the last 60 days and Servicing wasn't told. As of ${fmtDate(asOf)}.`,
  ];
  for (const f of missed) {
    lines.push(
      `## ${f.name} (Tier ${f.tier}, shipped ${fmtDate(f.shippedOn)})`,
      `- What shipped: ${f.name}.`,
      `- Who it affects: ${f.affects}.`,
      `- What to tell customers: ${f.tellCustomers}`,
    );
  }
  lines.push('## Questions', '- Reply to the PM for anything unclear before customers ask.');
  return lines.join('\n');
}

const ticketsFor = (launch: Launch, snap: Pick<TrackerSnapshot, 'issues'>) => snap.issues.filter((i) => i.launchId === launch.id);

/** Docs "source pack": what's shipping, the linked tickets and the open questions, so docs can start early. */
export function docsOutline(launch: Launch, snap: Pick<TrackerSnapshot, 'issues' | 'asOf'>): string {
  const x = launchInfo(launch, snap.issues, snap.asOf);
  const docsGate = x.gates.find((g) => g.gate.key === 'docs');
  const tickets = ticketsFor(launch, snap).filter((i) => i.gate === 'eng' || i.gate === 'docs' || i.gate === 'prd');
  const questions = [
    ...x.gates.filter((g) => g.state === 'risk').map((g) => `${g.gate.name} is at risk (${g.why.toLowerCase()}): will it change what ships?`),
    ...ticketsFor(launch, snap)
      .filter((i) => i.status !== 'done' && (!i.owner || !i.due))
      .map((i) => `${i.id} has ${!i.owner ? 'no owner' : 'no due date'}: who can answer questions about it?`),
  ];
  return [
    `## Source pack: ${launch.name} (${launch.milestone}, Tier ${launch.tier})`,
    `Launches ${fmtDate(launch.launchDate)}, ${daysBetween(snap.asOf, launch.launchDate)} days from today. PM: ${launch.pm ?? 'unassigned'}.`,
    docsGate
      ? `Docs time limit: ${docsGate.gate.limitDays} days per ticket${docsGate.overLimit ? ` (over: ${docsGate.overIssues.map((i) => i.id).join(', ')})` : ''}.`
      : 'No docs gate for this tier.',
    '## What is shipping',
    `- ${launch.summary ?? launch.name}`,
    ...(launch.audience ? [`- For: ${launch.audience}`] : []),
    '## Linked tickets',
    ...(tickets.length ? tickets.map((i) => `- ${i.id} ${i.title} (${gateName(i.gate)}, ${STATUS_LABEL[i.status]})`) : ['- None yet.']),
    '## Open questions',
    ...(questions.length ? questions.slice(0, 5).map((q) => `- ${q}`) : ['- None from the tracker. Confirm scope with the PM.']),
  ].join('\n');
}

/** Servicing heads-up for an upcoming launch: what's coming, who it affects, what to tell customers. */
export function headsUpDraft(launch: Launch, snap: Pick<TrackerSnapshot, 'issues' | 'asOf'>): string {
  const x = launchInfo(launch, snap.issues, snap.asOf);
  const support = x.gates.find((g) => g.gate.key === 'support');
  return [
    `## Heads-up for Servicing: ${launch.name}`,
    `${launch.milestone} on ${fmtDate(launch.launchDate)} (Tier ${launch.tier}). Go/no-go ${fmtDate(x.goNoGo)}; the date may move.`,
    '## What is coming',
    `- ${launch.summary ?? launch.name}`,
    '## Who it affects',
    `- ${launch.audience ?? 'To confirm with the PM.'}`,
    '## What to tell customers',
    `- It is planned for ${fmtDate(launch.launchDate)}. Don't promise a date until go/no-go on ${fmtDate(x.goNoGo)}.`,
    support
      ? `- Support runbook: ${support.state === 'ready' ? 'ready' : `not ready yet (${support.why.toLowerCase()})`}.`
      : '- No support gate for this tier: ask the PM where questions should go.',
    `## Contact`,
    `- ${launch.pm ?? 'The launch PM'}`,
  ].join('\n');
}

/** "Docs notice": how many days before launch the docs team got the source pack. */
export function docsNotice(launch: Launch, asOf: string): { label: string; amber: boolean } {
  if (launch.docsNoticeOn) {
    const days = daysBetween(launch.docsNoticeOn, launch.launchDate);
    return { label: `Docs notice: ${days} day${days === 1 ? '' : 's'} before launch`, amber: days < 7 };
  }
  const left = daysBetween(asOf, launch.launchDate);
  return { label: 'Docs notice: not sent yet', amber: left < 7 };
}
