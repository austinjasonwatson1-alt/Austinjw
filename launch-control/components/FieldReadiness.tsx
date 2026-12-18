'use client';

import { useEffect, useState } from 'react';
import { GATE_STATUS_LABEL, type LaunchInfo } from '@/lib/readiness';
import { FIELD_GATE_TEAMS, FIELD_THRESHOLD, fieldStats, share } from '@/lib/readiness/field';
import { templateFieldBrief, type FieldBrief } from '@/lib/readiness/fieldBrief';
import type { TrackerSnapshot } from '@/lib/tracker/types';
import { cx } from './cx';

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

function Bar({ label, value, threshold }: { label: string; value: number; threshold?: number }) {
  return (
    <div className={cx('fBar')}>
      <span>{label}</span>
      <span className={cx('meter', 'fMeter', threshold != null && value < threshold && 'fLow')} role="img" aria-label={`${label}: ${value}%`}>
        <i style={{ width: `${value}%` }} />
        {threshold != null && <em style={{ left: `${threshold}%` }} aria-hidden="true" />}
      </span>
      <b>{value}%</b>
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

  return (
    <div className={cx('wrap', 'fieldGrid')}>
      <article className={cx('panel', 'fieldBrief')} aria-labelledby="field-brief-title">
        <div className={cx('lhead')}>
          <div>
            <h2 id="field-brief-title">Field brief · {L.name}</h2>
            <small>
              <span className={cx('pill', shown && 'ai')}>{shown ? 'Claude' : 'Template, no AI'}</span>{' '}
              {shown?.kind === 'saved'
                ? `written earlier today (saved run) in ${(shown.ms / 1000).toFixed(1)} s`
                : shown
                  ? `written just now in ${(shown.ms / 1000).toFixed(1)} s`
                  : agentAvailable && sampleId
                    ? 'Claude’s version is loading'
                    : 'built from the launch details and open risks'}
              {' · '}
              <span className={cx('fSample')}>Sample brief</span>
            </small>
          </div>
        </div>
        <div className={cx('fActions')}>
          {agentAvailable && (
            <button type="button" className={cx('go', busy && 'working')} disabled={busy} onClick={regenerate}>
              {busy ? 'Writing…' : 'Regenerate'}
            </button>
          )}
          <button type="button" className={cx('ghost')} onClick={copy}>
            {copied ? 'Copied' : 'Copy brief'}
          </button>
        </div>
        {note && (
          <p className={cx('fNote')} role="status">
            {note}
          </p>
        )}
        <div className={cx('fBody')} aria-busy={busy}>
          <h3>What changed</h3>
          <p>{brief.whatChanged}</p>
          <h3>Who it&apos;s for</h3>
          <p>{brief.whoFor}</p>
          <h3>30-second talk track</h3>
          <blockquote className={cx('fTalk')}>{brief.talkTrack}</blockquote>
          <h3>Top customer questions</h3>
          <ol className={cx('fQs')}>
            {brief.questions.map((q) => (
              <li key={q.q}>
                <b>{q.q}</b>
                <span>{q.a}</span>
              </li>
            ))}
          </ol>
          <h3>What NOT to promise</h3>
          <ul className={cx('fNo')}>
            {brief.dontPromise.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
        <p className={cx('how')}>
          A draft for Sales, CS and Support: sending it to the field needs PM approval. Claude writes it from the launch details
          and the tracker&apos;s open risks; Regenerate rewrites it from the data as it is now.
        </p>
      </article>

      <div className={cx('panel', 'fieldCheck')}>
        <div className={cx('lhead')}>
          <div>
            <h2>Readiness check</h2>
            <small>
              Who opened the brief and finished training · <span className={cx('fSample')}>Sample data</span>
            </small>
          </div>
          {gate && <span className={cx('statePill', gate.state)}>Field ready: {GATE_STATUS_LABEL[gate.state]}</span>}
        </div>
        {stats ? (
          <ul className={cx('fTeams')}>
            {stats.map((t) => {
              const counted = FIELD_GATE_TEAMS.includes(t.team);
              return (
                <li key={t.team}>
                  <div className={cx('fTeamHead')}>
                    <b>{t.team === 'CS' ? 'Customer success (CS)' : t.team}</b>
                    <small>{t.people} people{counted ? ' · counts for the gate' : ''}</small>
                  </div>
                  <Bar label="Opened the brief" value={share(t.opened, t.people)} threshold={counted ? FIELD_THRESHOLD : undefined} />
                  <Bar label="Finished training" value={share(t.trained, t.people)} />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={cx('how')}>No field brief has gone out for this launch yet.</p>
        )}
        <p className={cx('how')}>
          Field ready passes when {FIELD_THRESHOLD}%+ of Sales and of CS have opened the brief (the white mark). It counts in the
          launch&apos;s readiness score like any other gate, and is at risk from a week before go/no-go. Support is shown here;
          its readiness is also the support runbook gate.
          {gate && ` Now: ${gate.why}.`}
        </p>
      </div>
    </div>
  );
}
