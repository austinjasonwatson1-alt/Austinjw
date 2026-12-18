import { LinearClient } from '@linear/sdk';
import { timingSafeEqual, createHash } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { toAgentError } from '@/lib/agent/run';
import { savedFieldBrief } from '@/lib/agent/fieldBrief';
import { SAMPLE_LAUNCH_IDS, savedSampleBrief } from '@/lib/agent/sampleBrief';
import { addDays } from '@/lib/dates';
import { applyRestore, planRestore } from '@/lib/tracker/linear-restore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const digest = (s: string) => createHash('sha256').update(s).digest();

/**
 * GET /api/cron/daily  (Vercel Cron, once a day; see vercel.json)
 * Keeps the demo ready without anyone touching it:
 *  1. re-dates the seeded sample launches and tickets in Linear to today (only those, matched by name);
 *  2. writes today's and tomorrow's saved Claude briefs (go/no-go and field), so the first visitor doesn't wait.
 * Requires CRON_SECRET: Vercel sends it as a Bearer token on scheduled runs.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get('authorization') ?? '';
  if (!secret || !timingSafeEqual(digest(got), digest(`Bearer ${secret}`))) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }
  const today = new Date().toISOString().slice(0, 10);
  const started = Date.now();

  const linear = (async () => {
    const apiKey = process.env.LINEAR_API_KEY;
    const team = process.env.LINEAR_TEAM_KEY;
    if (!apiKey || !team) return { skipped: 'linear_not_configured' };
    try {
      const client = new LinearClient({ apiKey });
      return await applyRestore(client, await planRestore(client, team, today));
    } catch (e) {
      return { error: e instanceof Error ? e.message.slice(0, 80) : 'error' };
    }
  })();

  const briefs = (async () => {
    if (!process.env.ANTHROPIC_API_KEY) return { skipped: 'no_key' };
    const jobs = [today, addDays(today, 1)].flatMap((d) =>
      SAMPLE_LAUNCH_IDS.flatMap((l) => [() => savedSampleBrief(l, d), () => savedFieldBrief(l, d)]),
    );
    const results = await Promise.all(
      jobs.map((run) =>
        run().then(
          () => 'ok',
          (e) => toAgentError(e, new AbortController().signal).code,
        ),
      ),
    );
    return { ok: results.filter((r) => r === 'ok').length, failed: results.filter((r) => r !== 'ok') };
  })();

  const [l, b] = await Promise.all([linear, briefs]);
  const out = { today, linear: l, briefs: b, ms: Date.now() - started };
  console.log(`[cron] ${JSON.stringify(out)}`);
  return Response.json(out);
}
