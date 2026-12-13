import Anthropic from '@anthropic-ai/sdk';
import type { NextRequest } from 'next/server';
import { MODEL, toAgentError } from '@/lib/agent/run';
import { daysBetween, fmtDate, isIsoDate } from '@/lib/dates';
import { AGENT_RUNS_PER_HOUR, guard } from '@/lib/server/guard';
import { shippedFeatures } from '@/lib/tracker/shipped';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

/**
 * POST /api/catchup  { today }  →  { text } | { error }
 * Claude drafts ONE catch-up note for Servicing covering the shipped features nobody told them
 * about. The feature list is built here from sample data, not taken from the browser. The result
 * is a draft: the page labels it "needs PM approval" and nothing is sent anywhere.
 */
export async function POST(req: NextRequest) {
  const blocked = guard(req, 'catchup', AGENT_RUNS_PER_HOUR);
  if (blocked) return blocked;
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: 'no_key' }, { status: 503 });

  const body = (await req.json().catch(() => ({}))) as { today?: unknown };
  const serverToday = new Date().toISOString().slice(0, 10);
  const asOf = isIsoDate(body.today) && Math.abs(daysBetween(serverToday, body.today)) <= 1 ? body.today : serverToday;
  const missed = shippedFeatures(asOf).filter((f) => !f.headsUpSent);
  if (!missed.length) return Response.json({ text: 'Servicing has been told about every feature that shipped in the last 60 days.' });

  const facts = missed
    .map((f) => `- ${f.name} | Tier ${f.tier} | shipped ${fmtDate(f.shippedOn)} | affects: ${f.affects} | for customers: ${f.tellCustomers}`)
    .join('\n');
  const prompt = `You write internal notes for Servicing (support agents and customer success managers) at a software company. Today is ${fmtDate(asOf)}.
These features already shipped, and Servicing was never told:
${facts}

Write ONE catch-up note covering only these features. Use only the facts above; don't invent numbers, dates, names or links.
Format, plain Markdown:
## Catch-up for Servicing: <count> features you may not know about
One sentence of context.
Then for each feature, newest first:
## <feature name> (Tier <n>, shipped <date>)
- What shipped: one sentence.
- Who it affects: one sentence.
- What to tell customers: one or two sentences a support agent can say as written.
End with:
## Questions
- One line telling readers to ask the PM before promising anything not listed here.
No preamble and no sign-off.`;

  const signal = AbortSignal.timeout(40_000);
  try {
    const client = new Anthropic({ timeout: 40_000, maxRetries: 1 });
    const msg = await client.beta.messages.create(
      {
        model: MODEL,
        max_tokens: 4000,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        messages: [{ role: 'user', content: prompt }],
      },
      { signal },
    );
    if (msg.stop_reason === 'refusal') return Response.json({ error: 'refusal' }, { status: 502 });
    const text = msg.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('')
      .trim();
    if (!text) return Response.json({ error: 'empty' }, { status: 502 });
    return Response.json({ text });
  } catch (e) {
    const code = toAgentError(e, signal).code;
    console.error(`[catchup] failed: ${code}`);
    return Response.json({ error: code }, { status: 502 });
  }
}
