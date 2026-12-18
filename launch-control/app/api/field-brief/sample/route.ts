import type { NextRequest } from 'next/server';
import { FieldBriefError, savedFieldBrief } from '@/lib/agent/fieldBrief';
import { toAgentError } from '@/lib/agent/run';
import { daysBetween, isIsoDate } from '@/lib/dates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

/**
 * GET /api/field-brief/sample?launch=L1&today=YYYY-MM-DD
 * Claude's field brief for the untouched sample data, written once per launch per day and cached,
 * so every visitor sees a real one without the passcode. Cost is bounded like /api/brief/sample.
 */
export async function GET(req: NextRequest) {
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ available: false, reason: 'no_key' });
  const q = req.nextUrl.searchParams;
  const launch = q.get('launch') ?? '';
  if (!/^L[1-5]$/.test(launch)) return Response.json({ error: 'bad_request' }, { status: 400 });
  const serverToday = new Date().toISOString().slice(0, 10);
  const asked = q.get('today');
  const asOf = isIsoDate(asked) && Math.abs(daysBetween(serverToday, asked)) <= 1 ? asked : serverToday;
  try {
    return Response.json(await savedFieldBrief(launch, asOf));
  } catch (e) {
    const reason = e instanceof FieldBriefError ? e.message : toAgentError(e, new AbortController().signal).code;
    console.error(`[field-brief sample] ${launch} failed: ${reason}`);
    return Response.json({ available: false, reason });
  }
}
