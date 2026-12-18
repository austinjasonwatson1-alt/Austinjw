'use client';

import { useEffect, useState } from 'react';
import { GATE_STATUS_LABEL, type LaunchInfo } from '@/lib/readiness';
import { FIELD_GATE_TEAMS, FIELD_THRESHOLD, fieldStats, share } from '@/lib/readiness/field';
import { templateFieldBrief, type FieldBrief } from '@/lib/readiness/fieldBrief';
import type { TrackerSnapshot } from '@/lib/tracker/types';
import { cx } from './cx';
import { Details, STATE_TONE, Status, Term } from './ui';

/** Sample launches that have a saved Claude field brief, by name (the seeded Linear projects share these names). */
const SAMPLE_IDS: Record<string, string> = {
  'L1 Triage Agent': 'L1',
  'Change Risk Insights': 'L2',
  'Knowledge Graph API v2': 'L3',
  'Service desk connector 3.1': 'L4',
  'Incident timeline refresh': 'L5',
};

interface Written {
  brief: FieldBrief;
  kind: 'claude' | 'saved';
  ms: number;
}

export type RegenerateResult = { brief: FieldBrief; ms: number } | { error: string } | null;

const asText = (name: string, b: FieldBrief) =>
  [
    `Field brief: ${name}`,
    '',
    `What changed: ${b.whatChanged}`,
    `Who it's for: ${b.whoFor}`,
    '',
    `30-second talk track: ${b.talkTrack}`,
    '',
    'Top customer questions:',
    ...b.questions.map((q, n) => `${n + 1}. ${q.q}\n   ${q.a}`),
    '',
    'What NOT to promise:',
    ...b.dontPromise.map((d) => `- ${d}`),
  ].join('\n');

/** Gated bars are green at or over the threshold and amber under it; others stay neutral. */
function Bar({ label, value, threshold }: { label: string; value: number; threshold?: number }) {
  const tone = threshold == null ? 'tIdle' : value >= threshold ? 'tOk' : 'tRisk';
  return (
    <div className={cx('fBar')}>
      <span>{label}</span>
      <span className={cx('meter')} role="img" aria-label={`${label}: ${value}%${threshold != null ? `, needs ${threshold}%` : ''}`}>
        <i className={cx(tone)} style={{ width: `${value}%` }} />
        {threshold != null && <em style={{ left: `${threshold}%` }} aria-hidden="true" />}
      </span>
      <b className={cx('num')}>{value}%</b>
    </div>
  );
}

export default function FieldReadiness({
  info,
  snap,
  agentAvailable,
  onRegenerate,
}: {
  info: LaunchInfo;
  snap: TrackerSnapshot;
  agentAvailable: boolean;
  /** Asks Claude for a new brief (passcode-guarded). Null when the person cancels. */
  onRegenerate: () => Promise<RegenerateResult>;
}) {
  const L = info.launch;
  const key = `${snap.source}:${L.id}`;
  const [written, setWritten] = useState<Record<string, Written>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const sampleId = SAMPLE_IDS[L.name];
  const mine = written[key];
  const savedKey = `saved:${sampleId}:${snap.asOf}`;
  const saved = written[savedKey];
  const shown = mine ?? saved;

  // Claude's saved brief for today's sample data, so every visitor sees a real one.
  useEffect(() => {
    if (!agentAvailable || !sampleId || written[savedKey]) return;
    const ctl = new AbortController();
    fetch(`/api/field-brief/sample?launch=${sampleId}&today=${snap.asOf}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { brief?: FieldBrief; ms?: number; asOf?: string } | null) => {
        if (j?.brief && j.asOf === snap.asOf) {
          const brief = j.brief;
          setWritten((w) => ({ ...w, [savedKey]: { brief, kind: 'saved', ms: j.ms ?? 0 } }));
        }
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [agentAvailable, sampleId, savedKey, snap.asOf, written]);

  useEffect(() => {
    setNote(null);
    setCopied(false);
  }, [key]);

  const brief = shown?.brief ?? templateFieldBrief(L, snap);
  const regenerate = async () => {
    setBusy(true);
    setNote(null);
    try {
      const r = await onRegenerate();
      if (r && 'brief' in r) setWritten((w) => ({ ...w, [key]: { brief: r.brief, kind: 'claude', ms: r.ms } }));
      else if (r) setNote(`Claude couldn't write it this time (${r.error}). Showing the previous brief.`);
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(asText(L.name, brief));
      setCopied(true);
    } catch {
      setNote('Copy is blocked in this browser. Select the text instead.');
    }
  };

  const stats = fieldStats(L);
  const gate = info.gates.find((g) => g.gate.key === 'field');

  const source =
    shown?.kind === 'saved'
      ? `Written by Claude earlier today in ${(shown.ms / 1000).toFixed(1)} s`
      : shown
        ? `Written by Claude just now in ${(shown.ms / 1000).toFixed(1)} s`
        : agentAvailable && sampleId
          ? 'Template for now. Claude’s version is loading…'
          : 'Template (no AI), built from the launch details and open risks';

  return (
    <div className={cx('cards2')}>
      <article className={cx('card', 'fieldBrief')} aria-labelledby="field-brief-title">
        <div className={cx('cardHead')}>
          <div>
            <h3 id="field-brief-title">Field brief</h3>
            <small>
              {source} · Sample brief
            </small>
          </div>
          <div className={cx('btns')}>
            {agentAvailable && (
              <button type="button" className={cx('go', busy && 'working')} disabled={busy} onClick={regenerate}>
                {busy ? 'Writing…' : 'Regenerate'}
              </button>
            )}
            <button type="button" className={cx('ghost')} onClick={copy}>
              {copied ? 'Copied' : 'Copy brief'}
            </button>
          </div>
        </div>
        {note && (
          <p className={cx('flag')} role="status">
            {note}
          </p>
        )}
        <div className={cx('fBody')} aria-busy={busy}>
          <h4>What changed</h4>
          <p>{brief.whatChanged}</p>
          <h4>Who it&apos;s for</h4>
          <p>{brief.whoFor}</p>
          <h4>30-second talk track</h4>
          <blockquote>{brief.talkTrack}</blockquote>
          <h4>What NOT to promise</h4>
          <ul>
            {brief.dontPromise.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
        <Details label={`Show the top ${brief.questions.length} customer questions`}>
          <ol className={cx('fQs')}>
            {brief.questions.map((q) => (
              <li key={q.q}>
                <b>{q.q}</b>
                <span>{q.a}</span>
              </li>
            ))}
          </ol>
        </Details>
        <small>A draft: sending it to the field needs PM approval.</small>
      </article>

      <div className={cx('card', 'fieldCheck')}>
        <div className={cx('cardHead')}>
          <div>
            <h3>Readiness check</h3>
            <small>Who opened the brief and finished training · Sample data</small>
          </div>
          {gate && <Status tone={STATE_TONE[gate.state]}>Field ready: {GATE_STATUS_LABEL[gate.state]}</Status>}
        </div>
        {stats ? (
          <ul className={cx('fTeams')}>
            {stats.map((t) => {
              const counted = FIELD_GATE_TEAMS.includes(t.team);
              return (
                <li key={t.team}>
                  <div className={cx('fTeamHead')}>
                    <b>{t.team === 'CS' ? <Term t="CS" /> : t.team}</b>
                    <small>
                      {t.people} people{counted ? ' · counts for Field ready' : ''}
                    </small>
                  </div>
                  <Bar label="Opened the brief" value={share(t.opened, t.people)} threshold={counted ? FIELD_THRESHOLD : undefined} />
                  <Bar label="Finished training" value={share(t.trained, t.people)} />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={cx('empty')}>No field brief has gone out for this launch yet.</p>
        )}
        <small>
          Field ready passes when {FIELD_THRESHOLD}%+ of Sales and of CS have opened the brief (the white mark).
        </small>
      </div>
    </div>
  );
}
