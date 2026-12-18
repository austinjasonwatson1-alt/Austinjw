'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readSse } from '@/lib/agent/sse';
import { execUpdate } from '@/lib/brief/parse';
import { verifyBrief } from '@/lib/agent/verify';
import { localToday } from '@/lib/dates';
import {
  autofix,
  boardSummary,
  hygieneChecks,
  MINUTES_PER_SWEEP,
  callToDecision,
  catchUpTemplate,
  docsOutline,
  headsUpDraft,
  deliveryKpis,
  DECISION_LABEL,
  decisionUpdate,
  HEALTH_LABEL,
  MINUTES_PER_FIX,
  recommendation,
  type Decision,
  NEXT_STATUS,
  proposeAlerts,
  proposeFixes,
  rulesBrief,
  STATE_LABEL,
  AUTOMATION_LEVELS,
  DEFAULT_RULES,
  docsUpdateDraft,
  fieldBriefDraft,
  logStamp,
  shippedFlags,
  triggersFor,
  type RuleId,
  type FixAction,
} from '@/lib/readiness';
import { fmtDate } from '@/lib/dates';
import { demoSnapshot } from '@/lib/tracker/demo';
import { parseSnapshot } from '@/lib/tracker/validate';
import { shippedFeatures } from '@/lib/tracker/shipped';
import type { Issue, SourceKind, TrackerSnapshot } from '@/lib/tracker/types';
import BriefPanel, { type Brief } from './BriefPanel';
import Calendar from './Calendar';
import { cx } from './cx';
import GatesPanel from './GatesPanel';
import type { Recorded } from './DecisionBar';
import ApprovalsView from './ApprovalsView';
import AutomationsView from './AutomationsView';
import CatchUpView from './CatchUpView';
import OkrsView from './OkrsView';
import FieldReadiness, { type RegenerateResult } from './FieldReadiness';
import DeliveryKpis from './DeliveryKpis';
import { DRAFT_KIND_LABEL, type Draft, type DraftKind } from './DraftCard';
import HygienePanel, { type LogEntry } from './HygienePanel';
import PasscodeDialog from './PasscodeDialog';
import Tour, { type TourStep } from './Tour';
import DecisionBar from './DecisionBar';
import { Details, SectionHead, STATE_TONE, Status, Term } from './ui';

const TRACKER_TIMEOUT_MS = 5_000;
/** A little over the server's 45 s Claude deadline, so the server's own error arrives first. */
const AGENT_TIMEOUT_MS = 50_000;
const AGENT_RUNS_LABEL = '10 agent runs per hour';
const CACHE_KEY = (id: string) => `lc-brief-${id}`;
const SOURCE_KEY = 'lc-source';
/** sessionStorage: this browser session's clicks (drafts, approvals, decisions, sample-data edits) survive a reload. */
const SESSION_KEY = 'lc-session-v1';
const PASS_KEY = 'lc-pass';
/** localStorage: this browser dismissed the Start here panel (a per-viewer convenience only). */
const START_KEY = 'lc-start-here-dismissed';
const TOUR: TourStep[] = [
  { target: 'headline', title: 'The answer first', text: 'One line says how many launches are on track, and the line under it names the one that needs attention.' },
  { target: 'calendar', title: 'Every launch on one calendar', text: 'Each bar runs from today to launch and is built from its readiness gates: green is ready, a green ring is in progress, amber is at risk. The white tick is the go/no-go review. Click a launch to open it.' },
  { target: 'kpis', title: 'Numbers for leadership', text: 'Four delivery KPIs counted from the tracker today, each with a target and a status.' },
  { target: 'tabs', title: 'Three more views', text: 'Launches: the gates, the go/no-go brief and the decision for one launch. Field readiness: what shipped without telling Servicing, drafts waiting for approval, and the field brief for Sales, CS and Support. OKRs: how this work ladders up to company goals.' },
];

type Tab = 'overview' | 'launches' | 'field' | 'okrs';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'launches', label: 'Launches' },
  { id: 'field', label: 'Field readiness' },
  { id: 'okrs', label: 'OKRs' },
];
/** No hash is the Overview. Old links (#catch-up, #approvals, #board) land on their new homes. */
const tabFromHash = (h: string): Tab =>
  h === '#launches' || h === '#board'
    ? 'launches'
    : h === '#field' || h === '#catch-up' || h === '#approvals'
      ? 'field'
      : h === '#okrs'
        ? 'okrs'
        : 'overview';
/** Minutes a person would spend writing each draft by hand (estimates, labelled as such in the UI). */
const DRAFT_MINUTES: Record<DraftKind, number> = { docs: 30, heads: 15, catchup: 30, docsUpdate: 20, field: 30 };
/** Short ids (L1) read well in logs; Linear's project slugs don't, so use the name. */
const shortName = (l: { id: string; name: string }) => (/^[A-Z]\d+$/.test(l.id) ? l.id : l.name);

const minutes = (s: number) => `${Math.max(1, Math.ceil(s / 60))} min`;

const savedSource = (): SourceKind => {
  try {
    return localStorage.getItem(SOURCE_KEY) === 'linear' ? 'linear' : 'demo';
  } catch {
    return 'demo';
  }
};

const clock = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** Last good AI brief for a launch (PRD §6), shown as stale until the agent runs again. */
function cachedBrief(launchId: string): Brief | null {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY(launchId)) || 'null');
    if (c && typeof c.text === 'string') {
      return { launchId, kind: 'ai', text: c.text, at: String(c.at ?? ''), trace: [], stale: true };
    }
  } catch {
    /* storage blocked or corrupt: fall through to the rules brief */
  }
  return null;
}

async function fetchSnapshot(source: SourceKind, signal: AbortSignal): Promise<TrackerSnapshot> {
  const today = localToday();
  try {
    // The server enforces Linear's 5 s timeout; the browser allows a little more for the round trip.
    const res = await fetch(`/api/tracker?source=${source}&today=${today}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(TRACKER_TIMEOUT_MS + 2_000)]),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as TrackerSnapshot;
  } catch (e) {
    if (signal.aborted) throw e;
    return { ...demoSnapshot(today), notice: 'Couldn’t reach the server, so this is the built-in sample data.' };
  }
}

export default function LaunchControl() {
  const [rawSnap, setSnap] = useState<TrackerSnapshot | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [touring, setTouring] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [triggers, setTriggers] = useState<LogEntry[]>([]);
  /** Automation rules switched on or off for this session. */
  const [rules, setRules] = useState<Record<RuleId, boolean>>(DEFAULT_RULES);
  /** Session-only launch changes from triggers: early access flag and when docs got the source pack. Keyed "source:id". */
  const [launchOverrides, setLaunchOverrides] = useState<Record<string, { earlyAccess?: boolean; docsNoticeOn?: string }>>({});
  const [triggerNotes, setTriggerNotes] = useState<Record<string, string>>({});
  const snap = useMemo<TrackerSnapshot | null>(() => {
    if (!rawSnap) return null;
    const src = rawSnap.source;
    return { ...rawSnap, launches: rawSnap.launches.map((l) => ({ ...l, ...launchOverrides[`${src}:${l.id}`] })) };
  }, [rawSnap, launchOverrides]);
  const [source, setSource] = useState<SourceKind>('demo');
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [running, setRunning] = useState(false);
  const [agentAvailable, setAgentAvailable] = useState(false);
  const [passRequired, setPassRequired] = useState(false);
  const [dlg, setDlg] = useState<{ error?: string } | null>(null);
  const passRef = useRef<string | null>(null);
  const [startHere, setStartHere] = useState(true);
  const askResolve = useRef<((v: string | null) => void) | null>(null);
  const agentCtl = useRef<AbortController | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  /** Alerts sent this session ("source:alert:ISSUE"), hidden from the review list so nobody is chased twice. */
  const [alerted, setAlerted] = useState<Set<string>>(new Set());
  /** Decisions recorded this session, keyed "source:launchId". */
  const [decisions, setDecisions] = useState<Record<string, Recorded>>({});
  /** Demo data exactly as loaded (no ticket edits or fixes yet): the saved agent briefs still match it. */
  const [pristine, setPristine] = useState(true);
  const [samples, setSamples] = useState<Record<string, Brief>>({});
  const [saved, setSaved] = useState(0);
  const loadCtl = useRef<AbortController | null>(null);

  const load = useCallback(async (src: SourceKind) => {
    loadCtl.current?.abort();
    const ctl = (loadCtl.current = new AbortController());
    setLoading(true);
    try {
      const s = await fetchSnapshot(src, ctl.signal);
      setSnap(s);
      setSel((cur) => (cur && s.launches.some((l) => l.id === cur) ? cur : (boardSummary(s).hotId ?? s.launches[0]?.id ?? null)));
    } catch {
      /* superseded by a newer load */
    } finally {
      if (loadCtl.current === ctl) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Demo data is the default; a returning visitor gets the source they last chose.
    const src = savedSource();
    setSource(src);
    load(src);
    return () => loadCtl.current?.abort();
  }, [load]);

  // Tabs are routed by location.hash; no hash is the Overview, the default.
  useEffect(() => {
    const sync = () => setTab(tabFromHash(window.location.hash));
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const goTab = (t: Tab) => {
    const url = t === 'overview' ? window.location.pathname + window.location.search : `#${t}`;
    window.history.pushState(null, '', url);
    setTab(t);
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    fetch('/api/brief', { signal: AbortSignal.timeout(TRACKER_TIMEOUT_MS) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        setAgentAvailable(Boolean(j?.available));
        setPassRequired(Boolean(j?.passcodeRequired));
      })
      .catch(() => setAgentAvailable(false));
    return () => agentCtl.current?.abort();
  }, []);

  useEffect(() => {
    try {
      if (localStorage.getItem(START_KEY)) setStartHere(false);
    } catch {
      /* storage blocked: show it */
    }
  }, []);
  const dismissStartHere = () => {
    setStartHere(false);
    try {
      localStorage.setItem(START_KEY, '1');
    } catch {
      /* hidden for this visit only */
    }
  };

  useEffect(() => {
    try {
      passRef.current = sessionStorage.getItem(PASS_KEY);
    } catch {
      /* storage blocked: we'll ask */
    }
  }, []);

  const askPasscode = (error?: string) =>
    new Promise<string | null>((resolve) => {
      askResolve.current = resolve;
      setDlg({ error });
    });
  const closeDialog = (value: string | null) => {
    setDlg(null);
    askResolve.current?.(value);
    askResolve.current = null;
  };

  /**
   * POST with the demo passcode. Asks for it first if needed, and again (up to 3 tries) if the
   * server rejects it. Resolves to null if the person cancels.
   */
  const postGuarded = async (url: string, body: unknown, signal: AbortSignal): Promise<Response | null> => {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (passRequired && !passRef.current) {
        const p = await askPasscode(attempt ? 'That passcode didn’t work. Try again.' : undefined);
        if (!p) return null;
        passRef.current = p;
        try {
          sessionStorage.setItem(PASS_KEY, p);
        } catch {
          /* keep it in memory only */
        }
      }
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(passRef.current ? { 'x-demo-passcode': passRef.current } : {}) },
        body: JSON.stringify(body),
        signal,
      });
      if (res.status !== 401) return res;
      passRef.current = null;
      try {
        sessionStorage.removeItem(PASS_KEY);
      } catch {
        /* nothing stored */
      }
      if (!passRequired) setPassRequired(true); // server config changed since load
    }
    return null;
  };

  const stopAgent = () => {
    agentCtl.current?.abort();
    agentCtl.current = null;
    setRunning(false);
  };

  /** Field brief "Regenerate": Claude rewrites it from the data as it is now (passcode-guarded). */
  const regenerateFieldBrief = async (launch: { id: string }): Promise<RegenerateResult> => {
    if (!snap) return null;
    const body = snap.source === 'linear' ? { launchId: launch.id, source: 'linear', asOf: snap.asOf } : { launchId: launch.id, snapshot: snap };
    try {
      const res = await postGuarded('/api/field-brief', body, AbortSignal.timeout(50_000));
      if (!res) return null;
      const j = (await res.json().catch(() => ({}))) as { brief?: RegenerateResult; error?: string };
      if (res.ok && j && 'brief' in j) return j as RegenerateResult;
      return { error: j.error ?? `http_${res.status}` };
    } catch {
      return { error: 'timeout' };
    }
  };

  // Visitors without the passcode still see Claude's work: a saved agent run for the untouched demo data.
  useEffect(() => {
    if (!snap || snap.source !== 'demo' || !pristine || !sel || !agentAvailable) return;
    const key = `${snap.asOf}:${sel}`;
    if (samples[key]) return;
    const launch = snap.launches.find((l) => l.id === sel);
    if (!launch) return;
    const ctl = new AbortController();
    fetch(`/api/brief/sample?launch=${encodeURIComponent(sel)}&today=${snap.asOf}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { text?: string; ms?: number; toolCalls?: number; trace?: string[]; asOf?: string } | null) => {
        if (!j?.text || j.asOf !== snap.asOf) return;
        const text = j.text;
        setSamples((m) => ({
          ...m,
          [key]: {
            launchId: sel,
            kind: 'ai',
            text,
            at: '',
            trace: j.trace ?? [],
            saved: true,
            meta: { ms: j.ms ?? 0, toolCalls: j.toolCalls ?? 0 },
            check: verifyBrief(text, snap, launch),
            checkedAgainst: 'sample data',
          },
        }));
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [snap, sel, pristine, agentAvailable, samples]);

  // Restore this session's clicks once the first snapshot arrives (same day only), then keep saving them.
  const restored = useRef(false);
  useEffect(() => {
    if (!rawSnap || restored.current) return;
    restored.current = true;
    try {
      const b = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (!b || b.asOf !== rawSnap.asOf) return;
      if (b.source === 'demo' && rawSnap.source === 'demo' && !b.pristine) {
        const edited = parseSnapshot({ ...rawSnap, issues: b.issues });
        if (edited) {
          setSnap((cur) => cur && { ...cur, issues: edited.issues });
          setPristine(false);
        }
      }
      if (Array.isArray(b.drafts)) setDrafts(b.drafts);
      if (Array.isArray(b.triggers)) setTriggers(b.triggers);
      if (b.rules) setRules({ ...DEFAULT_RULES, ...b.rules });
      if (b.launchOverrides) setLaunchOverrides(b.launchOverrides);
      if (b.triggerNotes) setTriggerNotes(b.triggerNotes);
      if (b.decisions) setDecisions(b.decisions);
      if (Array.isArray(b.alerted)) setAlerted(new Set(b.alerted));
      if (Array.isArray(b.log)) setLog(b.log);
      if (typeof b.saved === 'number') setSaved(b.saved);
    } catch {
      /* nothing saved, or storage blocked */
    }
  }, [rawSnap]);
  useEffect(() => {
    if (!rawSnap || !restored.current) return;
    try {
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          asOf: rawSnap.asOf,
          source: rawSnap.source,
          pristine,
          issues: rawSnap.source === 'demo' && !pristine ? rawSnap.issues : undefined,
          drafts,
          triggers,
          rules,
          launchOverrides,
          triggerNotes,
          decisions,
          alerted: [...alerted],
          log,
          saved,
        }),
      );
    } catch {
      /* storage full or blocked: the session just won't survive a reload */
    }
  }, [rawSnap, pristine, drafts, triggers, rules, launchOverrides, triggerNotes, decisions, alerted, log, saved]);

  const summary = useMemo(() => (snap ? boardSummary(snap) : null), [snap]);
  const shipped = useMemo(() => (snap ? shippedFeatures(snap.asOf) : []), [snap?.asOf]);
  const kpis = useMemo(() => (snap ? deliveryKpis(snap) : []), [snap]);
  const checks = useMemo(() => (snap ? hygieneChecks(snap.issues, snap.asOf) : []), [snap]);
  const proposed = useMemo(() => (snap ? proposeFixes(snap) : { fixes: [], unlinked: 0 }), [snap]);
  /** Manual work waiting right now, from the data on screen: one sweep per launch, plus each proposed fix and alert. */
  const waiting = useMemo(() => {
    if (!snap) return { minutes: 0, sweeps: 0, fixes: 0, alerts: 0 };
    const alerts = snap.launches.reduce((n, l) => n + proposeAlerts(snap, l).alerts.length, 0);
    const sweeps = snap.launches.length;
    const fixes = proposed.fixes.length;
    return { minutes: sweeps * MINUTES_PER_SWEEP + (fixes + alerts) * MINUTES_PER_FIX, sweeps, fixes, alerts };
  }, [snap, proposed]);

  const addLog = (entries: FixAction[]) => {
    const at = clock();
    // Newest first, like the prototype's log.
    setLog((l) => [...entries.map((e) => ({ at, text: e.text })).reverse(), ...l]);
    setSaved((m) => m + entries.reduce((a, e) => a + e.minutes, 0));
  };

  if (!snap || !summary) {
    return (
      <section className={cx('band')}>
        <div className={cx('wrap', 'pageHead')}>
          <h1>Loading launch readiness…</h1>
          <p className={cx('lede')}>Reading the tracker. This takes a second.</p>
        </div>
      </section>
    );
  }

  /** True only when the data on screen really came from Linear (not a demo fallback). */
  const live = snap.source === 'linear';
  const info = summary.infos.find((x) => x.launch.id === sel) ?? summary.infos[0];
  const L = info?.launch;

  let shown: Brief | null = null;
  if (L) {
    if (brief && brief.launchId === L.id) shown = brief.kind === 'rules' ? { ...brief, text: rulesBrief(L, snap) } : brief;
    else
      shown =
        cachedBrief(L.id) ??
        (snap.source === 'demo' && pristine ? samples[`${snap.asOf}:${L.id}`] : undefined) ?? {
          launchId: L.id,
          kind: 'rules',
          text: rulesBrief(L, snap),
          at: clock(),
          trace: [],
        };
  }

  const switchSource = (src: SourceKind) => {
    if (src === source) return;
    try {
      localStorage.setItem(SOURCE_KEY, src);
    } catch {
      /* storage blocked: choice lasts for this page view */
    }
    stopAgent();
    setBrief(null);
    setSource(src);
    load(src);
  };

  const select = (id: string) => {
    if (id === sel) return;
    stopAgent();
    setSel(id);
    setBrief(null);
  };

  /**
   * Automatic trigger: a ticket moved to In review, or a launch moved to early access. Drafts a docs source pack
   * and a Servicing heads-up for that launch. Nothing is sent: both wait in Approvals.
   */
  const fireTrigger = (s: TrackerSnapshot, launchId: string, reason: string) => {
    const launch = s.launches.find((l) => l.id === launchId);
    if (!launch) return;
    const key = `${s.source}:${launch.id}`;
    const at = logStamp(s.asOf);
    if (!rules.review) {
      setTriggers((t) => [{ at, text: `${shortName(launch)} ${reason}; the rule is off, nothing drafted` }, ...t]);
      return;
    }
    if (drafts.some((d) => d.launchId === key && d.status === 'pending' && (d.kind === 'docs' || d.kind === 'heads'))) {
      setTriggers((t) => [{ at, text: `${shortName(launch)} ${reason}; drafts already waiting for approval` }, ...t]);
      setTriggerNotes((n) => ({ ...n, [key]: 'Drafts for this launch are already waiting for approval on the Field readiness tab.' }));
      return;
    }
    const stamp = Date.now();
    const made: Draft[] = [
      { id: `${key}:docs:${stamp}`, kind: 'docs', launchId: key, title: `${launch.name}: docs source pack`, text: docsOutline(launch, s), createdAt: at, status: 'pending', source: 'template' },
      { id: `${key}:heads:${stamp}`, kind: 'heads', launchId: key, title: `${launch.name}: Servicing heads-up`, text: headsUpDraft(launch, s), createdAt: at, status: 'pending', source: 'template' },
    ];
    setDrafts((d) => [...made, ...d]);
    setTriggers((t) => [{ at, text: `${shortName(launch)} ${reason}, docs source pack and heads-up created, waiting for approval` }, ...t]);
    if (!launch.docsNoticeOn) setLaunchOverrides((o) => ({ ...o, [key]: { ...o[key], docsNoticeOn: s.asOf } }));
    setTriggerNotes((n) => ({ ...n, [key]: 'Drafted a docs source pack and a Servicing heads-up. Both are waiting for approval on the Field readiness tab.' }));
  };

  /** Rules 1 and 2: a ticket reached Done, or the launch's last gate passed. Drafts only; a PM approves each one. */
  const runStatusTriggers = (before: TrackerSnapshot, after: TrackerSnapshot, issueId: string) => {
    const issue = after.issues.find((i) => i.id === issueId);
    const launch = issue?.launchId ? after.launches.find((l) => l.id === issue.launchId) : undefined;
    if (!issue || !launch) return;
    const t = triggersFor(launch, issueId, before, after);
    const key = `${after.source}:${launch.id}`;
    const at = logStamp(after.asOf);
    const stamp = Date.now();
    const made: Draft[] = [];
    const lines: LogEntry[] = [];
    if (t.done) {
      if (!rules.done) lines.push({ at, text: `${issue.id} moved to Done; the rule is off, nothing drafted` });
      else {
        made.push({ id: `${key}:docsUpdate:${issue.id}:${stamp}`, kind: 'docsUpdate', launchId: key, title: `${launch.name}: docs update for ${issue.id}`, text: docsUpdateDraft(launch, issue, after), createdAt: at, status: 'pending', source: 'template' });
        const fieldWaiting = drafts.some((d) => d.launchId === key && d.kind === 'field' && d.status === 'pending');
        if (!fieldWaiting)
          made.push({ id: `${key}:field:${stamp}`, kind: 'field', launchId: key, title: `${launch.name}: field brief`, text: fieldBriefDraft(launch, after), createdAt: at, status: 'pending', source: 'template' });
        lines.push({
          at,
          text: `${issue.id} moved to Done, docs draft${fieldWaiting ? '' : ' and field brief'} created, waiting for approval${fieldWaiting ? ' (a field brief for this launch is already waiting)' : ''}`,
        });
      }
    }
    if (t.allReady) {
      if (!rules.ready) lines.push({ at, text: `${shortName(launch)} passed every readiness gate; the rule is off, nothing drafted` });
      else {
        made.push({ id: `${key}:heads:ready:${stamp}`, kind: 'heads', launchId: key, title: `${launch.name}: Servicing heads-up (all gates passed)`, text: headsUpDraft(launch, after), createdAt: at, status: 'pending', source: 'template' });
        lines.push({ at, text: `${shortName(launch)} passed every readiness gate, Servicing heads-up created, waiting for approval` });
      }
    }
    if (made.length) setDrafts((d) => [...made, ...d]);
    if (lines.length) setTriggers((x) => [...lines.reverse(), ...x]);
  };

  const markEarlyAccess = (launchId: string) => {
    const key = `${snap.source}:${launchId}`;
    setLaunchOverrides((o) => ({ ...o, [key]: { ...o[key], earlyAccess: true } }));
    fireTrigger(snap, launchId, 'moved to early access');
  };

  const approveDraft = (id: string) => {
    const d = drafts.find((x) => x.id === id);
    if (!d) return;
    setDrafts((all) => all.map((x) => (x.id === id ? { ...x, status: 'approved' } : x)));
    // Catch-up notes logged their time when drafted; trigger drafts count once a PM approves them.
    addLog([{ text: `Approved ${DRAFT_KIND_LABEL[d.kind].toLowerCase()}: ${d.title} (ready to share, not sent)`, minutes: d.kind === 'catchup' ? 0 : DRAFT_MINUTES[d.kind] }]);
  };
  const discardDraft = (id: string) => {
    const d = drafts.find((x) => x.id === id);
    if (!d) return;
    setDrafts((all) => all.map((x) => (x.id === id ? { ...x, status: 'discarded' } : x)));
    addLog([{ text: `Discarded ${DRAFT_KIND_LABEL[d.kind].toLowerCase()}: ${d.title}`, minutes: 0 }]);
  };

  /** Changes one ticket's status on the sample data and runs the trigger rules on the change. */
  const setIssueStatus = (id: string, status: Issue['status']) => {
    setPristine(false);
    const next: TrackerSnapshot = { ...snap, issues: snap.issues.map((i) => (i.id === id ? { ...i, status, updatedAt: snap.asOf } : i)) };
    const cur = snap.issues.find((i) => i.id === id);
    if (cur?.launchId && status === 'in_review' && cur.status !== 'in_review') fireTrigger(next, cur.launchId, `ticket ${id} moved to In review`);
    runStatusTriggers(snap, next, id);
    setSnap((s) => s && { ...s, issues: s.issues.map((i) => (i.id === id ? { ...i, status, updatedAt: s.asOf } : i)) });
    // A live agent brief is kept and marked stale; a saved sample no longer applies, so the rules brief takes over.
    if (shown?.kind === 'ai' && !shown.saved) setBrief({ ...shown, stale: true });
  };
  const cycleStatus = (id: string) => {
    const cur = snap.issues.find((i) => i.id === id);
    if (cur) setIssueStatus(id, NEXT_STATUS[cur.status]);
  };

  const rulesFallback = (trace: string, logText: string) => {
    if (!L) return;
    setBrief({ launchId: L.id, kind: 'rules', text: rulesBrief(L, snap), at: clock(), trace: [trace] });
    addLog([{ text: logText, minutes: MINUTES_PER_SWEEP }]);
  };

  const runAgent = async () => {
    if (!L) return;
    if (!agentAvailable) {
      rulesFallback(
        'Claude is not available in this view, so the rules engine wrote this brief.',
        `Readiness check on ${L.name} (rules engine)`,
      );
      return;
    }
    if (passRequired && !passRef.current) {
      const p = await askPasscode();
      if (!p) return;
      passRef.current = p;
      try {
        sessionStorage.setItem(PASS_KEY, p);
      } catch {
        /* keep it in memory only */
      }
    }
    stopAgent();
    const ctl = (agentCtl.current = new AbortController());
    const launch = L;
    const trace: string[] = [];
    const base = { launchId: launch.id, kind: 'ai' as const, at: clock(), stale: false };
    setRunning(true);
    setBrief({ ...base, text: '', trace: [] });
    let failure = 'error';
    try {
      const res = await postGuarded(
        '/api/brief',
        // Live data: the server reads Linear itself. Demo: send what's on screen.
        live ? { launchId: launch.id, source: 'linear', asOf: snap.asOf } : { launchId: launch.id, snapshot: snap },
        AbortSignal.any([ctl.signal, AbortSignal.timeout(AGENT_TIMEOUT_MS)]),
      );
      if (!res) {
        // Passcode cancelled: put back whatever brief was showing and run nothing.
        setBrief(null);
        return;
      }
      if (res.status === 429) {
        const j = (await res.json().catch(() => ({}))) as { retryAfter?: number };
        failure = `rate limit: ${AGENT_RUNS_LABEL}, try again in ${minutes(j.retryAfter ?? 3600)}`;
        throw new Error(failure);
      }
      if (!res.ok || !res.body) throw new Error(`http_${res.status}`);
      for await (const { event, data } of readSse(res.body)) {
        const d = data as { label?: string; text?: string; code?: string; ms?: number; toolCalls?: number };
        if (event === 'tool' && d.label) {
          trace.push(d.label);
          setBrief((b) => (b && b.launchId === launch.id ? { ...b, trace: [...trace] } : b));
        } else if (event === 'text' && typeof d.text === 'string') {
          setBrief((b) => (b && b.launchId === launch.id ? { ...b, text: d.text! } : b));
        } else if (event === 'done' && typeof d.text === 'string') {
          const at = clock();
          setBrief({
            ...base,
            at,
            text: d.text,
            trace: [...trace],
            meta: { ms: d.ms ?? 0, toolCalls: d.toolCalls ?? trace.length },
            // In live mode the server read Linear moments ago; the screen's snapshot is the same data.
            check: verifyBrief(d.text, snap, launch),
            checkedAgainst: live ? 'Linear' : 'sample data',
          });
          try {
            localStorage.setItem(CACHE_KEY(launch.id), JSON.stringify({ text: d.text, at }));
          } catch {
            /* storage blocked: brief still shows */
          }
          addLog([{ text: `Readiness agent briefed ${launch.name}`, minutes: MINUTES_PER_SWEEP }]);
          return;
        } else if (event === 'error') {
          failure = d.code || 'error';
          throw new Error(failure);
        }
      }
      throw new Error('ended_early');
    } catch (e) {
      if (ctl.signal.aborted) return; // superseded by a launch switch or reset
      if (failure === 'error' && e instanceof DOMException && e.name === 'TimeoutError') failure = 'timeout';
      else if (failure === 'error' && e instanceof TypeError) failure = navigator.onLine === false ? 'offline' : 'network';
      else if (failure === 'error' && e instanceof Error) failure = e.message || 'error';
      rulesFallback(
        `Claude didn't answer (${failure}), so the rules engine wrote this brief.`,
        `Readiness check on ${launch.name} (rules engine fallback)`,
      );
    } finally {
      if (agentCtl.current === ctl) {
        agentCtl.current = null;
        setRunning(false);
      }
    }
  };

  const fix = () => {
    setPristine(false);
    const r = autofix(snap);
    setSnap({ ...snap, issues: r.issues });
    addLog(r.actions);
  };

  /** Linear mode: write the confirmed fixes, log the outcome, then reload from Linear. */
  const applyLinearFixes = async (ids: string[]): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await postGuarded('/api/hygiene/apply', { asOf: snap.asOf, fixIds: ids }, AbortSignal.timeout(60_000));
      if (!res) return { ok: false, message: 'Nothing was written: the passcode was not entered.' };
      const j = (await res.json().catch(() => ({}))) as {
        results?: { ok: boolean; text: string; id: string; error?: string }[];
        skipped?: string[];
        error?: string;
        retryAfter?: number;
      };
      if (!res.ok || !j.results) {
        const why =
          j.error === 'rate_limited'
            ? `too many changes from this network this hour; try again in ${minutes(j.retryAfter ?? 3600)}`
            : j.error === 'linear_unavailable'
              ? 'Linear didn’t answer'
              : j.error === 'linear_not_configured'
                ? 'Linear isn’t configured on this server'
                : (j.error ?? `HTTP ${res.status}`);
        addLog([{ text: `Linear fixes not applied: ${why}`, minutes: 0 }]);
        return { ok: false, message: `Nothing was written: ${why}.` };
      }
      const good = j.results.filter((r) => r.ok);
      const bad = j.results.filter((r) => !r.ok);
      const entries: FixAction[] = [
        ...good.map((r) => ({ text: `${r.text} in Linear`, minutes: MINUTES_PER_FIX })),
        ...bad.map((r) => ({ text: `Couldn’t apply in Linear: ${r.text} (${r.error ?? 'error'})`, minutes: 0 })),
      ];
      if (j.skipped?.length) entries.push({ text: `Skipped ${j.skipped.length} fix${j.skipped.length > 1 ? 'es' : ''} already handled in Linear`, minutes: 0 });
      if (proposed.unlinked) entries.push({ text: `Left ${proposed.unlinked} unlinked ticket${proposed.unlinked > 1 ? 's' : ''} for a human to triage`, minutes: 0 });
      addLog(entries);
      await load('linear');
      return {
        ok: !bad.length,
        message: `Wrote ${good.length} fix${good.length === 1 ? '' : 'es'} to Linear${bad.length ? `; ${bad.length} failed (see log)` : ''}${j.skipped?.length ? `; ${j.skipped.length} already handled` : ''}.`,
      };
    } catch {
      addLog([{ text: 'Linear fixes not applied: the request failed', minutes: 0 }]);
      return { ok: false, message: 'Nothing was confirmed as written: the request failed. Refresh to check Linear.' };
    }
  };

  const sendAlerts = async (ids: string[]): Promise<{ ok: boolean; message: string }> => {
    if (!L) return { ok: false, message: 'No launch selected.' };
    const all = proposeAlerts(snap, L).alerts;
    const mark = (sent: string[]) => setAlerted((s) => new Set([...s, ...sent.map((id) => `${snap.source}:${id}`)]));
    if (!live) {
      const sent = all.filter((a) => ids.includes(a.id));
      addLog(sent.map((a) => ({ text: `Alerted ${a.logText}`, minutes: MINUTES_PER_FIX })));
      mark(sent.map((a) => a.id));
      return { ok: true, message: `Logged ${sent.length} alert${sent.length === 1 ? '' : 's'} (sample data: nothing was sent).` };
    }
    try {
      const res = await postGuarded('/api/alerts/send', { launchId: L.id, asOf: snap.asOf, alertIds: ids }, AbortSignal.timeout(60_000));
      if (!res) return { ok: false, message: 'Nothing was sent: the passcode was not entered.' };
      const j = (await res.json().catch(() => ({}))) as {
        results?: { ok: boolean; text: string; id: string; error?: string }[];
        skipped?: string[];
        error?: string;
        retryAfter?: number;
      };
      if (!res.ok || !j.results) {
        const why = j.error === 'rate_limited' ? `too many sends from this network; try again in ${minutes(j.retryAfter ?? 3600)}` : j.error === 'linear_unavailable' ? 'Linear didn’t answer' : (j.error ?? `HTTP ${res.status}`);
        addLog([{ text: `Risk alerts not sent: ${why}`, minutes: 0 }]);
        return { ok: false, message: `Nothing was sent: ${why}.` };
      }
      const good = j.results.filter((r) => r.ok);
      const bad = j.results.filter((r) => !r.ok);
      addLog([
        ...good.map((r) => ({ text: `Alerted ${r.text} in Linear`, minutes: MINUTES_PER_FIX })),
        ...bad.map((r) => ({ text: `Didn’t alert ${r.text}: ${r.error ?? 'error'}`, minutes: 0 })),
      ]);
      mark([...good, ...bad.filter((r) => /already alerted/.test(r.error ?? ''))].map((r) => r.id));
      const dup = bad.filter((r) => /already alerted/.test(r.error ?? '')).length;
      return {
        ok: bad.length === dup,
        message: `Sent ${good.length} alert${good.length === 1 ? '' : 's'} to Linear${dup ? `; ${dup} already alerted in the last 24 h` : ''}${bad.length - dup ? `; ${bad.length - dup} failed (see log)` : ''}${j.skipped?.length ? `; ${j.skipped.length} no longer at risk` : ''}.`,
      };
    } catch {
      addLog([{ text: 'Risk alerts not sent: the request failed', minutes: 0 }]);
      return { ok: false, message: 'Nothing was confirmed as sent: the request failed.' };
    }
  };

  const recordDecision = async (d: Decision, note: string): Promise<{ ok: boolean; message: string }> => {
    if (!L || !shown) return { ok: false, message: 'No launch selected.' };
    const key = `${snap.source}:${L.id}`;
    const exec = execUpdate(shown.text);
    const label = DECISION_LABEL[d];
    if (!live) {
      setDecisions((m) => ({ ...m, [key]: { decision: d, at: clock(), posted: false } }));
      addLog([{ text: `Recorded go/no-go for ${L.name}: ${label} (sample data: not posted)`, minutes: 0 }]);
      return { ok: true, message: 'Recorded.' };
    }
    try {
      const res = await postGuarded('/api/decision', { launchId: L.id, asOf: snap.asOf, decision: d, note, execUpdate: exec }, AbortSignal.timeout(30_000));
      if (!res) return { ok: false, message: 'Nothing was posted: the passcode was not entered.' };
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; health?: keyof typeof HEALTH_LABEL; error?: string; retryAfter?: number };
      if (!res.ok || !j.ok) {
        const why = j.error === 'rate_limited' ? `too many posts from this network; try again in ${minutes(j.retryAfter ?? 3600)}` : j.error === 'linear_unavailable' || j.error === 'linear_write_failed' ? 'Linear didn’t accept it' : (j.error ?? `HTTP ${res.status}`);
        addLog([{ text: `Go/no-go for ${L.name} not posted: ${why}`, minutes: 0 }]);
        return { ok: false, message: `Nothing was posted: ${why}.` };
      }
      setDecisions((m) => ({ ...m, [key]: { decision: d, at: clock(), posted: true, url: j.url } }));
      addLog([{ text: `Posted go/no-go for ${L.name} to Linear: ${label}${j.health ? ` (health: ${HEALTH_LABEL[j.health]})` : ''}`, minutes: 0 }]);
      return { ok: true, message: 'Posted.' };
    } catch {
      addLog([{ text: `Go/no-go for ${L.name} not posted: the request failed`, minutes: 0 }]);
      return { ok: false, message: 'Nothing was confirmed as posted: the request failed.' };
    }
  };

  /** One catch-up note for Servicing: Claude when available (passcode-guarded), the template otherwise. Always a draft. */
  const draftCatchUp = async () => {
    const missed = shipped.filter((f) => !f.headsUpSent);
    let text = '';
    let source: Draft['source'] = 'template';
    let note: string | undefined;
    if (agentAvailable) {
      try {
        const res = await postGuarded('/api/catchup', { today: snap.asOf }, AbortSignal.timeout(45_000));
        if (!res) note = 'Template draft: no passcode was entered, so Claude did not run.';
        else {
          const j = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
          if (res.ok && j.text) {
            text = j.text;
            source = 'ai';
          } else note = `Claude didn't answer (${j.error ?? `HTTP ${res.status}`}), so this is the template.`;
        }
      } catch {
        note = "Claude didn't answer (network), so this is the template.";
      }
    } else note = 'Claude is not available here, so this is the template.';
    if (!text) text = catchUpTemplate(shipped, snap.asOf);
    const d: Draft = {
      id: `catchup:${Date.now()}`,
      kind: 'catchup',
      title: `Catch-up note: ${missed.length} feature${missed.length === 1 ? '' : 's'} Servicing wasn't told about`,
      text,
      createdAt: clock(),
      status: 'pending',
      source,
      note,
    };
    setDrafts((all) => [d, ...all.map((x) => (x.kind === 'catchup' && x.status === 'pending' ? { ...x, status: 'discarded' as const } : x))]);
    addLog([{ text: `Drafted catch-up note for Servicing (${missed.length} features, ${source === 'ai' ? 'Claude' : 'template'})`, minutes: DRAFT_MINUTES.catchup }]);
  };

  const reset = () => {
    stopAgent();
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* storage blocked */
    }
    setDrafts([]);
    setTriggers([]);
    setLaunchOverrides({});
    setTriggerNotes({});
    setAlerted(new Set());
    setDecisions({});
    setPristine(true);
    try {
      snap.launches.forEach((l) => localStorage.removeItem(CACHE_KEY(l.id)));
    } catch {
      /* storage blocked */
    }
    setBrief(null);
    setLog([]);
    setSaved(0);
    load('demo');
  };

  const byDays = summary.infos.slice().sort((a, b) => a.daysOut - b.daysOut);
  const onTrack = summary.infos.filter((x) => x.state !== 'risk').length;
  const hot = summary.infos.find((x) => x.launch.id === summary.hotId);
  const fieldReady = summary.infos.filter((x) => x.gates.some((g) => g.gate.kind === 'field' && g.state === 'ready')).length;
  const pending = drafts.filter((d) => d.status === 'pending').length;
  const SIM_ORDER: Issue['status'][] = ['in_review', 'in_progress', 'backlog', 'blocked'];
  const simIssue = L
    ? snap.issues.filter((i) => i.launchId === L.id && i.status !== 'done').sort((a, b) => SIM_ORDER.indexOf(a.status) - SIM_ORDER.indexOf(b.status))[0]
    : undefined;
  const autoLog = rules.shipped ? [...triggers, ...shippedFlags(shipped)] : triggers;
  const openLaunch = (id: string) => {
    select(id);
    goTab('launches');
  };
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const picker = (
    <label className={cx('picker')}>
      <span>Launch</span>
      <select value={L?.id ?? ''} onChange={(e) => select(e.target.value)}>
        {byDays.map((x) => (
          <option key={x.launch.id} value={x.launch.id}>
            {x.launch.name} ({STATE_LABEL[x.state]})
          </option>
        ))}
      </select>
    </label>
  );

  const launchHeadline = !info
    ? 'No launches to show yet'
    : info.risk
      ? `${info.launch.name}: ${info.risk} of ${info.n} gates need action`
      : info.ready === info.n
        ? `${info.launch.name}: every gate is ready`
        : `${info.launch.name}: on track, ${info.ready} of ${info.n} gates ready`;

  return (
    <>
      <header className={cx('topbar')}>
        <div className={cx('topin')}>
          <a className={cx('brand')} href="/">
            <svg viewBox="0 0 64 64" aria-hidden="true">
              <rect width="64" height="64" rx="14" fill="#0f2f52" />
              <rect x="10" y="26" width="9" height="12" rx="2" fill="#8fd3ff" />
              <rect x="21" y="26" width="9" height="12" rx="2" fill="#8fd3ff" />
              <rect x="32" y="26" width="9" height="12" rx="2" fill="#8fd3ff" />
              <rect x="44" y="21" width="15" height="15" transform="rotate(45 51.5 32)" fill="#0f2f52" stroke="#fff" strokeWidth="3.5" />
            </svg>
            <span>
              <b>Launch Control</b>
              <small>Launch readiness and go/no-go</small>
            </span>
          </a>
          <div className={cx('topright')}>
            <span className={cx('toggle')} role="group" aria-label="Data source">
              <button type="button" aria-pressed={source === 'linear'} onClick={() => switchSource('linear')}>
                Live (Linear)
              </button>
              <button type="button" aria-pressed={source === 'demo'} onClick={() => switchSource('demo')}>
                Sample data
              </button>
            </span>
            {source === 'linear' && (
              <button type="button" className={cx('linkish')} onClick={() => load('linear')} disabled={loading}>
                {loading ? 'Loading…' : 'Refresh'}
              </button>
            )}
            {source === 'demo' && loading && <span role="status">Loading…</span>}
            <a className={cx('linkish')} href="/one-pager">
              One-pager
            </a>
          </div>
        </div>
      </header>

      <nav className={cx('tabs')} aria-label="Views" data-tour="tabs">
        <div className={cx('tabsIn')}>
          {TABS.map((t) => {
            const n = t.id === 'field' ? pending : 0;
            return (
              <button key={t.id} type="button" className={cx('tab')} aria-current={tab === t.id ? 'page' : undefined} onClick={() => goTab(t.id)}>
                {t.label}
                {n > 0 && (
                  <span className={cx('tabCount')} aria-label={`${n} waiting for approval`}>
                    {n}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <main>
        {snap.notice && (
          <div className={cx('wrap')}>
            <p className={cx('notice')} role="status">
              {snap.notice}
            </p>
          </div>
        )}

        {tab === 'overview' && (
          <section className={cx('band')}>
            <div className={cx('wrap')}>
              {startHere && (
                <aside className={cx('startHere')} aria-label="Start here">
                  <div>
                    <b>Start here</b>
                    <ul>
                      <li>Launch Control tracks whether every launch is ready: product, docs, Support, and the field.</li>
                      <li>New: OKRs and team KPIs, plus field readiness for Sales and CS.</li>
                      <li>Built with Claude Code. All data is sample data.</li>
                    </ul>
                  </div>
                  <button type="button" className={cx('linkish')} onClick={dismissStartHere}>
                    Hide
                  </button>
                </aside>
              )}
              <header className={cx('pageHead')}>
                <p className={cx('eyebrow')}>
                  {live ? 'Live from Linear' : 'Sample data'} · {snap.launches.length} upcoming launches
                </p>
                <h1 data-tour="headline">{summary.infos.length ? `${onTrack} of ${summary.infos.length} launches on track` : summary.headline}</h1>
                <p className={cx('lede')}>
                  {hot ? (
                    <>
                      {summary.headline}.{' '}
                      <button type="button" className={cx('linkish')} onClick={() => openLaunch(hot.launch.id)}>
                        Open {hot.launch.name}
                      </button>
                    </>
                  ) : (
                    summary.sub
                  )}
                </p>
                <div className={cx('headTools')}>
                  <button type="button" className={cx('ghost')} onClick={() => setTouring(true)}>
                    Take the 60-second tour
                  </button>
                </div>
              </header>

              <section className={cx('sec')} aria-labelledby="cal-h">
                <SectionHead
                  id="cal-h"
                  title="Launch calendar"
                  line={
                    <>
                      Each bar runs from today to launch and is built from that launch&apos;s readiness gates (checkpoints like QA, security and docs). Click a
                      launch to open it.
                    </>
                  }
                />
                <div className={cx('card')}>
                  <Calendar summary={summary} asOf={snap.asOf} onSelect={openLaunch} />
                </div>
              </section>

              <section className={cx('sec')} aria-labelledby="kpi-h" data-tour="kpis">
                <SectionHead id="kpi-h" title="Delivery health" line="What leadership would track each week, counted from the tracker today." />
                <DeliveryKpis kpis={kpis} />
              </section>

              <section className={cx('sec')} aria-labelledby="how-h">
                <SectionHead id="how-h" title="How it works" line="The rules behind the numbers, for anyone who wants them." />
                <div className={cx('card', 'howList')}>
                  <Details label="What is a readiness gate?">
                    <p>
                      A gate is a checkpoint a launch must pass before its <Term t="go/no-go" /> review. It is at risk if a ticket is blocked, overdue or due
                      after go/no-go, or if nobody has filed a ticket for it. Bigger launches have more gates: Tier 1 has 11, Tier 2 has 8, Tier 3 has 4.
                      Field ready is the one gate measured without tickets: it passes when 80%+ of Sales and <Term t="CS" /> have opened the field brief.
                    </p>
                  </Details>
                  <Details label="How the go/no-go brief is written">
                    <p>
                      Claude reads the tracker with three read-only tools (list launches, get gates, list issues), then writes the brief. The readiness rules make
                      the call and check Claude&apos;s work. If Claude can&apos;t be reached, the rules write a plain brief from the same data, so the review never
                      stalls. A person always makes the decision.
                    </p>
                  </Details>
                  <Details label="What it asks of engineering">
                    <ul className={cx('plainList')}>
                      <li>
                        <b>Two required fields.</b> Every ticket needs only a tier and a docs impact (yes or no). Everything else is read from the tracker.
                      </li>
                      <li>
                        <b>No new meetings.</b> Readiness is scored from the tickets engineers already update. The go/no-go review stays the only meeting.
                      </li>
                      <li>
                        <b>A digest, not pings.</b> Status goes out in one digest. Only a ticket&apos;s owner gets a risk alert.
                      </li>
                    </ul>
                  </Details>
                  <Details label="How much runs on its own">
                    {AUTOMATION_LEVELS.map((g) => (
                      <div key={g.level} className={cx('autoGroup')}>
                        <h4>{g.name}</h4>
                        <p>{g.rule}</p>
                        <ul className={cx('plainList')}>
                          {g.items.map((it) => (
                            <li key={it.name}>
                              <b>{it.name}.</b> {it.why}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </Details>
                </div>
              </section>
            </div>
          </section>
        )}

        {tab === 'launches' && (
          <section className={cx('band')}>
            <div className={cx('wrap')}>
              <header className={cx('pageHead')}>
                <div className={cx('headTools')}>{picker}</div>
                {info && L ? (
                  <>
                    <p className={cx('eyebrow')}>
                      {L.milestone} · Tier {L.tier} · launches {fmtDate(L.launchDate)} · <Term t="go/no-go" /> {fmtDate(info.goNoGo)} · PM {L.pm ?? 'unassigned'}
                    </p>
                    <h1>{launchHeadline}</h1>
                    <p className={cx('lede')}>
                      <Status tone={STATE_TONE[info.state]}>{STATE_LABEL[info.state]}</Status> {L.summary}
                    </p>
                    <nav className={cx('jump')} aria-label="On this page">
                      {[
                        ['sec-gates', 'Gates'],
                        ['sec-brief', 'Brief'],
                        ['sec-decision', 'Decision'],
                        ['sec-quality', 'Data quality'],
                      ].map(([id, label]) => (
                        <a
                          key={id}
                          href={`#${id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            jump(id);
                          }}
                        >
                          {label}
                        </a>
                      ))}
                    </nav>
                  </>
                ) : (
                  <>
                    <h1>{launchHeadline}</h1>
                    <p className={cx('lede')}>A launch is a project with a tier and a target date. Switch to Sample data to explore.</p>
                  </>
                )}
              </header>

              {info && shown && (
                <>
                  <section className={cx('sec')} id="sec-gates" aria-labelledby="gates-h">
                    <SectionHead id="gates-h" title="Readiness gates" line="Checkpoints this launch must pass before go/no-go. At-risk gates come first." />
                    <GatesPanel
                      info={info}
                      asOf={snap.asOf}
                      onCycle={live ? undefined : cycleStatus}
                      onEarlyAccess={() => markEarlyAccess(info.launch.id)}
                      onOpenField={() => goTab('field')}
                      triggerNote={triggerNotes[`${snap.source}:${info.launch.id}`]}
                      alerts={
                        info.risk
                          ? (() => {
                              const p = proposeAlerts(snap, info.launch);
                              return {
                                alerts: p.alerts.filter((a) => !alerted.has(`${snap.source}:${a.id}`)),
                                noTicketGates: p.noTicketGates,
                                live,
                                send: sendAlerts,
                              };
                            })()
                          : undefined
                      }
                    />
                  </section>

                  <section className={cx('sec')} id="sec-brief" aria-labelledby="brief-h">
                    <SectionHead id="brief-h" title="Go/no-go brief" line="The call, the blocking risks with owners, and an update for execs." />
                    <BriefPanel brief={shown} running={running} agentAvailable={agentAvailable} onRun={runAgent} />
                  </section>

                  <section className={cx('sec')} id="sec-decision" aria-labelledby="decision-h">
                    <SectionHead
                      id="decision-h"
                      title="Decision"
                      line={
                        <>
                          A person makes the call. The readiness rules suggest <strong>{DECISION_LABEL[callToDecision(recommendation(info.state))]}</strong>.
                        </>
                      }
                    />
                    <div className={cx('card')}>
                      <DecisionBar
                        key={`${snap.source}:${info.launch.id}`}
                        d={{
                          launchName: info.launch.name,
                          suggested: callToDecision(recommendation(info.state)),
                          live,
                          recorded: decisions[`${snap.source}:${info.launch.id}`],
                          preview: (d, note) => decisionUpdate(info.launch, snap, d, { note, execUpdate: execUpdate(shown.text) }),
                          record: recordDecision,
                        }}
                      />
                    </div>
                  </section>
                </>
              )}

              <section className={cx('sec')} id="sec-quality" aria-labelledby="quality-h">
                <SectionHead id="quality-h" title="Tracker data quality" line="Clean tickets mean reports come straight from the tracker, with no cleanup." />
                <HygienePanel
                  checks={checks}
                  clean={summary.hygiene}
                  saved={saved}
                  waiting={waiting}
                  log={log}
                  onFix={live ? undefined : fix}
                  onReset={live ? undefined : reset}
                  live={live ? { fixes: proposed.fixes, apply: applyLinearFixes } : undefined}
                />
              </section>
            </div>
          </section>
        )}

        {tab === 'field' && (
          <section className={cx('band')}>
            <div className={cx('wrap')}>
              <header className={cx('pageHead')}>
                <p className={cx('eyebrow')}>Field readiness · Sample data</p>
                <h1>
                  {fieldReady} of {summary.infos.length} launches field ready
                </h1>
                <p className={cx('lede')}>
                  Sales, <Term t="CS" /> and Support should hear what is shipping before customers ask, and catch up on what already shipped.
                </p>
              </header>
              <CatchUpView
                asOf={snap.asOf}
                shipped={shipped}
                latest={drafts.find((d) => d.kind === 'catchup' && d.status !== 'discarded')}
                onDraft={draftCatchUp}
                onApprove={approveDraft}
                onDiscard={discardDraft}
                flagged={rules.shipped}
              />
              <AutomationsView
                rules={rules}
                onToggle={(id) => setRules((r) => ({ ...r, [id]: !r[id] }))}
                log={autoLog}
                simulate={
                  live
                    ? { label: 'Simulate: move ticket to Done', detail: 'Switch to Sample data to run the simulation. Live data stays read-only.', disabled: true, run: () => {} }
                    : simIssue && L
                      ? {
                          label: `Simulate: move ${simIssue.id} to Done`,
                          detail: `${L.name} · ${simIssue.title}. Change the launch under Field brief below.`,
                          disabled: false,
                          run: () => setIssueStatus(simIssue.id, 'done'),
                        }
                      : { label: 'Simulate: move ticket to Done', detail: `Every ticket on ${L?.name ?? 'this launch'} is done. Pick another launch below, or reset the sample data on the Launches tab.`, disabled: true, run: () => {} }
                }
              />
              <ApprovalsView drafts={drafts} onApprove={approveDraft} onDiscard={discardDraft} />
              {info && (
                <section className={cx('sec')} aria-labelledby="fb-h">
                  <SectionHead
                    id="fb-h"
                    title="Field brief and readiness"
                    line="A one-page brief for Sales, CS and Support, and who has opened it."
                    aside={picker}
                  />
                  <FieldReadiness info={info} snap={snap} agentAvailable={agentAvailable} onRegenerate={() => regenerateFieldBrief(info.launch)} />
                </section>
              )}
            </div>
          </section>
        )}

        {tab === 'okrs' && <OkrsView infos={summary.infos} snap={snap} live={live} onSelectLaunch={openLaunch} />}
      </main>

      <Tour steps={TOUR} open={touring && tab === 'overview'} onClose={() => setTouring(false)} />

      <PasscodeDialog open={dlg != null} error={dlg?.error} onSubmit={(p) => closeDialog(p)} onCancel={() => closeDialog(null)} />

      <footer className={cx('band', 'foot')}>
        <div className={cx('wrap')}>
          {live
            ? 'Live data from Linear, seeded with a fictional product org.'
            : 'Sample data for a fictional product org; dates are relative to today.'}{' '}
          Built by Austin Watson as a working prototype of launch readiness tooling.{' '}
          <a href="/one-pager">One-pager</a>
        </div>
      </footer>
    </>
  );
}
