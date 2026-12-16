import type { NextRequest } from 'next/server';
import { toAgentError } from '@/lib/agent/run';
import { savedSampleBrief } from '@/lib/agent/sampleBrief';
import { daysBetween, isIsoDate } from '@/lib/dates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * GET /api/brief/sample?launch=L1&today=YYYY-MM-DD
 * A real agent brief for the untouched demo data, so a visitor without the passcode still sees
 * Claude's work. Generated once per launch per day and cached (shared across instances on
 * Vercel), so the cost is bounded: at most 5 launches × 3 dates a day, about a cent each.
 * Live runs, edited data and Linear data still go through POST /api/brief and its passcode.
 */
const codeOf = (e: unknown) => toAgentError(e, new AbortController().signal).code;

export async function GET(req: NextRequest) {
  // Failures answer 200 with available:false: a missing sample is normal, not an error in the visitor's console.
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ available: false, reason: 'no_key' });
  const q = req.nextUrl.searchParams;
  const launch = q.get('launch') ?? '';
  const serverToday = new Date().toISOString().slice(0, 10);
  const asked = q.get('today');
  const asOf = isIsoDate(asked) && Math.abs(daysBetween(serverToday, asked)) <= 1 ? asked : serverToday;
  if (!/^L[1-5]$/.test(launch)) return Response.json({ error: 'bad_request' }, { status: 400 });
  try {
    return Response.json(await savedSampleBrief(launch, asOf));
  } catch (e) {
    const reason = e instanceof Error && e.message === 'sample_budget' ? 'budget' : codeOf(e);
    console.error(`[sample] ${launch} failed: ${reason}`); // code only
    return Response.json({ available: false, reason });
  }
}
