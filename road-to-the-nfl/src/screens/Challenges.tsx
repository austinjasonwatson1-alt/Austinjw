// Challenge modes: the daily kick, the distance ladder and head-to-head on one device.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { sound } from '../audio/sound';
import { CONFIG } from '../config';
import { accentFor } from '../career/look';
import { loadCareer, SLOTS } from '../career/save';
import {
  dailyScore,
  dailyShare,
  dailySpots,
  dailyStreak,
  h2hKick,
  h2hSpot,
  h2hWinner,
  ladderSpot,
  newMatch,
  readBests,
  saveDaily,
  saveH2HWin,
  saveLadder,
  todayKey,
  type ChallengeKicker,
  type DailyKick,
  type H2HState,
  type Spot,
} from '../challenges/challenges';
import { KickScene } from '../kick/KickScene';
import type { KickResult } from '../kick/physics';
import { Confetti } from '../ui/Celebrate';
import { CountUp } from '../ui/CountUp';
import { announce } from '../ui/BadgeToast';
import { awardChallenges } from '../career/badges';

/** The practice kicker and every saved career's kicker, with their current ratings. */
export function challengeKickers(): ChallengeKicker[] {
  const P = CONFIG.practice;
  const list: ChallengeKicker[] = [{ id: 'practice', name: P.kickerName, number: P.kickerNumber, leftFoot: false, ratings: P.kicker, team: 'Practice kicker · all 70s', accent: P.accent }];
  for (const s of SLOTS) {
    const c = loadCareer(s);
    if (!c) continue;
    list.push({ id: `slot-${s}`, name: c.kicker.name, number: c.kicker.number, leftFoot: c.kicker.foot === 'L', ratings: c.skills, team: `Slot ${s} · ${c.team?.name ?? 'Free agent'}`, accent: accentFor(c.team) });
  }
  return list;
}

type View = 'menu' | 'daily' | 'ladder' | 'h2h';

export function Challenges({ onExit }: { onExit: () => void }) {
  const kickers = useMemo(() => challengeKickers(), []);
  const [view, setView] = useState<View>('menu');
  const [pick, setPick] = useState(kickers[0].id);
  const [pick2, setPick2] = useState(kickers[Math.min(1, kickers.length - 1)].id);
  const [names, setNames] = useState<[string, string]>(['Player 1', 'Player 2']);
  const [run, setRun] = useState(1);
  const k1 = kickers.find((k) => k.id === pick) ?? kickers[0];
  const k2 = kickers.find((k) => k.id === pick2) ?? kickers[0];
  const back = () => {
    setView('menu');
    setRun((r) => r + 1);
  };

  if (view === 'daily') return <DailyRun key={run} kicker={k1} onBack={back} onAgain={() => setRun((r) => r + 1)} />;
  if (view === 'ladder') return <LadderRun key={run} kicker={k1} onBack={back} onAgain={() => setRun((r) => r + 1)} />;
  if (view === 'h2h') return <H2HRun key={run} kickers={[k1, k2]} names={names} onBack={back} onAgain={() => setRun((r) => r + 1)} />;

  const bests = readBests();
  const today = todayKey();
  const todayBest = bests.daily[today];
  const streak = dailyStreak(bests);
  const h2hWins = Object.entries(bests.h2h).sort((a, b) => b[1] - a[1]);
  const go = (v: View) => {
    sound.start();
    setView(v);
  };
  return (
    <div className="screen setup challenges" style={{ '--accent': k1.accent } as CSSProperties}>
      <header className="screen-head">
        <button className="link" onClick={onExit}>
          ← Menu
        </button>
        <h1>Challenges</h1>
        <div className="sub">Short, sharp kicking contests. Pick who kicks, then pick a challenge.</div>
      </header>

      <section className="card ch-kicker">
        <h2>
          <span>Kicker</span>
        </h2>
        <KickerPicker kickers={kickers} value={pick} onChange={setPick} label="Kicker" />
      </section>

      <div className="ch-grid">
        <section className="card ch-card">
          <div className="ch-icon" aria-hidden="true">
            📅
          </div>
          <h2>
            <span>Daily kick</span>
          </h2>
          <p className="note">The same {CONFIG.challenges.daily.kicks} kicks for everyone today, from {CONFIG.challenges.daily.distanceYd[0]} out to {CONFIG.challenges.daily.distanceYd[1]}. Yards plus bonuses for each make, pure contact and makes in a row. Your best round of the day counts.</p>
          <div className="ch-stats">
            <div>
              <b>{todayBest ?? '—'}</b>
              <span>Today's best</span>
            </div>
            <div>
              <b>{streak}</b>
              <span>Day streak</span>
            </div>
          </div>
          <button className="primary" onClick={() => go('daily')}>
            {todayBest === undefined ? "Play today's kicks" : 'Play again'}
          </button>
        </section>

        <section className="card ch-card">
          <div className="ch-icon" aria-hidden="true">
            🪜
          </div>
          <h2>
            <span>Distance ladder</span>
          </h2>
          <p className="note">Start at {CONFIG.challenges.ladder.startYd} yards. Every make moves you back {CONFIG.challenges.ladder.stepYd}. One miss and the run is over. How far can your leg go?</p>
          <div className="ch-stats">
            <div>
              <b>{bests.ladder ? `${bests.ladder.long}` : '—'}</b>
              <span>Best make{bests.ladder ? ` · ${bests.ladder.name}` : ''}</span>
            </div>
            <div>
              <b>{bests.ladder?.rungs ?? '—'}</b>
              <span>Rungs climbed</span>
            </div>
          </div>
          <button className="primary" onClick={() => go('ladder')}>
            Start climbing
          </button>
        </section>

        <section className="card ch-card ch-h2h">
          <div className="ch-icon" aria-hidden="true">
            ⚔️
          </div>
          <h2>
            <span>Head-to-head</span>
          </h2>
          <p className="note">Two players, one device. You take turns from the same spots: {CONFIG.challenges.h2h.rounds} kicks each, then sudden death from further back.</p>
          <div className="ch-players">
            {([0, 1] as const).map((i) => (
              <div key={i} className="ch-player">
                <label htmlFor={`p${i}`}>Player {i + 1}</label>
                <input
                  id={`p${i}`}
                  value={names[i]}
                  maxLength={16}
                  onChange={(e) => {
                    const n: [string, string] = [...names];
                    n[i] = e.target.value;
                    setNames(n);
                  }}
                />
                {i === 0 ? <div className="note">Kicks as {k1.name} (picked above)</div> : <KickerPicker kickers={kickers} value={pick2} onChange={setPick2} label="Player 2 kicker" compact />}
              </div>
            ))}
          </div>
          {h2hWins.length > 0 && (
            <p className="note">
              Wins on this device: {h2hWins.slice(0, 4).map(([n, w]) => `${n} ${w}`).join(' · ')}
            </p>
          )}
          <button className="primary" disabled={!names[0].trim() || !names[1].trim()} onClick={() => go('h2h')}>
            Start the match
          </button>
        </section>
      </div>
    </div>
  );
}

function KickerPicker({ kickers, value, onChange, label, compact = false }: { kickers: ChallengeKicker[]; value: string; onChange: (id: string) => void; label: string; compact?: boolean }) {
  return (
    <div className={`ch-pick ${compact ? 'compact' : ''}`} role="radiogroup" aria-label={label}>
      {kickers.map((k) => (
        <button key={k.id} role="radio" aria-checked={value === k.id} className={value === k.id ? 'on' : ''} onClick={() => onChange(k.id)}>
          <b>{k.name}</b>
          <span>{k.team}</span>
          {!compact && (
            <span className="ch-rt">
              PWR {k.ratings.power} · ACC {k.ratings.accuracy} · CMP {k.ratings.composure}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// One challenge kick: the kick scene with a challenge score bug and a way out.

function ChallengeKick({
  kicker,
  spot,
  label,
  cells,
  tag,
  board,
  onResult,
  onNext,
  onQuit,
  next = 'Next kick',
}: {
  kicker: ChallengeKicker;
  spot: Spot;
  label: string;
  cells: [string, string][];
  tag?: string;
  board: [string, string];
  onResult: (r: KickResult) => void;
  onNext: () => void;
  onQuit: () => void;
  next?: string;
}) {
  return (
    <div className="ch-run">
      <KickScene
        mode="game"
        autoReplay={false}
        setup={spot.setup}
        kicker={kicker.ratings}
        kickerName={kicker.name}
        kickerNumber={kicker.number}
        leftFoot={kicker.leftFoot}
        accent={kicker.accent}
        pressure={spot.pressure}
        seed={spot.seed}
        cardTag={tag}
        board={board}
        endzone="CHALLENGE"
        continueLabel={next}
        bug={
          <div className="bug ch-bug">
            <div className="bug-team">{label}</div>
            {cells.map(([k, v]) => (
              <div key={k} className="bug-cell">
                <span className="bug-k">{k}</span>
                <span className="bug-v">{v}</span>
              </div>
            ))}
          </div>
        }
        onResult={(r) => onResult(r)}
        onAgain={onNext}
      />
      <button className="ghost small ch-quit" onClick={onQuit}>
        ✕ Quit
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Daily kick

function DailyRun({ kicker, onBack, onAgain }: { kicker: ChallengeKicker; onBack: () => void; onAgain: () => void }) {
  const date = useMemo(() => todayKey(), []);
  const spots = useMemo(() => dailySpots(date), [date]);
  const [kicks, setKicks] = useState<DailyKick[]>([]);
  const [pending, setPending] = useState<DailyKick | null>(null);
  const [done, setDone] = useState<{ best: boolean } | null>(null);
  const i = kicks.length;

  if (done) return <DailyResult date={date} kicks={kicks} best={done.best} onBack={onBack} onAgain={onAgain} />;
  const sp = spots[i];
  const score = dailyScore(kicks);
  return (
    <ChallengeKick
      key={i}
      kicker={kicker}
      spot={sp}
      label="DAILY KICK"
      cells={[
        ['KICK', `${i + 1}/${spots.length}`],
        ['PTS', String(score)],
      ]}
      tag={`KICK ${i + 1} OF ${spots.length}`}
      board={['DAILY KICK', `${date} · ${score} PTS`]}
      next={i === spots.length - 1 ? 'See your score' : 'Next kick'}
      onResult={(r) => setPending({ d: sp.setup.distanceYd, made: r.made, pure: r.made && r.inSweetSpot })}
      onNext={() => {
        if (!pending) return;
        const all = [...kicks, pending];
        setKicks(all);
        setPending(null);
        if (all.length === spots.length) {
          setDone({ best: saveDaily(date, all) });
          announce(awardChallenges());
        }
      }}
      onQuit={onBack}
    />
  );
}

function DailyResult({ date, kicks, best, onBack, onAgain }: { date: string; kicks: DailyKick[]; best: boolean; onBack: () => void; onAgain: () => void }) {
  const [copied, setCopied] = useState<'idle' | 'copied' | 'show'>('idle');
  const score = dailyScore(kicks);
  const made = kicks.filter((k) => k.made).length;
  const dayBest = readBests().daily[date];
  useOnceSound(() => sound.fanfare(best ? 'record' : made >= kicks.length * 0.7 ? 'win' : 'award'));
  return (
    <div className="screen panel-screen ch-result">
      {best && <Confetti colors={['#f2c94c', '#ffffff', '#29d16b']} count={60} />}
      <div className="panel-wrap">
        <div className="eyebrow">Daily kick · {date}</div>
        <h1 className="panel-title">
          <CountUp value={score} /> points
        </h1>
        <p className="lede">
          {made} of {kicks.length} made{best ? ' · your best today' : ` · today's best is ${dayBest}`}
        </p>
        <div className="ch-row" aria-label={`${made} makes and ${kicks.length - made} misses`}>
          {kicks.map((k, i) => (
            <div key={i} className={`ch-dot ${k.made ? 'made' : 'miss'}`} style={{ '--i': i } as CSSProperties} title={`${k.d} yards: ${k.made ? 'good' : 'no good'}`}>
              {k.d}
            </div>
          ))}
        </div>
        <div className="btn-row">
          <button
            className="primary"
            onClick={() =>
              navigator.clipboard
                .writeText(dailyShare(date, kicks))
                .then(() => setCopied('copied'))
                .catch(() => setCopied('show'))
            }
          >
            {copied === 'copied' ? 'Copied' : 'Copy result'}
          </button>
          <button className="ghost" onClick={onAgain}>
            Play again
          </button>
          <button className="ghost" onClick={onBack}>
            Back to challenges
          </button>
        </div>
        {copied === 'show' && <textarea className="code-box" readOnly value={dailyShare(date, kicks)} aria-label="Your result" onFocus={(e) => e.currentTarget.select()} autoFocus />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Distance ladder

function LadderRun({ kicker, onBack, onAgain }: { kicker: ChallengeKicker; onBack: () => void; onAgain: () => void }) {
  const runSeed = useMemo(() => Math.floor(Math.random() * 2 ** 30), []);
  const [rung, setRung] = useState(0);
  const [made, setMade] = useState<boolean | null>(null);
  const [over, setOver] = useState<{ best: boolean } | null>(null);
  const sp = useMemo(() => ladderSpot(runSeed, rung), [runSeed, rung]);
  const long = rung > 0 ? ladderSpot(runSeed, rung - 1).setup.distanceYd : 0;

  if (over) return <LadderResult rungs={rung} long={long} best={over.best} name={kicker.name} onBack={onBack} onAgain={onAgain} />;
  return (
    <ChallengeKick
      key={rung}
      kicker={kicker}
      spot={sp}
      label="LADDER"
      cells={[
        ['RUNG', String(rung + 1)],
        ['LONG', long ? String(long) : '—'],
      ]}
      tag={`RUNG ${rung + 1}`}
      board={['DISTANCE LADDER', `${sp.setup.distanceYd} YARDS · RUNG ${rung + 1}`]}
      next={made === false ? 'See how far you got' : `Back ${CONFIG.challenges.ladder.stepYd} yards`}
      onResult={(r) => setMade(r.made)}
      onNext={() => {
        if (made === null) return;
        if (made) {
          setRung(rung + 1);
          setMade(null);
        } else {
          setOver({ best: saveLadder(rung, long, kicker.name) });
          announce(awardChallenges());
        }
      }}
      onQuit={() => {
        if (rung > 0) saveLadder(rung, long, kicker.name);
        announce(awardChallenges());
        onBack();
      }}
    />
  );
}

function LadderResult({ rungs, long, best, name, onBack, onAgain }: { rungs: number; long: number; best: boolean; name: string; onBack: () => void; onAgain: () => void }) {
  const b = readBests().ladder;
  useOnceSound(() => (best && rungs > 0 ? sound.fanfare('record') : sound.groan()));
  return (
    <div className="screen panel-screen ch-result">
      {best && rungs > 0 && <Confetti colors={['#f2c94c', '#ffffff', '#29d16b']} count={60} />}
      <div className="panel-wrap">
        <div className="eyebrow">Distance ladder · {name}</div>
        <h1 className="panel-title">{long ? <>Made it from <CountUp value={long} /></> : 'Missed the first rung'}</h1>
        <p className="lede">
          {rungs} rung{rungs === 1 ? '' : 's'} climbed.{' '}
          {best && rungs > 0 ? 'A new best on this device!' : b ? `Best: ${b.long} yards (${b.rungs} rungs) by ${b.name}.` : ''}
        </p>
        <div className="ch-ladder" aria-hidden="true">
          {Array.from({ length: rungs + 1 }, (_, i) => (
            <div key={i} className={`ch-rung ${i < rungs ? 'made' : 'miss'}`}>
              {CONFIG.challenges.ladder.startYd + i * CONFIG.challenges.ladder.stepYd}
            </div>
          ))}
        </div>
        <div className="btn-row">
          <button className="primary" onClick={onAgain}>
            Climb again
          </button>
          <button className="ghost" onClick={onBack}>
            Back to challenges
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Head-to-head

function H2HRun({ kickers, names, onBack, onAgain }: { kickers: [ChallengeKicker, ChallengeKicker]; names: [string, string]; onBack: () => void; onAgain: () => void }) {
  const matchSeed = useMemo(() => Math.floor(Math.random() * 2 ** 30), []);
  const [st, setSt] = useState<H2HState>(newMatch());
  const [handoff, setHandoff] = useState(true);
  const [made, setMade] = useState<boolean | null>(null);
  const winner = h2hWinner(st);
  const R = CONFIG.challenges.h2h.rounds;
  const sp = useMemo(() => h2hSpot(matchSeed, st.round), [matchSeed, st.round]);
  const who = st.turn;
  const k = kickers[who];
  const scoreOf = (i: 0 | 1) => st.makes[i].filter(Boolean).length;
  const roundLabel = st.round < R ? `ROUND ${st.round + 1} OF ${R}` : 'SUDDEN DEATH';

  if (winner !== null) return <H2HResult st={st} names={names} winner={winner} onBack={onBack} onAgain={onAgain} />;
  if (handoff) {
    return (
      <div className="screen panel-screen ch-result" style={{ '--accent': k.accent } as CSSProperties}>
        <div className="panel-wrap">
          <div className="eyebrow">{roundLabel.toLowerCase().replace(/^./, (x) => x.toUpperCase())}</div>
          <h1 className="panel-title">{names[who]}, you're up</h1>
          <p className="lede">
            {sp.setup.distanceYd}-yard field goal · kicking as {k.name}.{st.round > 0 || st.turn === 1 ? ' Pass the device over.' : ''}
          </p>
          <H2HBoard st={st} names={names} />
          <div className="btn-row">
            <button
              className="primary"
              autoFocus
              onClick={() => {
                sound.start();
                setHandoff(false);
              }}
            >
              Kick
            </button>
            <button className="ghost" onClick={onBack}>
              Quit match
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <ChallengeKick
      key={`${st.round}-${st.turn}`}
      kicker={k}
      spot={sp}
      label={names[who].toUpperCase().slice(0, 12)}
      cells={[
        [names[0].slice(0, 6).toUpperCase(), String(scoreOf(0))],
        [names[1].slice(0, 6).toUpperCase(), String(scoreOf(1))],
      ]}
      tag={roundLabel}
      board={[`${names[0].toUpperCase()} ${scoreOf(0)}   ${names[1].toUpperCase()} ${scoreOf(1)}`, roundLabel]}
      onResult={(r) => setMade(r.made)}
      onNext={() => {
        if (made === null) return;
        setSt(h2hKick(st, made));
        setMade(null);
        setHandoff(true);
      }}
      onQuit={onBack}
    />
  );
}

function H2HBoard({ st, names }: { st: H2HState; names: [string, string] }) {
  const R = CONFIG.challenges.h2h.rounds;
  const cols = Math.max(R, st.makes[0].length, st.makes[1].length);
  return (
    <table className="ch-board">
      <caption className="sr-only">Makes and misses by round</caption>
      <thead>
        <tr>
          <th scope="col">Player</th>
          {Array.from({ length: cols }, (_, r) => (
            <th key={r} scope="col">
              {r < R ? r + 1 : `SD${r - R + 1}`}
            </th>
          ))}
          <th scope="col">Made</th>
        </tr>
      </thead>
      <tbody>
        {([0, 1] as const).map((p) => (
          <tr key={p}>
            <th scope="row">{names[p]}</th>
            {Array.from({ length: cols }, (_, r) => {
              const m = st.makes[p][r];
              return (
                <td key={r} className={m === undefined ? 'todo' : m ? 'made' : 'miss'} aria-label={m === undefined ? 'to kick' : m ? 'made' : 'missed'}>
                  {m === undefined ? '·' : m ? '●' : '✕'}
                </td>
              );
            })}
            <td className="tot">{st.makes[p].filter(Boolean).length}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function H2HResult({ st, names, winner, onBack, onAgain }: { st: H2HState; names: [string, string]; winner: 0 | 1; onBack: () => void; onAgain: () => void }) {
  useOnceSound(() => {
    saveH2HWin(names[winner]);
    sound.fanfare('win');
    sound.roar(1.3);
  });
  return (
    <div className="screen panel-screen ch-result">
      <Confetti colors={['#f2c94c', '#ffffff', '#9fd3ff']} count={70} />
      <div className="panel-wrap">
        <div className="eyebrow">Head-to-head · final</div>
        <h1 className="panel-title">{names[winner]} wins!</h1>
        <p className="lede">
          {st.makes[0].filter(Boolean).length} to {st.makes[1].filter(Boolean).length}
          {st.makes[0].length > CONFIG.challenges.h2h.rounds ? ' in sudden death' : ''}.
        </p>
        <H2HBoard st={st} names={names} />
        <div className="btn-row">
          <button className="primary" onClick={onAgain} autoFocus>
            Rematch
          </button>
          <button className="ghost" onClick={onBack}>
            Back to challenges
          </button>
        </div>
      </div>
    </div>
  );
}

/** Run a side effect (a sound, a save) once when a result screen appears. */
function useOnceSound(fn: () => void) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    fn();
  }, []);
}
