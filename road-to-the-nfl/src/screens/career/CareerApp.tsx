import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { sound } from '../../audio/sound';
import { CONFIG } from '../../config';
import {
  afterDraftResult,
  afterReview,
  applyDrill,
  applyOffseasonCamp,
  applyShowcase,
  campKicks,
  careerTotals,
  canEnterPortal,
  chooseOffer,
  choosePortal,
  enterPortal,
  currentGame,
  declareForDraft,
  finishOffseason,
  resolveCamp,
  resolveTryout,
  retire,
  rivalCampResults,
  seasonLabel,
  simUnsignedWeek,
  spendPoint,
  toggleAutoXp,
  tryoutKicks,
} from '../../career/career';
import { accentFor, inkOn } from '../../career/look';

/** Light team colours get darkened behind the white header text. */
const teamShade = (hex: string) => (inkOn(hex) === '#ffffff' ? hex : `color-mix(in srgb, ${hex} 50%, #000)`);
import { playoffRace, sorted } from '../../career/standings';
import { bookName, type RecordBook } from '../../career/records';
import { addLegacy, blankCounters, readSettings, TRAITS } from '../../career/story';
import { awardRaces, awardScore, draftBoard, pct as lgPct, points as lgPoints, type LeagueKicker } from '../../career/league';
import { careerReport } from '../../career/report';
import { nextMilestones } from '../../career/milestones';
import { coachRangeYd, levelCost, nextLevelEffect, overall, SKILLS } from '../../career/progression';
import { saveCareer } from '../../career/save';
import type { Career, Offer, SkillKey } from '../../career/types';
import { maxRangeYd, type Hash, type KickSetup } from '../../kick/physics';
import { GameDay, PointBar, TrustMeter } from './GameDay';
import { answerDeal, earnMult, fire, hire, hireCost, noStaff, staffCost, type StaffKey } from '../../career/business';
import { KickSeries, type SeriesKick } from './KickSeries';

type Tab = 'home' | 'schedule' | 'league' | 'skills' | 'practice' | 'depth' | 'business' | 'stats';
type Overlay =
  | { kind: 'game' }
  | { kind: 'series'; title: string; intro: string; kicks: SeriesKick[]; rival?: { name: string; results: boolean[] }; verdict?: (m: boolean[]) => string; done: (m: boolean[]) => void }
  | null;

const STAGE_LABEL = { hs: 'High school', college: 'College', draft: 'The draft', nfl: 'NFL', retired: 'Retired' };

function kick(c: Career, d: number, hash: Hash = 'M', windMph = 0, windToDeg = 0): KickSetup {
  return { level: c.level, distanceYd: d, hash, windMph, windToDeg, weather: 'clear' };
}

export function CareerApp({ initial, onMenu }: { initial: Career; onMenu: () => void }) {
  const [c, setC] = useState<Career>(initial);
  const [tab, setTab] = useState<Tab>('home');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [saved, setSaved] = useState(true);
  const [more, setMore] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const firstTab = useRef(true);
  // A new tab moves keyboard and screen-reader focus to its content.
  useEffect(() => {
    if (firstTab.current) {
      firstTab.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
  }, [tab]);
  useEffect(() => {
    if (!more) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMore(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [more]);

  // Autosave on every change (games, spending, decisions).
  useEffect(() => {
    setSaved(saveCareer(c));
  }, [c]);

  const accent = accentFor(c.team);
  const update = (n: Career) => {
    setC(n);
    setOverlay(null);
  };

  if (overlay?.kind === 'game') {
    const g = currentGame(c);
    if (g) return <GameDay career={c} game={g} onFinish={update} />;
  }
  if (overlay?.kind === 'series') {
    return <KickSeries title={overlay.title} intro={overlay.intro} kicks={overlay.kicks} career={c} rival={overlay.rival} verdict={overlay.verdict} onDone={overlay.done} onBack={() => setOverlay(null)} />;
  }

  if (c.pending?.kind === 'retired' && c.summary) return <Summary c={c} onMenu={onMenu} />;

  const s = c.season;
  const pts = Math.floor(c.points);
  const deals = (c.deals ?? []).length;
  const tabs: [Tab, string][] = [
    ['home', 'Home'],
    ['schedule', 'Schedule'],
    ['league', 'League'],
    ['skills', `Skills${pts >= 1 ? ` · ${pts}` : ''}`],
    ['practice', 'Practice'],
    ['depth', 'Depth chart'],
    ...(c.stage === 'nfl' ? [['business', `Business${deals ? ` · ${deals}` : ''}`] as [Tab, string]] : []),
    ['stats', 'Career stats'],
  ];
  const go = (k: Tab) => {
    setTab(k);
    setMore(false);
    window.scrollTo({ top: 0 });
  };
  const PHONE: { k: Tab; l: string; icon: string; badge?: number }[] = [
    { k: 'home', l: 'Home', icon: '⌂' },
    { k: 'schedule', l: 'Schedule', icon: '▦' },
    { k: 'skills', l: 'Skills', icon: '▲', badge: pts },
    { k: 'practice', l: 'Practice', icon: '◎' },
  ];
  const inMore = !PHONE.some((p) => p.k === tab);
  return (
    <div className="screen career" style={{ '--accent': accent, '--team': teamShade(c.team?.primary ?? '#1a2340') } as CSSProperties}>
      <header className="c-head">
        <div className="c-head-inner">
          <button className="link" onClick={onMenu}>
            ← Menu
          </button>
          <div className="c-id">
            <div className="c-team">{c.team?.name ?? 'Free agent'}</div>
            <h1 className="c-name">
              {c.kicker.name} <span className="c-num">#{c.kicker.number}</span>
            </h1>
            <div className="c-sub">
              {STAGE_LABEL[c.stage]}
              {c.stage !== 'draft' && ` · ${seasonLabel(c)}`} · {c.year} · Age {c.age} · {c.role === 'starter' ? 'Starter' : c.role === 'backup' ? 'Backup' : 'Unsigned'}
            </div>
          </div>
          <div className="c-ovr">
            <div className="c-ovr-n">{overall(c.skills)}</div>
            <div className="c-ovr-l">Overall</div>
          </div>
        </div>
        <nav className="tabs" aria-label="Career sections">
          {tabs.map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>
              {l}
            </button>
          ))}
        </nav>
      </header>

      <section className="c-main" ref={mainRef} tabIndex={-1} aria-label={tabs.find(([k]) => k === tab)?.[1].replace(/ · \d+$/, '')}>
        {!saved && <p className="note warn">Saving is blocked in this browser window, so this career will not be kept after you close it.</p>}
        {tab === 'home' && <Home c={c} setC={setC} setOverlay={setOverlay} goSkills={() => setTab('skills')} />}
        {tab === 'schedule' && <Schedule c={c} />}
        {tab === 'league' && <LeagueView c={c} />}
        {tab === 'skills' && <Skills c={c} setC={setC} />}
        {tab === 'practice' && <Practice c={c} setC={setC} setOverlay={setOverlay} />}
        {tab === 'depth' && <Depth c={c} />}
        {tab === 'business' && <Business c={c} setC={setC} />}
        {tab === 'stats' && <Stats c={c} />}
        {s && tab === 'home' && null}
      </section>

      {more && <div className="more-scrim" onClick={() => setMore(false)} />}
      {more && (
        <div className="more-sheet" role="menu">
          {tabs
            .filter(([k]) => !PHONE.some((p) => p.k === k))
            .map(([k, l]) => (
              <button key={k} role="menuitem" autoFocus={k === tabs.filter(([x]) => !PHONE.some((p) => p.k === x))[0][0]} aria-current={tab === k ? 'page' : undefined} className={tab === k ? 'on' : ''} onClick={() => go(k)}>
                {l}
              </button>
            ))}
          <button role="menuitem" onClick={onMenu}>
            Main menu
          </button>
        </div>
      )}
      <nav className="tabbar" aria-label="Career sections">
        {PHONE.map((p) => (
          <button key={p.k} className={tab === p.k ? 'on' : ''} aria-current={tab === p.k ? 'page' : undefined} onClick={() => go(p.k)}>
            <span className="tb-icon" aria-hidden="true">
              {p.icon}
            </span>
            <span className="tb-l">{p.l}</span>
            {p.badge ? <span className="tb-badge">{p.badge}</span> : null}
          </button>
        ))}
        <button className={inMore || more ? 'on' : ''} aria-expanded={more} onClick={() => setMore(!more)}>
          <span className="tb-icon" aria-hidden="true">
            ⋯
          </span>
          <span className="tb-l">More</span>
          {deals ? <span className="tb-badge">{deals}</span> : null}
        </button>
      </nav>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Home: the next thing to do, season line, trust, news

function Home({ c, setC, setOverlay, goSkills }: { c: Career; setC: (c: Career) => void; setOverlay: (o: Overlay) => void; goSkills: () => void }) {
  const s = c.season;
  return (
    <div className="home-grid">
      {!c.welcomed && c.history.length === 0 && c.stage === 'hs' && <Welcome onDone={() => setC({ ...c, welcomed: true })} />}
      <section className="card next">
        <NextUp c={c} setC={setC} setOverlay={setOverlay} goSkills={goSkills} />
      </section>
      <section className="card">
        <h2>This season</h2>
        {s ? (
          <div className="line-grid">
            <Stat k="Record" v={`${s.w}-${s.l}`} />
            <Stat k="FG" v={`${s.fgm}/${s.fga}`} />
            <Stat k="FG%" v={s.fga ? `${Math.round((s.fgm / s.fga) * 100)}` : '—'} />
            <Stat k="Long" v={s.long || '—'} />
            <Stat k="XP" v={`${s.xpm}/${s.xpa}`} />
            <Stat k="Points" v={s.points} />
          </div>
        ) : (
          <p className="note">The season hasn't started.</p>
        )}
        <RaceLine c={c} />
        {c.slump && (
          <div className="race race-out">
            In a slump ({c.slump.reason.toLowerCase()}): composure and touch down {Math.round(c.slump.level * 100)}%. A big make ends it.
          </div>
        )}
        <h2>Coach trust</h2>
        <TrustMeter value={c.trust} />
        <p className="note">
          Range today: about {Math.floor(maxRangeYd(c.skills))} yds on a calm day. Coach will send you out from about {Math.floor(coachRangeYd(c.skills, 'clear', 0, c.trust))}.
        </p>
        <h2>Skill points</h2>
        <p className="note">
          <b className="pts">{Math.floor(c.points)}</b> to spend.{' '}
          <button className="link inline" onClick={goSkills}>
            Open skills
          </button>
        </p>
        <PointBar points={c.points} />
        <p className="note">
          Earning at {Math.round(earnMult(c) * 100)}% of the base rate{c.staff?.coach ? ' with your kicking coach' : ''}. Long makes and pressure makes pay the most.
          {c.stage === 'nfl' && (c.deals ?? []).length > 0 ? ' Endorsement offers are waiting on the Business tab.' : ''}
        </p>
        <label className="toggle">
          <input id="autoxp" type="checkbox" checked={c.settings.autoXp} onChange={() => setC(toggleAutoXp(c))} /> Resolve extra points automatically
        </label>
      </section>
      <section className="card news">
        <h2>News</h2>
        <ul>
          {c.news.slice(0, 14).map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      </section>
      <Chasing c={c} />
    </div>
  );
}

function Welcome({ onDone }: { onDone: () => void }) {
  const steps = [
    ['Win the job', 'Beat the returning kicker in camp. Lose and you start the year as the backup.'],
    ['Kick on game day', 'The game sims until the coach sends you out. Makes build his trust; trust buys longer tries and bigger moments.'],
    ['Get better', 'Made kicks, awards, records and offseason camp earn skill points. Spend them on the Skills tab.'],
    ['Move up', 'Recruiting stars and college offers, then the draft, contracts and a shot at the Hall of Fame.'],
  ];
  return (
    <section className="card welcome">
      <div className="eyebrow">How a career works</div>
      <ol className="welcome-steps">
        {steps.map(([t, d], i) => (
          <li key={i}>
            <span className="ws-n">{i + 1}</span>
            <div>
              <div className="ws-t">{t}</div>
              <div className="note">{d}</div>
            </div>
          </li>
        ))}
      </ol>
      <button className="ghost small" onClick={onDone}>
        Got it
      </button>
    </section>
  );
}

/** Milestones and records within reach: something to chase in every season. */
function Chasing({ c }: { c: Career }) {
  const marks = nextMilestones(c, 3).map((m) => ({ label: m.label, now: m.now, target: m.target, tag: 'Milestone' }));
  const book = c.records;
  const recs = book
    ? book.entries
        .filter((e) => e.brokenYear === null && e.value > 0 && e.kind !== 'gameFg')
        .map((e) => ({ label: e.label, now: Math.min(e.mine, e.value), target: e.value + 1, tag: book.scope === 'nfl' ? 'NFL record' : `${bookName(book)[0].toUpperCase()}${bookName(book).slice(1)} record` }))
        .sort((a, b) => b.now / b.target - a.now / a.target)
        .slice(0, 2)
    : [];
  const rows = [...marks, ...recs];
  if (!rows.length) return null;
  return (
    <section className="card chasing">
      <h2>Chasing</h2>
      {rows.map((r) => (
        <div key={r.tag + r.label} className="chase">
          <div className="chase-top">
            <span>
              <span className="chase-tag">{r.tag}</span> {r.label}
            </span>
            <span className="chase-n">
              {r.now.toLocaleString()} / {r.target.toLocaleString()}
            </span>
          </div>
          <div className="rec-bar" aria-hidden="true">
            <div style={{ width: `${Math.min(100, (r.now / r.target) * 100)}%` }} />
          </div>
        </div>
      ))}
    </section>
  );
}

function Stat({ k, v }: { k: string; v: string | number }) {
  return (
    <div className="stat">
      <div className="stat-v">{v}</div>
      <div className="stat-k">{k}</div>
    </div>
  );
}

function NextUp({ c, setC, setOverlay, goSkills }: { c: Career; setC: (c: Career) => void; setOverlay: (o: Overlay) => void; goSkills: () => void }) {
  const p = c.pending;
  const done = (n: Career) => {
    setC(n);
    setOverlay(null);
  };

  if (p?.kind === 'camp') {
    const rival = rivalCampResults(c, p.rival);
    return (
      <Next eyebrow="Camp competition" title={p.title} body={`${p.why} Five kicks each from ${campKicks().join(', ')} yards. Most makes wins the job.`}>
        <button
          className="primary"
          onClick={() =>
            setOverlay({
              kind: 'series',
              title: 'Camp battle',
              intro: `You and ${p.rival.name} (overall ${p.rival.overall}) alternate five kicks. Most makes wins the job. A tie goes to whoever made the longer kicks.`,
              kicks: campKicks().map((d, i) => ({ setup: kick(c, d, (['M', 'L', 'R', 'M', 'L'] as Hash[])[i], i * 2, 90) })),
              rival: { name: p.rival.name, results: rival },
              verdict: (m) => {
                const a = m.filter(Boolean).length;
                const b = rival.filter(Boolean).length;
                const reach = (res: boolean[]) => res.reduce((t, made, i) => t + (made ? campKicks()[i] : 0), 0);
                return a > b || (a === b && reach(m) >= reach(rival)) ? 'You win the job.' : c.stage === 'nfl' ? `${p.rival.name} wins the job. You're cut.` : `${p.rival.name} wins the job. You're the backup.`;
              },
              done: (m) => done(resolveCamp(c, m, rival)),
            })
          }
        >
          Start camp battle
        </button>
      </Next>
    );
  }

  if (p?.kind === 'showcase') {
    const recruiting = p.purpose === 'recruiting';
    const dists = recruiting ? CONFIG.career.recruiting.showcaseDistances : CONFIG.career.draft.showcaseDistances;
    return (
      <Next
        eyebrow={recruiting ? 'Summer showcase' : 'Pro day'}
        title={recruiting ? 'Kick for the college scouts' : 'Kick for the NFL scouts'}
        body={recruiting ? `Five kicks, ${dists[0]} to ${dists[dists.length - 1]} yards. Your makes, your stats and your ratings set your star rating, and the stars set your offers.` : `Six kicks, ${dists[0]} to ${dists[dists.length - 1]} yards. Your makes, college stats and awards set your draft stock. Kickers go late, if at all.`}
      >
        <button
          className="primary"
          onClick={() =>
            setOverlay({
              kind: 'series',
              title: recruiting ? 'Summer showcase' : 'Pro day',
              intro: recruiting ? 'College scouts are watching. Every make helps your star rating.' : 'All 32 teams sent someone. Every make moves your draft stock.',
              kicks: dists.map((d, i) => ({ setup: kick(c, d, (['M', 'L', 'R'] as Hash[])[i % 3], 4, 0) })),
              done: (m) => done(applyShowcase(c, m)),
            })
          }
        >
          Start
        </button>
      </Next>
    );
  }

  if (p?.kind === 'offers') return <Offers title={p.title} offers={p.offers} c={c} onPick={(o) => done(chooseOffer(c, o))} />;

  if (p?.kind === 'portal') {
    return (
      <Offers
        title="Transfer portal"
        eyebrow={`Transfer portal · ${c.team?.name ?? ''} · ${4 - c.seasonNo} season${4 - c.seasonNo === 1 ? '' : 's'} of eligibility left`}
        offers={p.offers}
        c={c}
        onPick={(o) => done(choosePortal(c, o))}
        footer={
          <div className="btn-row">
            <button className="ghost" onClick={() => done(choosePortal(c, null))}>
              Withdraw and return to {c.team?.short}
            </button>
            <span className="note">The coach won't wait: withdraw and you face a camp battle with a new kicker, and his trust drops.</span>
          </div>
        }
      />
    );
  }

  if (p?.kind === 'declare') {
    return (
      <Next eyebrow="Decision" title={p.forced ? 'Your college career is over' : 'Declare for the NFL draft?'} body={p.forced ? 'Four seasons done. Time to go pro.' : `You've played three seasons. Leave now, or come back for one more year to build your stock.`}>
        {!p.forced && (
          <button className="ghost" onClick={() => done(declareForDraft(c, false))}>
            Stay one more year
          </button>
        )}
        <button className="primary" onClick={() => done(declareForDraft(c, true))}>
          Declare for the draft
        </button>
      </Next>
    );
  }

  if (p?.kind === 'draftResult') {
    return (
      <Next eyebrow="The draft" title={p.drafted ? 'Drafted' : 'Undrafted'} body={p.text}>
        <button className="primary" onClick={() => done(afterDraftResult(c))}>
          {p.drafted ? 'Report to camp' : 'See free-agent offers'}
        </button>
      </Next>
    );
  }

  if (p?.kind === 'tryout') {
    return (
      <Next eyebrow="Tryout" title={`The ${p.team.name} want a look`} body={`Four kicks: ${tryoutKicks().join(', ')} yards. Make three and the job is yours for the rest of the season.`}>
        <button className="ghost" onClick={() => done({ ...c, pending: null })}>
          Pass
        </button>
        <button
          className="primary"
          onClick={() =>
            setOverlay({
              kind: 'series',
              title: `${p.team.short} tryout`,
              intro: 'Make three of four.',
              kicks: tryoutKicks().map((d, i) => ({ setup: kick(c, d, (['M', 'R', 'L', 'M'] as Hash[])[i], 6, 180) })),
              verdict: (m) => (m.filter(Boolean).length >= 3 ? `The ${p.team.name} sign you.` : 'They thank you for coming in.'),
              done: (m) => done(resolveTryout(c, m)),
            })
          }
        >
          Start tryout
        </button>
      </Next>
    );
  }

  if (p?.kind === 'review') {
    const l = p.line;
    return (
      <Next eyebrow={`${l.year} season review`} title={`${l.label} season${l.postseason && l.postseason !== 'No postseason' ? ` · ${l.postseason}` : ''}`} body={p.notes.join(' · ')}>
        {l.honors.length > 0 && <div className="honor-row">{l.honors.map((h) => <span key={h} className="chip">{h}</span>)}</div>}
        <button className="primary" onClick={() => done(afterReview(c))}>
          On to the offseason
        </button>
      </Next>
    );
  }

  if (p?.kind === 'offseason') {
    const nextStep =
      c.stage === 'hs' ? (c.seasonNo === 1 ? 'Summer showcase' : 'College offers') : c.stage === 'college' ? (c.seasonNo >= 3 ? 'The draft decision' : 'Next season') : 'Next season';
    return (
      <Next eyebrow="Offseason" title="Get better" body={`Offseason camp pays the biggest chunk of skill points all year. Spend them, then move on. Age ${c.age}.${canEnterPortal(c) ? ' Thinking about transferring? Do camp first: entering the portal ends your offseason.' : ''}`}>
        {!p.campDone && (
          <>
            <button className="ghost" onClick={() => done(applyOffseasonCamp(c, [0, 1, 2, 3, 4].map(() => Math.random() < 0.55)))}>
              Sim camp
            </button>
            <button
              className="primary"
              onClick={() =>
                setOverlay({
                  kind: 'series',
                  title: 'Offseason camp',
                  intro: `Five kicks with wind. Each make adds points on top of the base.`,
                  kicks: [35, 42, 47, 50, 53].map((d, i) => ({ setup: kick(c, d, (['L', 'R', 'M', 'L', 'R'] as Hash[])[i], 6 + i * 2, [90, 270, 180, 45, 0][i]) })),
                  done: (m) => done(applyOffseasonCamp(c, m)),
                })
              }
            >
              Attend camp
            </button>
          </>
        )}
        <button className="ghost" onClick={goSkills}>
          Spend points ({Math.floor(c.points)})
        </button>
        {canEnterPortal(c) && (
          <button className="ghost" onClick={() => done(enterPortal(c))}>
            Enter transfer portal
          </button>
        )}
        {c.stage === 'nfl' && (
          <button className="ghost danger" onClick={() => done(retire(c))}>
            Retire
          </button>
        )}
        <button className="primary" onClick={() => done(finishOffseason(c))}>
          {nextStep} →
        </button>
      </Next>
    );
  }

  const g = currentGame(c);
  if (g) {
    const lvl = CONFIG.levels[c.level];
    return (
      <Next
        eyebrow={g.label ?? `${lvl.label} · Week ${g.week}`}
        title={`${g.home ? 'vs' : 'at'} ${g.opp.name}`}
        body={`${CONFIG.weather[g.weather].label}, ${g.tempF}° · wind ${g.windMph} mph. ${c.role === 'starter' ? 'You kick every field goal and extra point the coach sends you out for.' : `You're the backup behind ${c.rival?.name}. Win the job back if he slumps.`}`}
      >
        {!c.drillDone && c.role !== 'unsigned' && <span className="note">Weekly drill available on the Practice tab.</span>}
        <button
          className="primary"
          onClick={() => {
            sound.start();
            setOverlay({ kind: 'game' });
          }}
        >
          Play {g.label ? 'game' : `week ${g.week}`}
        </button>
      </Next>
    );
  }

  if (c.role === 'unsigned' && c.inSeason) {
    return (
      <Next eyebrow={`Unsigned · Week ${c.week + 1}`} title="Waiting for a call" body="Teams call when their kicker is hurt or slumping. Keep your leg ready.">
        <button className="ghost danger" onClick={() => done(retire(c, 'Walks away while unsigned.'))}>
          Retire
        </button>
        <button className="primary" onClick={() => done(simUnsignedWeek(c))}>
          Next week
        </button>
      </Next>
    );
  }

  return <Next eyebrow="" title="Nothing scheduled" body="" />;
}

function Next({ eyebrow, title, body, children }: { eyebrow: string; title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="next-up">
      <div className="eyebrow">{eyebrow}</div>
      <h2 className="next-title">{title}</h2>
      {body && <p className="lede">{body}</p>}
      <div className="btn-row">{children}</div>
    </div>
  );
}

function Offers({ title, offers, c, onPick, eyebrow, footer }: { title: string; offers: Offer[]; c: Career; onPick: (o: Offer) => void; eyebrow?: string; footer?: React.ReactNode }) {
  return (
    <div className="next-up">
      <div className="eyebrow">{eyebrow ?? (c.stars && c.stage === 'hs' ? `${'★'.repeat(c.stars)}${'☆'.repeat(5 - c.stars)} recruit` : 'Offers')}</div>
      <h2 className="next-title">{title}</h2>
      <div className="offers">
        {offers.map((o) => (
          <div key={o.id} className="offer" style={{ '--team': o.team.primary, '--team2': o.team.secondary } as CSSProperties}>
            <div className="offer-band" />
            <div className="offer-body">
              <div className="offer-kind">{{ walkon: 'Walk-on', scholarship: 'Scholarship', starter: 'Starting job', drafted: 'Drafted', udfa: 'Undrafted free agent', freeAgent: 'Contract', transfer: o.rivalOvr === null ? 'Transfer · starting job' : 'Transfer · compete' }[o.kind]}</div>
              <div className="offer-title">{o.title}</div>
              <p className="note">{o.note}</p>
              <p className="note">{o.rivalOvr === null ? 'The job is yours.' : `Camp battle vs a kicker rated about ${o.rivalOvr}.`}</p>
              {o.contract && <p className="note">{o.contract.years} yr · ${o.contract.salary.toFixed(2)}M/yr</p>}
              <button className="primary" onClick={() => onPick(o)}>
                Choose
              </button>
            </div>
          </div>
        ))}
      </div>
      {offers.length === 0 && <p className="note">No schools reached out.</p>}
      {footer}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Business (NFL): money, staff, endorsements

function Business({ c, setC }: { c: Career; setC: (c: Career) => void }) {
  const B = CONFIG.business;
  const money = c.money ?? 0;
  const staff = c.staff ?? noStaff();
  const campOpen = c.pending?.kind === 'offseason' && !c.pending.campDone;
  const m = (n: number) => `$${n.toFixed(2)}M`;
  const row = (key: StaffKey, title: string, effect: string, cost: number, have: boolean, tier = 1, upgrade = false) => (
    <div className={`staff-row ${have ? 'have' : ''}`} key={`${key}${tier}`}>
      <div>
        <div className="staff-name">{title}</div>
        <div className="note">{effect}</div>
      </div>
      <div className="staff-act">
        <div className="staff-cost">{m(cost)} a season</div>
        {have ? (
          <button className="ghost small" onClick={() => setC(fire(c, key))}>
            Let go
          </button>
        ) : (
          <button className="primary small" disabled={money < hireCost(c, key, tier)} onClick={() => setC(hire(c, key, tier))}>
            {upgrade ? `Upgrade · ${m(hireCost(c, key, tier))}` : `Hire · ${m(hireCost(c, key, tier))}`}
          </button>
        )}
      </div>
    </div>
  );
  return (
    <div className="home-grid">
      <section className="card">
        <h2>Money</h2>
        <div className="line-grid">
          <Stat k="In the bank" v={m(money)} />
          <Stat k="Salary" v={c.contract ? `${m(c.contract.salary)}` : '—'} />
          <Stat k="Years left" v={c.contract ? (c.contract.years > 0 ? c.contract.years : 'Expiring') : '—'} />
          <Stat k="Staff cost" v={m(staffCost(staff))} />
        </div>
        <p className="note">Your salary lands in the bank at the end of each season. Staff are paid for a season when you hire them, and again at the start of each season after that. If you can't cover them, they leave.</p>
        <h2>Endorsements</h2>
        {(c.deals ?? []).length === 0 && <p className="note">No offers right now. Honors, titles and broken records bring brands to the table after the season.</p>}
        {(c.deals ?? []).map((d) => {
          const blocked = d.catch === 'camp' && !campOpen;
          return (
            <div className="staff-row" key={d.id}>
              <div>
                <div className="staff-name">
                  {d.brand} · {m(d.pay)}
                </div>
                <div className="note">{d.text}{blocked ? ' You already went to camp, so this one is off the table.' : ''}</div>
              </div>
              <div className="staff-act">
                <button className="primary small" disabled={blocked} onClick={() => setC(answerDeal(c, d.id, true))}>
                  Sign
                </button>
                <button className="ghost small" onClick={() => setC(answerDeal(c, d.id, false))}>
                  Pass
                </button>
              </div>
            </div>
          );
        })}
      </section>
      <section className="card">
        <h2>Your staff</h2>
        {B.coach.map((k, i) =>
          row('coach', k.name, `Skill points come ${Math.round(k.bonus * 100)}% faster.`, k.cost, staff.coach === i + 1, i + 1, staff.coach > 0 && staff.coach < i + 1),
        )}
        {row('psych', 'Sports psychologist', 'Slumps hit softer and clear up twice as fast.', B.psych.cost, staff.psych)}
        {row('trainer', 'Personal trainer', `From your mid-30s, your leg loses ${B.trainer.agingSave} less Power each year.`, B.trainer.cost, staff.trainer)}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skills

function Skills({ c, setC }: { c: Career; setC: (c: Career) => void }) {
  // Spending is permanent once you leave the tab; until then, Undo walks it back.
  const [undo, setUndo] = useState<Career[]>([]);
  const spend = (key: SkillKey) => {
    const n = spendPoint(c, key);
    if (n === c) return;
    setUndo([...undo, c].slice(-30));
    setC(n);
  };
  return (
    <div className="skills">
      <div className="skills-head">
        <div>
          <div className="eyebrow">Skill points</div>
          <div className="big-num">{Math.floor(c.points)}</div>
        </div>
        <p className="note">
          Costs: 1 point per level below 60, 2 from 60 to 79, 3 from 80 to 89, 5 from 90 up. Points come slower once you are among the best. Undo works until you leave this tab.{' '}
          {c.age >= 33 ? 'From your mid-thirties Power slips each year, so points go toward holding it up.' : ''}
        </p>
        <button className="ghost small undo" disabled={!undo.length} onClick={() => { setC(undo[undo.length - 1]); setUndo(undo.slice(0, -1)); }}>
          Undo{undo.length ? ` (${undo.length})` : ''}
        </button>
      </div>
      {SKILLS.map(({ key, label, blurb }) => {
        const v = c.skills[key];
        const cost = levelCost(v);
        const can = c.points >= cost && v < 99;
        return (
          <div key={key} className="skill">
            <div className="skill-top">
              <div className="skill-name">{label}</div>
              <div className="skill-v">{v}</div>
            </div>
            <div className="skill-bar" role="meter" aria-label={label} aria-valuenow={v} aria-valuemin={1} aria-valuemax={99}>
              <div className="skill-fill" style={{ width: `${v}%` }} />
              {[60, 80, 90].map((t) => (
                <div key={t} className="skill-tick" style={{ left: `${t}%` }} />
              ))}
            </div>
            <div className="skill-foot">
              <span className="note">{blurb}</span>
              <span className="note">{v < 99 ? `Next: ${nextLevelEffect(key as SkillKey, c.skills)}` : 'Maxed'}</span>
              <button className={can ? 'primary small' : 'ghost small'} disabled={!can} aria-label={`Raise ${label} for ${cost} point${cost > 1 ? 's' : ''}`} onClick={() => spend(key as SkillKey)}>
                +1 · {v < 99 ? `${cost} pt${cost > 1 ? 's' : ''}` : '—'}
              </button>
            </div>
          </div>
        );
      })}
      <h2>Traits</h2>
      <div className="traits">
        {TRAITS.map((t) => {
          const have = (c.traits ?? []).includes(t.id);
          const [now, goal] = t.progress(c.counters ?? blankCounters());
          return (
            <div key={t.id} className={`trait ${have ? 'have' : ''}`}>
              <div className="trait-name">
                {have ? '★ ' : ''}
                {t.name}
              </div>
              <div className="trait-effect">{t.effect}</div>
              <div className="note">{have ? 'Unlocked' : `${t.goal} · ${Math.min(now, goal)}/${goal}`}</div>
              {!have && (
                <div className="rec-bar" aria-hidden="true">
                  <div style={{ width: `${Math.min(100, (now / goal) * 100)}%` }} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Practice: the weekly drill

function drillKicks(c: Career, key: SkillKey): { kicks: SeriesKick[]; intro: string } {
  const range = Math.floor(maxRangeYd(c.skills));
  switch (key) {
    case 'power':
      return { intro: 'Three kicks at the edge of your range.', kicks: [range - 6, range - 3, range - 1].map((d) => ({ setup: kick(c, d) })) };
    case 'accuracy':
      return { intro: 'Three kicks from the hashes. Hit the sweet spot.', kicks: [38, 42, 46].map((d, i) => ({ setup: kick(c, d, i % 2 ? 'R' : 'L') })) };
    case 'composure':
      return { intro: 'Three kicks with the pressure turned all the way up.', kicks: [36, 40, 44].map((d) => ({ setup: kick(c, d), pressure: 0.9, label: 'Pressure' })) };
    case 'windControl':
      return { intro: 'Three kicks in a stiff crosswind.', kicks: [35, 40, 44].map((d, i) => ({ setup: kick(c, d, 'M', 15 + i * 3, i % 2 ? 270 : 90) })) };
    case 'consistency':
      return { intro: 'The same 43-yarder, three times.', kicks: [43, 43, 43].map((d) => ({ setup: kick(c, d, 'L', 4, 135) })) };
  }
}

function Practice({ c, setC, setOverlay }: { c: Career; setC: (c: Career) => void; setOverlay: (o: Overlay) => void }) {
  const can = c.inSeason && !c.drillDone && c.role !== 'unsigned' && !c.pending;
  return (
    <div className="practice">
      <div className="eyebrow">Weekly drill</div>
      <h2 className="next-title">{can ? 'Pick a skill to work on' : c.drillDone ? 'Drill done this week' : 'Drills run during the season'}</h2>
      <p className="lede">
        Three kicks. Each make adds {CONFIG.career.points.drillPerMake} toward the skill you pick, and progress carries over to the next drill.
        {c.drillBank ? ` Carried over: ${c.drillBank}.` : ''}
      </p>
      <div className="drill-grid">
        {SKILLS.map(({ key, label, blurb }) => {
          const d = drillKicks(c, key);
          return (
            <div key={key} className="card drill">
              <h3>{label}</h3>
              <p className="note">{d.intro}</p>
              <p className="note dim">{blurb}</p>
              <div className="btn-row">
                <button className="ghost small" disabled={!can} onClick={() => setC(applyDrill(c, key, d.kicks.map(() => Math.random() < 0.6)))}>
                  Sim
                </button>
                <button
                  className="primary small"
                  disabled={!can}
                  onClick={() =>
                    setOverlay({
                      kind: 'series',
                      title: `${label} drill`,
                      intro: d.intro,
                      kicks: d.kicks,
                      done: (m) => {
                        setC(applyDrill(c, key, m));
                        setOverlay(null);
                      },
                    })
                  }
                >
                  Kick
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Depth chart

function Depth({ c }: { c: Career }) {
  const me = { name: c.kicker.name, ovr: overall(c.skills), role: c.role };
  const rows = c.rival ? [me, { name: c.rival.name, ovr: c.rival.overall, role: c.role === 'starter' ? 'backup' : 'starter' }] : [me];
  rows.sort((a, b) => (a.role === 'starter' ? -1 : 1) - (b.role === 'starter' ? -1 : 1));
  return (
    <div className="depth">
      <div className="eyebrow">{c.team?.name ?? 'No team'} · Kickers</div>
      <h2 className="next-title">Depth chart</h2>
      {rows.map((r, i) => (
        <div key={r.name} className={`depth-row ${r.name === me.name ? 'me' : ''}`}>
          <div className="depth-pos">K{i + 1}</div>
          <div className="depth-name">
            {r.name}
            <span className="note"> {r.role === 'starter' ? 'Starter' : r.role === 'backup' ? 'Backup' : 'Unsigned'}</span>
          </div>
          <div className="depth-bar">
            <div style={{ width: `${r.ovr}%` }} />
          </div>
          <div className="depth-ovr">{r.ovr}</div>
        </div>
      ))}
      <p className="note">
        {c.pending?.kind === 'camp'
          ? `Camp competition coming: ${c.pending.rival.name}.`
          : c.role === 'backup'
            ? `You get your chance if ${c.rival?.name} slumps or gets hurt. Recent kicks: ${c.rivalForm.map((m) => (m ? '✓' : '✗')).join(' ') || 'none yet'}.`
            : c.rival
              ? `${c.rival.name} will push you in camp next season.`
              : 'No one is pushing you right now.'}
      </p>
      {c.nemesis && (
        <div className="nemesis card">
          <div className="eyebrow">Your rival</div>
          <div className="nemesis-name">{c.nemesis.name}</div>
          <p className="note">
            {c.nemesis.note === 'the senior you fought for the job' ? 'The senior you fought for the job in high school.' : `Your old high school rival. Now ${c.nemesis.note}.`}
          </p>
        </div>
      )}
      {c.contract && (
        <p className="note">
          Contract: {c.contract.years} year{c.contract.years === 1 ? '' : 's'} left at ${c.contract.salary.toFixed(2)}M.
        </p>
      )}
      {c.stage === 'nfl' && c.lastTen.length > 0 && (
        <p className="note">
          Last {c.lastTen.length} field goals: {c.lastTen.map((m) => (m ? '✓' : '✗')).join(' ')}. Below {Math.round(CONFIG.career.nfl.hotSeatPct * 100)}% brings in competition; below {Math.round(CONFIG.career.nfl.cutPct * 100)}% gets you cut.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Career stats

function Stats({ c, hideTotals = false }: { c: Career; hideTotals?: boolean }) {
  const lines = [...c.history, ...(c.inSeason && c.season ? [{ ...c.season, label: `${c.season.label} (now)` }] : [])];
  const fgs = c.log.filter((k) => !k.xp);
  const buckets = [
    [0, 29, 'Under 30'],
    [30, 39, '30-39'],
    [40, 49, '40-49'],
    [50, 99, '50+'],
  ] as const;
  const t = careerTotals({ ...c, history: lines });
  return (
    <div className="stats">
      {!hideTotals && <ReportButton c={c} />}
      <div className="line-grid wide" hidden={hideTotals}>
        <Stat k="Field goals" v={`${t.fgm}/${t.fga}`} />
        <Stat k="FG%" v={t.fga ? Math.round((t.fgm / t.fga) * 100) : '—'} />
        <Stat k="Extra points" v={`${t.xpm}/${t.xpa}`} />
        <Stat k="Points" v={t.points} />
        <Stat k="Longest" v={c.longest || '—'} />
      </div>
      <h2>Accuracy by distance</h2>
      <div className="buckets">
        {buckets.map(([lo, hi, l]) => {
          const b = fgs.filter((k) => k.d >= lo && k.d <= hi);
          const m = b.filter((k) => k.made).length;
          return (
            <div key={l} className="bucket">
              <div className="bucket-l">{l}</div>
              <div className="bucket-v">{b.length ? `${m}/${b.length}` : '—'}</div>
              {b.length > 0 && <div className="bucket-pct">{Math.round((m / b.length) * 100)}%</div>}
            </div>
          );
        })}
      </div>
      <h2>Season by season</h2>
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Year</th>
              <th>Team</th>
              <th>Season</th>
              <th>Role</th>
              <th>W-L</th>
              <th>FG</th>
              <th>%</th>
              <th>Long</th>
              <th>XP</th>
              <th>Pts</th>
              <th>Honors</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td>{l.year}</td>
                <td>{l.teamShort}</td>
                <td>{l.label}</td>
                <td>{l.role === 'starter' ? 'K1' : l.role === 'backup' ? 'K2' : '—'}</td>
                <td>
                  {l.w}-{l.l}
                </td>
                <td>
                  {l.fgm}/{l.fga}
                </td>
                <td>{l.fga ? Math.round((l.fgm / l.fga) * 100) : '—'}</td>
                <td>{l.long || '—'}</td>
                <td>
                  {l.xpm}/{l.xpa}
                </td>
                <td>{l.points}</td>
                <td>{[...l.honors, l.postseason && /Champion/.test(l.postseason) ? l.postseason : ''].filter(Boolean).join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <RecordBookView c={c} />
      <h2>Trophy case</h2>
      {c.titles.length + c.honors.length + (c.recordsBroken?.length ?? 0) === 0 ? (
        <p className="note">Empty for now. All-state, All-American, Pro Bowls and titles land here.</p>
      ) : (
        <div className="trophies">
          {c.titles.map((h) => (
            <div key={h} className="trophy title">
              🏆 {h}
            </div>
          ))}
          {c.honors.map((h, i) => (
            <div key={h + i} className="trophy">
              {h}
            </div>
          ))}
          {(c.recordsBroken ?? []).map((h, i) => (
            <div key={h + i} className="trophy record">
              ★ {h}
            </div>
          ))}
        </div>
      )}
      <p className="note">Records to chase: the NFL's longest field goal (66 yards) and its career scoring record (2,673 points).</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Retirement

function Summary({ c, onMenu }: { c: Career; onMenu: () => void }) {
  const s = c.summary!;
  useEffect(() => {
    const first = c.history[0]?.year ?? c.year;
    addLegacy({ name: c.kicker.name, years: `${first}-${c.year}`, verdict: s.verdict, points: s.points, nflPoints: s.nflPoints, longest: s.longest, titles: s.titles.length, honors: s.honors.length });
  }, []);
  return (
    <div className="screen panel-screen" style={{ '--accent': accentFor(c.team) } as CSSProperties}>
      <div className="panel-wrap">
        <div className="eyebrow">Career summary · Retired at {c.age}</div>
        <h1 className="panel-title">{c.kicker.name}</h1>
        <div className="verdict">
          <div className="verdict-big">{s.verdict}</div>
          <p className="lede">{s.verdictNote}</p>
        </div>
        <div className="line-grid wide">
          <Stat k="Career points" v={s.points} />
          <Stat k="NFL points" v={s.nflPoints} />
          <Stat k="Field goals" v={`${s.fgm}/${s.fga}`} />
          <Stat k="Extra points" v={`${s.xpm}/${s.xpa}`} />
          <Stat k="Longest" v={s.longest} />
          <Stat k="NFL seasons" v={s.nflSeasons} />
        </div>
        {(s.titles.length > 0 || s.honors.length > 0) && (
          <div className="trophies">
            {s.titles.map((h) => (
              <div key={h} className="trophy title">
                🏆 {h}
              </div>
            ))}
            {s.honors.map((h, i) => (
              <div key={h + i} className="trophy">
                {h}
              </div>
            ))}
          </div>
        )}
        <Stats c={c} hideTotals />
        <div className="btn-row">
          <button className="primary" onClick={onMenu}>
            Back to menu
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Schedule, standings, playoff race

function RaceLine({ c }: { c: Career }) {
  const r = playoffRace(c);
  if (!r) return null;
  return <div className={`race race-${r.state}`}>{r.text}</div>;
}

function Schedule({ c }: { c: Career }) {
  const st = c.standings;
  const rows = st ? sorted(st) : [];
  const lvl = c.level;
  const S = CONFIG.career.seasons;
  const cutRank = lvl === 'nfl' ? S.nfl.playoffSeeds : null;
  const lineWins = lvl === 'hs' ? S.hs.playoffWins : lvl === 'college' ? S.college.playoffWins : null;
  const post = c.schedule.filter((g) => g.playoff);
  if (!c.inSeason && !c.season) return <p className="note">No season in progress.</p>;
  return (
    <div className="schedule">
      <RaceLine c={c} />
      <div className="sched-grid">
        <section>
          <h2>{c.season?.year ?? c.year} schedule</h2>
          <div className="sched-list">
            {c.schedule.map((g, i) => {
              const r = g.result;
              const next = i === c.week && c.inSeason;
              const res = r ? (r.us > r.them ? 'W' : r.us < r.them ? 'L' : 'T') : null;
              return (
                <div key={i} className={`sched-row ${next ? 'next' : ''} ${g.playoff ? 'post' : ''}`}>
                  <span className="sr-wk">{g.label ? g.label : `Wk ${g.week}`}</span>
                  <span className="sr-opp">
                    <i style={{ background: g.opp.primary }} />
                    {g.home ? 'vs' : 'at'} {g.opp.name}
                  </span>
                  {r && g.opp.short !== '—' ? (
                    <span className={`sr-res ${res === 'W' ? 'good' : res === 'L' ? 'miss' : ''}`}>
                      {res} {r.us}-{r.them}
                      {r.ot ? ' OT' : ''}
                    </span>
                  ) : (
                    <span className="sr-res dim">{next ? 'Next' : `${CONFIG.weather[g.weather].label}`}</span>
                  )}
                  {r && r.kicks.length > 0 && (
                    <span className="sr-kicks">
                      {r.kicks.filter((k) => !k.xp && k.made).length}/{r.kicks.filter((k) => !k.xp).length} FG
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {post.length > 0 && (
            <>
              <h2>Postseason</h2>
              <div className="bracket">
                {post.map((g, i) => {
                  const r = g.result;
                  return (
                    <div key={i} className={`br-round ${r ? (r.us > r.them ? 'won' : 'lost') : 'live'}`}>
                      <div className="br-label">{g.label}</div>
                      <div className="br-opp">vs {g.opp.name}</div>
                      <div className="br-res">{r ? `${r.us > r.them ? 'Won' : 'Lost'} ${r.us}-${r.them}` : 'Up next'}</div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
        <section>
          <h2>{st?.title ?? 'Standings'}</h2>
          {rows.length === 0 ? (
            <p className="note">No standings while unsigned.</p>
          ) : (
            <div className="table-wrap">
              <table className="tbl standings">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Team</th>
                    <th>W</th>
                    <th>L</th>
                    <th>Pct</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const showLine = (cutRank !== null && i === cutRank) || (lineWins !== null && i > 0 && rows[i - 1].w >= lineWins && r.w < lineWins);
                    return (
                      <tr key={r.name} className={`${r.me ? 'me' : ''} ${showLine ? 'cut' : ''}`}>
                        <td>{i + 1}</td>
                        <td>
                          <i className="dot" style={{ background: r.primary }} />
                          {r.name}
                        </td>
                        <td>{r.w}</td>
                        <td>{r.l}</td>
                        <td>{r.w + r.l ? (r.w / (r.w + r.l)).toFixed(3).replace(/^0/, '') : '.000'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="note">
            {lvl === 'nfl'
              ? `Top ${S.nfl.playoffSeeds} in the conference make the playoffs; the 1 seed gets a bye. The line marks the cut.`
              : lvl === 'hs'
                ? `${S.hs.playoffWins} wins makes the state playoffs (up to 4 rounds).`
                : `${S.college.playoffWins} wins makes the playoff; ${S.college.bowlWins} wins gets a bowl game.`}
          </p>
        </section>
      </div>
    </div>
  );
}

function RecordBookView({ c }: { c: Career }) {
  // Current books first; college books stay on display after you leave for the NFL.
  const books: RecordBook[] = [...(c.records ? [c.records] : []), ...(c.collegeBooks ?? [])];
  if (!books.length) return null;
  return (
    <>
      {books.map((b) => (
        <BookView key={b.title} b={b} />
      ))}
    </>
  );
}

function BookView({ b }: { b: RecordBook }) {
  const pro = b.scope === 'nfl' || b.scope === 'fbs';
  return (
    <>
      <h2>{b.title}</h2>
      <div className="records">
        {b.entries.map((e) => {
          const pct = Math.min(100, (e.mine / Math.max(1, e.value)) * 100);
          return (
            <div key={e.kind} className={`rec ${e.brokenYear ? 'broken' : ''}`}>
              <div className="rec-top">
                <span className="rec-label">{e.label}</span>
                <span className="rec-val">{e.brokenYear ? `${e.mine} · record since ${e.brokenYear}` : `${e.mine} / ${e.value}`}</span>
              </div>
              <div className="rec-bar" aria-hidden="true">
                <div style={{ width: `${pct}%` }} />
              </div>
              <div className="note rec-holder">
                {e.brokenYear
                  ? `You broke the ${bookName(b)} record of ${e.value}${pro ? '' : ` (${e.holder})`}.`
                  : `${pro ? `${b.scope === 'nfl' ? 'NFL' : 'FBS'} record` : `Held by ${e.holder}`}: ${e.value}`}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// The league: every other kicker, the award races and the draft board

const ORD = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

function LeagueView({ c }: { c: Career }) {
  const lg = c.league;
  const [sort, setSort] = useState<'score' | 'pct' | 'made' | 'long' | 'pts'>('score');
  const [mine, setMine] = useState(false);
  if (!lg) return <p className="note">No league table right now. It starts with your next season.</p>;
  const me = lg.kickers.find((k) => k.me);
  const races = awardRaces(c);
  const key = (k: LeagueKicker) => (sort === 'score' ? awardScore(k, lg.level) : sort === 'pct' ? (k.fga >= 3 ? lgPct(k) : -1) : sort === 'made' ? k.fgm : sort === 'long' ? k.long : lgPoints(k));
  const rows = (mine && me ? lg.kickers.filter((k) => k.conf === me.conf) : lg.kickers).slice().sort((a, b) => key(b) - key(a));
  const board = draftBoard(c);
  const myBoard = board.findIndex((b) => b.k.me) + 1;
  return (
    <div className="league">
      {races.length > 0 && (
        <>
          <h2>Award races</h2>
          <div className="races">
            {races.map((r) => {
              const inSpot = r.award === 'Second-team All-Pro' ? r.rank === 2 : r.rank > 0 && r.rank <= r.spots;
              return (
                <div key={r.award} className={`race-card ${inSpot ? 'in' : ''}`}>
                  <div className="race-award">{r.award}</div>
                  <div className="race-rank">{r.rank ? ORD(r.rank) : '-'}</div>
                  <div className="note">
                    {r.award === 'Second-team All-Pro' ? 'Goes to the runner-up' : `Top ${r.spots} in ${r.pool}`} · {inSpot ? "you're in right now" : 'you need to climb'}
                  </div>
                  <ol className="race-leaders">
                    {r.leaders.map((k) => (
                      <li key={k.id} className={k.me ? 'me' : ''}>
                        {k.name} <span>{k.short} · {k.fgm}/{k.fga}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </div>
          <p className="note">Voters weigh makes and accuracy, with a little credit for a long one. Only regular-season kicks count.</p>
        </>
      )}
      <h2>{lg.title}</h2>
      <div className="lg-controls">
        <div className="seg">
          {(
            [
              ['score', 'Award race'],
              ['pct', 'FG%'],
              ['made', 'Made'],
              ['long', 'Long'],
              ['pts', 'Points'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={sort === k ? 'on' : ''} aria-pressed={sort === k} onClick={() => setSort(k)}>
              {l}
            </button>
          ))}
        </div>
        {lg.level !== 'hs' && me && (
          <label className="toggle">
            <input id="lgmine" type="checkbox" checked={mine} onChange={() => setMine(!mine)} /> Only the {me.conf}
          </label>
        )}
      </div>
      <div className="table-wrap">
        <table className="tbl standings">
          <thead>
            <tr>
              <th>#</th>
              <th>Kicker</th>
              <th>Team</th>
              <th>OVR</th>
              <th>FG</th>
              <th>%</th>
              <th>Long</th>
              <th>XP</th>
              <th>Pts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((k, i) => (
              <tr key={k.id} className={k.me ? 'me' : ''}>
                <td>{i + 1}</td>
                <td>
                  {k.name}
                  {k.rival && <span className="chip tiny">Rival</span>}
                </td>
                <td>
                  <i className="dot" style={{ background: k.primary }} />
                  {k.short}
                </td>
                <td>{k.overall}</td>
                <td>
                  {k.fgm}/{k.fga}
                </td>
                <td>{k.fga ? Math.round(lgPct(k) * 100) : '-'}</td>
                <td>{k.long || '-'}</td>
                <td>
                  {k.xpm}/{k.xpa}
                </td>
                <td>{lgPoints(k)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {lg.level === 'college' && (
        <>
          <h2>Draft board · kickers</h2>
          <p className="note">
            Juniors and seniors only. Two or three kickers get drafted in a typical year.{' '}
            {myBoard ? `Scouts have you ${ORD(myBoard)} of ${board.length}.` : "You're not draft-eligible until your junior year."}
          </p>
          <ol className="board">
            {board.slice(0, 8).map((b) => (
              <li key={b.k.id} className={b.k.me ? 'me' : ''}>
                {b.k.name} <span>{b.k.short} · {b.k.year === 3 ? 'Jr' : 'Sr'} · OVR {b.k.overall} · {b.k.fgm}/{b.k.fga}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

function ReportButton({ c }: { c: Career }) {
  const [state, setState] = useState<'idle' | 'copied' | 'show'>('idle');
  const text = state === 'idle' ? '' : careerReport(c, readSettings().difficulty);
  return (
    <div className="report">
      <button
        className="ghost small"
        onClick={() => {
          const t = careerReport(c, readSettings().difficulty);
          navigator.clipboard
            .writeText(t)
            .then(() => setState('copied'))
            .catch(() => setState('show'));
        }}
      >
        {state === 'copied' ? 'Report copied' : 'Copy career report'}
      </button>
      <span className="note"> Your real numbers in plain text. Paste it to Claude to tune the game to how you play.</span>
      {state !== 'idle' && <textarea className="code-box" readOnly value={text} aria-label="Career report" onFocus={(e) => e.currentTarget.select()} />}
    </div>
  );
}
