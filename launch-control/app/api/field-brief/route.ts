import type { NextRequest } from 'next/server';
import { FIELD_BRIEF_TIMEOUT_MS, FieldBriefError, generateFieldBrief } from '@/lib/agent/fieldBrief';
import { toAgentError } from '@/lib/agent/run';
import { isIsoDate } from '@/lib/dates';
import { AGENT_RUNS_PER_HOUR, guard } from '@/lib/server/guard';
import { getSource } from '@/lib/tracker';
import type { TrackerSnapshot } from '@/lib/tracker/types';
import { parseSnapshot } from '@/lib/tracker/validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const MAX_BODY_BYTES = 512_000;

/**
 * POST /api/field-brief  { launchId, snapshot } | { launchId, source: 'linear', asOf }  →  { brief, ms } | { error }
 * "Regenerate": Claude writes the launch's field brief from its details and open risks. Same
 * guard and data rules as /api/brief: Linear is read on the server, demo data is strictly validated.
 */
export async function POST(req: NextRequest) {
  const blocked = guard(req, 'fieldbrief', AGENT_RUNS_PER_HOUR);
  if (blocked) return blocked;
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: 'no_key' }, { status: 503 });
  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return Response.json({ error: 'too_large' }, { status: 413 });
  let body: { launchId?: unknown; snapshot?: unknown; source?: unknown; asOf?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: 'bad_json' }, { status: 400 });
  }
  let snap: TrackerSnapshot | null = null;
  if (body.source === 'linear') {
    const src = getSource('linear');
    if (!src) return Response.json({ error: 'linear_not_configured' }, { status: 409 });
    try {
      snap = await src.load(isIsoDate(body.asOf) ? body.asOf : new Date().toISOString().slice(0, 10));
    } catch {
      return Response.json({ error: 'linear_unavailable' }, { status: 502 });
    }
  } else {
    snap = parseSnapshot(body.snapshot);
  }
  const launch = snap?.launches.find((l) => l.id === body.launchId);
  if (!snap || !launch) return Response.json({ error: 'bad_request' }, { status: 400 });

  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(FIELD_BRIEF_TIMEOUT_MS)]);
  try {
    return Response.json(await generateFieldBrief(launch, snap, signal));
  } catch (e) {
    const code = e instanceof FieldBriefError ? e.message : toAgentError(e, signal).code;
    console.error(`[field-brief] failed: ${code}`); // code only, never the data
    return Response.json({ error: code }, { status: 502 });
  }
}
