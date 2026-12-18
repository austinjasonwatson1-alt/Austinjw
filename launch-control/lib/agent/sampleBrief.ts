import { unstable_cache } from 'next/cache';
import { demoSnapshot } from '../tracker/demo';
import { DEADLINE_MS, runAgentLoop } from './run';

/**
 * A real agent brief for the untouched demo data, generated once per launch per day and cached
 * (shared across server instances on Vercel). Used by /api/brief/sample and the daily refresh,
 * so both read and fill the same cache.
 */
let generatedThisHour = { start: 0, n: 0 };
const MAX_GENERATIONS_PER_HOUR = 30; // per-instance backstop if the cache is cold or evicted

export const savedSampleBrief = unstable_cache(
  async (launchId: string, asOf: string) => {
    const now = Date.now();
    if (now - generatedThisHour.start > 3_600_000) generatedThisHour = { start: now, n: 0 };
    if (generatedThisHour.n++ >= MAX_GENERATIONS_PER_HOUR) throw new Error('sample_budget');
    const snap = demoSnapshot(asOf);
    const launch = snap.launches.find((l) => l.id === launchId);
    if (!launch) throw new Error('unknown_launch');
    const trace: string[] = [];
    const run = await runAgentLoop(snap, launch, { signal: AbortSignal.timeout(DEADLINE_MS), onTool: (t) => trace.push(t) });
    return { text: run.text, ms: run.ms, toolCalls: run.toolCalls, trace, asOf };
  },
  ['sample-brief-v3'],
  { revalidate: 86_400 },
);

export const SAMPLE_LAUNCH_IDS = ['L1', 'L2', 'L3', 'L4', 'L5'];
