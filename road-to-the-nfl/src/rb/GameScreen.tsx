// Game day: the play-by-play runs until a carry is yours, then you're on the field.

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { sound } from '../audio/sound';
import { accentFor, kitFor, oppKitFor } from '../career/look';
import { readSettings } from '../career/story';
import { CONFIG } from '../config';
import { ScoreBug } from '../screens/career/ScoreBug';
import { Confetti, RecordBookCard, TitleCelebration } from '../ui/Celebrate';
import { CountUp } from '../ui/CountUp';
import { applyGame, currentGame, gameInput, LEVEL_NAME, type GameNews } from './career';
import { RbGame, type CarryAsk, type Line } from './game';
import { RunScene } from './RunScene';
import type { RunResult } from './run';
import { readRb, writeRb } from './store';
import type { RbCareer, RbGameResult } from './types';

const Q = ['', '1st', '2nd', '3rd', '4th', 'OT'];

export function GameScreen({ c, onDone }: { c: RbCareer; onDone: (c: RbCareer) => void }) {
  const g = currentGame(c)!;
  const st = useMemo(readSettings, []);
  const mine = useMemo(readRb, []);
  const [sim] = useState(() => new RbGame(gameInput(c, st.difficulty, mine.carries)));
  const [started, setStarted] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [ask, setAsk] = useState<CarryAsk | null>(null);
  const [onField, setOnField] = useState(false);
  const [fast, setFast] = useState(false);
  const [end, setEnd] = useState<{ career: RbCareer; news: GameNews; result: RbGameResult } | null>(null);
  const res = useRef<RunResult | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const accent = accentFor(c.team);
  const us = c.team;
  const them = g.opp;

  const finish = () => {
    const result = sim.over ? sim.result() : sim.finish();
    sound.crowd(0.2, 2);
    sound.whistle();
    setEnd({ ...applyGame(c, result), result });
  };

  useEffect(() => {
    if (!started || end || ask) return;
    const t = window.setTimeout(() => {
      const s = sim.step();
      if (s.kind === 'over') finish();
      else if (s.kind === 'carry') setAsk(s);
      else {
        setLines((l) => [...l, s.line]);
        if (!fast && s.line.tone === 'us') sound.crowd(0.6, 0.6);
      }
    }, fast ? 45 : 620);
    return () => window.clearTimeout(t);
  }, [started, lines, ask, end, fast]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [lines, ask]);

  useEffect(() => {
    if (!ask || onField) return;
    const t = window.setTimeout(() => setOnField(true), fast ? 500 : 1100);
    return () => window.clearTimeout(t);
  }, [ask, onField, fast]);

  if (end) return <PostGame before={c} end={end} onDone={() => onDone(end.career)} />;

  const last = lines[lines.length - 1];
  const now = { us: sim.us, them: sim.them, q: ask?.q ?? last?.q ?? 1, clock: ask?.clock ?? last?.clock ?? '' };
  const bug = <ScoreBug us={us} them={them} usScore={now.us} themScore={now.them} q={now.q} clock={now.clock} home={g.home} />;

  if (ask && onField) {
    return (
      <div className="rb-game">
        <div className="rb-stage">
          <RunScene
            key={ask.spot.seed}
            spot={ask.spot}
            plays={ask.plays}
            difficulty={st.difficulty}
            accent={accent}
            name={c.name}
            number={c.number}
            teamKit={g.home ? kitFor(us, oppKitFor(us)) : oppKitFor(us)}
            oppKit={g.home ? oppKitFor(them) : kitFor(them, oppKitFor(them))}
            home={g.home}
            weather={g.weather}
            venue={{ time: g.time, dome: g.dome, snowField: g.weather === 'snow' }}
            endzone={(g.home ? us : them).name.split(' ').slice(-1)[0].toUpperCase()}
            board={[`${us.short} ${now.us}`, `${them.short} ${now.them}`]}
            bug={bug}
            tag={ask.tag}
            big={ask.big}
            look={{ cleats: mine.cleats, celebration: mine.celebration }}
            tutorial={!mine.learned}
            onResult={(r) => {
              res.current = r;
              if (!mine.learned) writeRb({ learned: true });
            }}
            onNext={() => {
              const s = sim.answer(res.current!);
              if (s.kind === 'line') setLines((l) => [...l, s.line]);
              setOnField(false);
              setAsk(null);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="screen gameday" style={{ '--accent': accent } as CSSProperties}>
      <div className="gd-head">
        {bug}
        <div className="gd-meta">
          {g.label ?? `Week ${g.week}`} · {g.dome ? 'Indoors' : `${CONFIG.weather[g.weather].label}, ${g.time}`}
          {started && !c.hurt ? ` · You: ${sim.me.car} for ${sim.me.yds}${sim.me.td ? `, ${sim.me.td} TD` : ''}` : ''}
        </div>
      </div>
      {!started ? (
        <div className="panel-wrap">
          <div className="eyebrow">{g.label ?? `${LEVEL_NAME[c.season!.level]} · Week ${g.week}`}</div>
          <h1 className="panel-title">{g.home ? `${them.name} at ${us.name}` : `${us.name} at ${them.name}`}</h1>
          <p className="lede">
            {c.hurt
              ? `You're out with ${c.hurt.what}. You'll watch this one from the sideline.`
              : c.role === 'starter'
                ? mine.carries === 'every'
                  ? "You're the starter. Every one of your carries is yours to run."
                  : "You're the starter. The biggest carries are yours to run; the rest are simmed on your ratings."
                : c.role === 'committee'
                  ? `You split the work with ${c.rival.name}. Make yours count.`
                  : `You're behind ${c.rival.name}. A few carries should come your way.`}
          </p>
          <div className="btn-row">
            <button
              className="primary"
              autoFocus
              onClick={() => {
                sound.start();
                setFast(!!c.hurt);
                setStarted(true);
              }}
            >
              Kickoff
            </button>
          </div>
        </div>
      ) : (
        <div className="ticker-wrap">
          <div className="ticker" ref={log} role="log" aria-label="Play by play" tabIndex={0}>
            {lines.map((l, i) => (
              <div key={i} className={`tk tk-${l.tone === 'me' ? 'me' : l.tone === 'us' ? 'us' : l.tone === 'them' ? 'them' : 'plain'}`}>
                <span className="tk-clock">
                  {Q[l.q]} {l.clock}
                </span>
                <span className="tk-text">{l.text}</span>
                <span className="tk-score">
                  {l.us}-{l.them}
                </span>
              </div>
            ))}
            {ask && (
              <div className="tk-moment">
                <div className="tkm-big">Your carry</div>
                <div className="tkm-sub">
                  {ask.tag ? `${ask.tag} · ` : ''}
                  {['', '1st', '2nd', '3rd', '4th'][ask.spot.down]} & {ask.spot.toGo >= ask.spot.yardsToGoal ? 'goal' : ask.spot.toGo}
                </div>
              </div>
            )}
          </div>
          <div className="btn-row">
            <button className="ghost" onClick={() => setFast(!fast)}>
              {fast ? 'Normal speed' : c.hurt ? 'Fast-forward' : 'Fast-forward to my next carry'}
            </button>
            <button className="ghost" disabled={!!ask} onClick={finish}>
              Sim to the end
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function PostGame({ before, end, onDone }: { before: RbCareer; end: { career: RbCareer; news: GameNews; result: RbGameResult }; onDone: () => void }) {
  const { news, result: r } = end;
  const g = before.schedule[before.week];
  const [title, setTitle] = useState(!!news.title);
  const won = r.us > r.them;
  const me = r.me;
  const colors = [before.team.primary, before.team.secondary, '#f2c94c', '#ffffff'];
  const book = [
    ...(news.title ? [{ text: `${before.team.name}: ${news.title}`, kind: 'title' as const }] : []),
    ...news.records.map((text) => ({ text: `${text}.`, kind: 'record' as const })),
    ...news.milestones.map((text) => ({ text: `${text}.`, kind: 'milestone' as const })),
  ];
  return (
    <div className="screen panel-screen" style={{ '--accent': accentFor(before.team) } as CSSProperties}>
      {title && news.title && (
        <TitleCelebration level={before.season!.level} title={news.title} team={before.team.name} line={`${before.team.short} ${r.us}, ${g.opp.short} ${r.them}${r.ot ? ' (OT)' : ''} · You: ${me.car} carries, ${me.yds} yards, ${me.td} TD`} colors={colors} onClose={() => setTitle(false)} />
      )}
      {book.length > 0 && !title && <Confetti colors={colors} count={50} />}
      <div className="panel-wrap">
        <div className="eyebrow">{g.label ?? `Week ${g.week}`} · Final</div>
        <h1 className={`panel-title ${won ? '' : 'loss'}`}>
          {won ? 'Win' : 'Loss'} · {before.team.short} {r.us}, {g.opp.short} {r.them}
          {r.ot ? ' (OT)' : ''}
        </h1>
        {news.advanced && (
          <div className="banner-advance">
            <span className="ba-k">{g.playoff ? 'Advancing' : 'Playoff bound'}</span> {news.advanced}
          </div>
        )}
        {!title && <RecordBookCard items={book} heading={news.title ? 'Championship day' : 'Record book'} />}
        <div className="post-grid">
          <section className="card">
            <h2>Your day</h2>
            {r.out ? (
              <p className="note">You watched from the sideline.</p>
            ) : (
              <div className="line-grid">
                {(
                  [
                    ['Carries', me.car],
                    ['Yards', me.yds],
                    ['Average', me.car ? (me.yds / me.car).toFixed(1) : '0.0'],
                    ['Touchdowns', me.td],
                    ['Long', me.long],
                    ['Broken tackles', me.broken],
                  ] as [string, string | number][]
                ).map(([k, v]) => (
                  <div key={k} className="stat">
                    <div className="stat-v">{v}</div>
                    <div className="stat-k">{k}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="card">
            <h2>Earned</h2>
            <div className="big-num">
              <CountUp value={news.points} decimals={1} prefix="+" ms={900} />
            </div>
            <p className="note">skill points · {Math.floor(end.career.points)} to spend</p>
            <h2>Coach trust</h2>
            <Meter label="Coach trust" value={end.career.trust} delta={news.trust} />
            {news.notes.length > 0 && (
              <ul className="notes">
                {news.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="btn-row">
          <button className="primary" onClick={onDone}>
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}

export function Meter({ label, value, delta, note, bad }: { label: string; value: number; delta?: number; note?: string; bad?: boolean }) {
  const d = Math.round(delta ?? 0);
  return (
    <div className="trust">
      <div className={`trust-bar ${bad ? 'rb-wear' : ''}`} role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
        <div className="trust-fill" style={{ width: `${value}%`, background: bad && value > 55 ? '#ff9a5a' : undefined }} />
      </div>
      <div className="trust-txt">
        {Math.round(value)}
        {d !== 0 && <span className={d > 0 ? 'good' : 'miss'}> {d > 0 ? `+${d}` : d}</span>}
        {note && <span className="trust-lbl"> {note}</span>}
      </div>
    </div>
  );
}
