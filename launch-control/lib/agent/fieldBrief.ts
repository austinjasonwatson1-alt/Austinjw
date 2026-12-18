import Anthropic from '@anthropic-ai/sdk';
import { unstable_cache } from 'next/cache';
import { fieldBriefFacts, parseFieldBrief, type FieldBrief } from '../readiness/fieldBrief';
import { demoSnapshot } from '../tracker/demo';
import type { Launch, TrackerSnapshot } from '../tracker/types';
import { MODEL } from './run';

/** Claude's side of the field brief (server only). The facts, validation and template live in lib/readiness/fieldBrief. */
export const FIELD_BRIEF_TIMEOUT_MS = 40_000;

type Snap = Pick<TrackerSnapshot, 'issues' | 'asOf'>;

const prompt = (facts: string) => `You write one-page field briefs for Sales, customer success (CS) and Support at a B2B software company.
Write the brief for this launch, using only these facts:

${facts}

Rules:
- Use only the facts above. Don't invent customer names, numbers, prices, dates, integrations or links. If a customer would need a fact that isn't here, the answer says to check with the PM.
- what_changed: one or two plain sentences.
- who_its_for: one sentence.
- talk_track: what a rep says to a customer out loud in about 30 seconds (60 to 80 words), first person plural, no hype. It is customer-facing: no ticket names, gate status, go/no-go or internal risks.
- questions: exactly 3 questions customers are most likely to ask, each with a short answer a rep can give as written.
- do_not_promise: 2 to 4 short items. Base each on a gate that isn't ready or on the milestone (for example, early access is not general availability), and name the open work it depends on. Start each with the thing not to promise; don't begin with "Don't".`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['what_changed', 'who_its_for', 'talk_track', 'questions', 'do_not_promise'],
  properties: {
    what_changed: { type: 'string' },
    who_its_for: { type: 'string' },
    talk_track: { type: 'string' },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['question', 'answer'],
        properties: { question: { type: 'string' }, answer: { type: 'string' } },
      },
    },
    do_not_promise: { type: 'array', items: { type: 'string' } },
  },
};

export class FieldBriefError extends Error {}

/** Claude writes the brief. Throws on refusal, timeout or output that fails validation. */
export async function generateFieldBrief(launch: Launch, snap: Snap, signal: AbortSignal): Promise<{ brief: FieldBrief; ms: number }> {
  const t0 = Date.now();
  const client = new Anthropic({ timeout: FIELD_BRIEF_TIMEOUT_MS, maxRetries: 1 });
  const msg = await client.beta.messages.create(
    {
      model: MODEL,
      max_tokens: 2000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [{ role: 'user', content: prompt(fieldBriefFacts(launch, snap)) }],
    },
    { signal },
  );
  if (msg.stop_reason === 'refusal') throw new FieldBriefError('refusal');
  const text = msg.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new FieldBriefError('bad_output');
  }
  const brief = parseFieldBrief(json);
  if (!brief) throw new FieldBriefError('bad_output');
  return { brief, ms: Date.now() - t0 };
}

let generatedThisHour = { start: 0, n: 0 };
const MAX_GENERATIONS_PER_HOUR = 30; // per-instance backstop if the cache is cold or evicted

/** Claude's field brief for the untouched sample data, once per launch per day (shared cache). */
export const savedFieldBrief = unstable_cache(
  async (launchId: string, asOf: string) => {
    const now = Date.now();
    if (now - generatedThisHour.start > 3_600_000) generatedThisHour = { start: now, n: 0 };
    if (generatedThisHour.n++ >= MAX_GENERATIONS_PER_HOUR) throw new FieldBriefError('sample_budget');
    const snap = demoSnapshot(asOf);
    const launch = snap.launches.find((l) => l.id === launchId);
    if (!launch) throw new FieldBriefError('unknown_launch');
    const { brief, ms } = await generateFieldBrief(launch, snap, AbortSignal.timeout(FIELD_BRIEF_TIMEOUT_MS));
    return { brief, ms, asOf };
  },
  ['field-brief-v1'],
  { revalidate: 86_400 },
);
