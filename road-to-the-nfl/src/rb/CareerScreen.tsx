// The career hub: next game, schedule, skills, stats and trophies, plus the offseason decisions.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { accentFor } from '../career/look';
import { readSettings } from '../career/story';
import { sorted, type Standings } from '../career/standings';
import { AwardBadges, Confetti } from '../ui/Celebrate';
import { CountUp } from '../ui/CountUp';
import { acceptDraft, careerAt, choosePrep, closeReview, contractText, currentGame, decide, HOF_LINE, hofScore, LEVEL_NAME, levelCost, ovr, PREP, simWeek, SKILL_INFO, skillCap, spend, type GameNews } from './career';
import { GameScreen, Meter, PostGame } from './GameScreen';
import { save } from './store';
import type { RbCareer, RbGameResult, RbSeason, Tally } from './types';

type Tab = 'home' | 'schedule' | 'skills' | 'stats' | 'trophies';
const fmt = (n: number) => n.toLocaleString('en-US');
const avg = (t: Tally) => (t.car ? (t.yds / t.car).toFixed(1) : '0.0');
const YEAR = { hs: ['', 'Junior', 'Senior'], college: ['', 'Freshman', 'Sophomore', 'Junior', 'Senior'] };
export const seasonName = (c: RbCareer) => (c.stage === 'hs' ? YEAR.hs[c.yearIn] : c.stage === 'college' ? YEAR.college[c.yearIn] : c.stage === 'nfl' ? (c.yearIn === 1 ? 'Rookie' : `Year ${c.yearIn}`) : 'Retired');
const ROLE = { starter: 'Starter', committee: 'Splitting carries', backup: 'Backup' };

export function CareerScreen({ initial, onMenu }: { initial: RbCareer; onMenu: () => void }) {
  const [c, setCareer] = useState(initial);
  const [saved, setSaved] = useState(true);
  const [tab, setTab] = useState<Tab>('home');
  const [playing, setPlaying] = useState(false);
  const [simmed, setSimmed] = useState<{ before: RbCareer; end: { career: RbCareer; news: GameNews; result: RbGameResult } } | null>(null);
  const main = useRef<HTMLElement>(null);
  const set = (n: RbCareer) => {
    setCareer(n);
    setSaved(save(n));
  };
  useEffect(() => {
    setSaved(save(initial));
  }, []);
  useEffect(() => {
    main.current?.closest('.career')?.scrollTo({ top: 0 });
  }, [tab]);

  if (playing && currentGame(c))
    return (
      <GameScreen
        c={c}
        onDone={(n) => {
          set(n);
          setPlaying(false);
          setTab('home');
        }}
      />
    );
  if (simmed)
    return (
      <PostGame
        before={simmed.before}
        end={simmed.end}
        onDone={() => {
          set(simmed.end.career);
          setSimmed(null);
        }}
      />
    );
  if (c.pending) return <Between c={c} set={set} />;

  const pts = Math.floor(c.points);
  const tabs: [Tab, string, string][] = [
    ['home', 'Home', '⌂'],
    ['schedule', 'Schedule', '▦'],
    ['skills', 'Skills', '▲'],
    ['stats', 'Stats', '≡'],
    ['trophies', 'Trophies', '★'],
  ];
  const simOne = () => {
    const r = simWeek(c, readSettings().difficulty);
    const result = r.career.schedule[c.week].result!;
    setSimmed({ before: c, end: { ...r, result } });
  };
  return (
    <div className="screen career" style={{ '--accent': accentFor(c.team), '--team': c.team.primary } as CSSProperties}>
      <header className="c-head">
        <div className="c-head-inner">
          <button className="link" onClick={onMenu}>
            ← Menu
          </button>
          <div className="c-id">
            <div className="c-team">{c.team.name}</div>
            <h1 className="c-name">
              {c.name} <span className="c-num">#{c.number}</span>
            </h1>
            <div className="c-sub">
              {c.stage === 'retired' ? 'Retired' : `${LEVEL_NAME[c.stage]} · ${seasonName(c)} · ${c.year} · Age ${c.age} · ${ROLE[c.role]}`}
            </div>
          </div>
          <div className="c-ovr">
            <div className="c-ovr-n">{ovr(c.skills)}</div>
            <div className="c-ovr-l">Overall</div>
          </div>
        </div>
        <nav className="tabs" aria-label="Career sections">
          {tabs.map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>
              {l}
              {k === 'skills' && pts > 0 && c.stage !== 'retired' ? ` · ${pts}` : ''}
            </button>
          ))}
        </nav>
      </header>
      <section className="c-main" ref={main} aria-label={tabs.find(([k]) => k === tab)![1]}>
        {!saved && <p className="note warn">Saving is blocked in this browser window, so this career will not be kept after you close it.</p>}
        <div key={tab} className="tab-in">
          {tab === 'home' && (c.stage === 'retired' ? <Legacy c={c} /> : <Home c={c} set={set} onPlay={() => setPlaying(true)} onSim={simOne} goSkills={() => setTab('skills')} />)}
          {tab === 'schedule' && <Schedule c={c} />}
          {tab === 'skills' && <Skills c={c} set={set} />}
          {tab === 'stats' && <Stats c={c} />}
          {tab === 'trophies' && <Trophies c={c} />}
        </div>
      </section>
      <nav className="tabbar" aria-label="Career sections">
        {tabs.map(([k, l, icon]) => (
          <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>
            <span className="tb-icon" aria-hidden="true">
              {icon}
            </span>
            <span className="tb-l">{l}</span>
            {k === 'skills' && pts > 0 && c.stage !== 'retired' ? <span className="tb-badge">{pts}</span> : null}
          </button>
        ))}
      </nav>
    </div>
  );
}

function Line({ t }: { t: Tally }) {
  const rows: [string, string][] = [
    ['Yards', fmt(t.yds)],
    ['Carries', fmt(t.car)],
    ['Average', avg(t)],
    ['Touchdowns', String(t.td)],
    ['Long', String(t.long)],
    ['100-yard games', String(t.hundred)],
  ];
  return (
    <div className="line-grid">
      {rows.map(([k, v]) => (
        <div key={k} className="stat">
          <div className="stat-v">{v}</div>
          <div className="stat-k">{k}</div>
        </div>
      ))}
    </div>
  );
}

function Home({ c, set, onPlay, onSim, goSkills }: { c: RbCareer; set: (c: RbCareer) => void; onPlay: () => void; onSim: () => void; goSkills: () => void }) {
  const g = currentGame(c);
  const pts = Math.floor(c.points);
  return (
    <div className="home-grid">
      {g && (
        <section className="card next">
          <div className="eyebrow">{g.label ?? `Week ${g.week} of ${c.schedule.filter((x) => !x.playoff).length}`}</div>
          <h2 className="next-title">
            {g.home ? 'vs' : 'at'} {g.opp.name}
          </h2>
          <p className="note">
            {c.season!.w}-{c.season!.l} · {g.opp.strength >= 60 ? 'A tough defense' : g.opp.strength <= 42 ? 'A soft defense' : 'An average defense'} ·{' '}
            {g.dome ? 'Indoors' : g.weather === 'clear' ? 'Clear' : g.weather === 'rain' ? 'Rain' : g.weather === 'snow' ? 'Snow' : 'Cold'}
          </p>
          {c.hurt ? (
            <p className="note warn">
              Out with {c.hurt.what}: {c.hurt.weeks} week{c.hurt.weeks > 1 ? 's' : ''} to go.
            </p>
          ) : (
            <div className="rb-prep" role="group" aria-label="This week's work">
              <span className="eyebrow">{c.prep ? 'This week' : 'Pick your work this week'}</span>
              <div className="rb-prep-row">
                {PREP.map((p) => (
                  <button key={p.id} className={c.prep === p.id ? 'on' : ''} aria-pressed={c.prep === p.id} disabled={!!c.prep && c.prep !== p.id} onClick={() => set(choosePrep(c, p.id))}>
                    <b>{p.label}</b>
                    <span>{p.note}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="btn-row">
            <button className="primary" onClick={onPlay}>
              {c.hurt ? 'Watch the game' : 'Play the game'}
            </button>
            <button className="ghost" onClick={onSim}>
              Sim this week
            </button>
            {pts > 0 && (
              <button className="ghost" onClick={goSkills}>
                Spend {pts} skill point{pts > 1 ? 's' : ''}
              </button>
            )}
          </div>
        </section>
      )}
      <section className="card">
        <h2>This season</h2>
        <Line t={c.season!} />
      </section>
      <section className="card">
        <h2>Coach trust</h2>
        <Meter label="Coach trust" value={c.trust} note={c.trust >= 75 ? 'He wants the ball in your hands' : c.trust >= 45 ? 'Steady' : 'You need a good week'} />
        <h2>Wear</h2>
        <Meter label="Wear" value={c.wear} bad note={c.wear > 55 ? 'Heavy legs: slower, and easier to hurt' : c.wear > 35 ? 'Starting to feel it' : 'Fresh'} />
        <h2>Depth chart</h2>
        <p className="note">
          {ROLE[c.role]}. {c.rival.name} is a {c.rival.ovr}; you're a {ovr(c.skills)}.
          {c.contract ? ` Contract: ${contractText(c.contract)}.` : ''}
        </p>
      </section>
      <section className="card news">
        <h2>News</h2>
        <ul>
          {c.news.slice(0, 7).map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Schedule({ c }: { c: RbCareer }) {
  const rows = c.standings ? sorted(c.standings as Standings) : [];
  if (!c.schedule.length) return <p className="note">No season in progress.</p>;
  return (
    <div className="sched-grid">
      <section>
        <h2>{c.year} schedule</h2>
        <div className="sched-list">
          {c.schedule.map((g, i) => {
            const r = g.result;
            const next = i === c.week && !!c.season;
            return (
              <div key={i} className={`sched-row ${next ? 'next' : ''} ${g.playoff ? 'post' : ''}`}>
                <span className="sr-wk">{g.label ?? `Wk ${g.week}`}</span>
                <span className="sr-opp">
                  <i style={{ background: g.opp.primary }} />
                  {g.home ? 'vs' : 'at'} {g.opp.name}
                </span>
                {r ? (
                  <span className={`sr-res ${r.us > r.them ? 'good' : 'miss'}`}>
                    {r.us > r.them ? 'W' : 'L'} {r.us}-{r.them}
                  </span>
                ) : (
                  <span className="sr-res dim">{next ? 'Next' : ''}</span>
                )}
                {r && <span className="sr-kicks">{r.out ? 'Out' : `${r.me.car} for ${r.me.yds}${r.me.td ? `, ${r.me.td} TD` : ''}`}</span>}
              </div>
            );
          })}
        </div>
      </section>
      <section>
        <h2>{c.standings?.title}</h2>
        <div className="table-wrap" tabIndex={0} role="group" aria-label="Standings table, scrolls sideways">
          <table className="tbl standings">
            <thead>
              <tr>
                <th>#</th>
                <th>Team</th>
                <th>W</th>
                <th>L</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.name} className={`${r.me ? 'me' : ''} ${c.stage === 'nfl' && i === 7 ? 'cut' : ''}`}>
                  <td>{i + 1}</td>
                  <td>
                    <i className="dot" style={{ background: r.primary }} />
                    {r.name}
                  </td>
                  <td>{r.w}</td>
                  <td>{r.l}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">
          {c.stage === 'nfl' ? 'Top 7 in the conference make the playoffs; the 1 seed gets a bye.' : c.stage === 'hs' ? '7 wins makes the state playoffs.' : '10 wins makes the playoff; 6 gets a bowl game.'}
        </p>
      </section>
    </div>
  );
}

function Skills({ c, set }: { c: RbCareer; set: (c: RbCareer) => void }) {
  const [undo, setUndo] = useState<RbCareer[]>([]);
  if (c.stage === 'retired') return <p className="note">The work is done.</p>;
  return (
    <div className="skills">
      <div className="skills-head">
        <div>
          <div className="eyebrow">Skill points</div>
          <div className="big-num">
            <CountUp value={Math.floor(c.points)} />
          </div>
        </div>
        <p className="note">
          Costs: 1 point per level below 60, 2 from 60 to 79, 3 from 80 to 89, 5 from 90 up. Yards, touchdowns, wins and awards earn more.
          {c.age >= 27 ? ' Speed, agility and power have an age ceiling now. Vision and ball security never fade.' : ''}
        </p>
        <button className="ghost small undo" disabled={!undo.length} onClick={() => { set(undo[undo.length - 1]); setUndo(undo.slice(0, -1)); }}>
          Undo{undo.length ? ` (${undo.length})` : ''}
        </button>
      </div>
      {SKILL_INFO.map(({ key, label, blurb }) => {
        const v = c.skills[key];
        const cost = levelCost(v);
        const cap = skillCap(c, key);
        const can = c.points >= cost && v < cap;
        return (
          <div key={key} className="skill">
            <div className="skill-top">
              <div className="skill-name">{label}</div>
              <div className="skill-v">{v}</div>
            </div>
            <div className="skill-bar" role="meter" aria-label={label} aria-valuenow={v} aria-valuemin={1} aria-valuemax={99}>
              <div className="skill-fill" style={{ width: `${v}%` }} />
              {cap < 99 && <div className="skill-cap" style={{ left: `${cap}%` }} title={`Age ceiling ${cap}`} />}
            </div>
            <div className="skill-foot">
              <span className="note">{blurb}</span>
              <span className="note">{v >= cap ? (cap < 99 ? `Age ceiling ${cap}` : 'Maxed') : ''}</span>
              <button className={can ? 'primary small' : 'ghost small'} disabled={!can} aria-label={`Raise ${label} for ${cost} point${cost > 1 ? 's' : ''}`} onClick={() => { setUndo([...undo, c].slice(-30)); set(spend(c, key)); }}>
                +1 · {v < cap ? `${cost} pt${cost > 1 ? 's' : ''}` : '—'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Stats({ c }: { c: RbCareer }) {
  const rows: RbSeason[] = [...c.past, ...(c.season ? [c.season] : [])];
  return (
    <>
      {(['nfl', 'college', 'hs'] as const).map((lv) => {
        const mine = rows.filter((r) => r.level === lv);
        if (!mine.length) return null;
        const t = careerAt(c, lv);
        return (
          <section key={lv}>
            <h2>{LEVEL_NAME[lv]}</h2>
            <div className="table-wrap" tabIndex={0} role="group" aria-label={`${LEVEL_NAME[lv]} stats, scrolls sideways`}>
              <table className="tbl">
                <thead>
                  <tr>
                    {['Year', 'Team', 'W-L', 'G', 'Car', 'Yards', 'Avg', 'TD', 'Long', '100+', 'Fum'].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {mine.map((s) => (
                    <tr key={s.year}>
                      <td>{s.year}</td>
                      <td>
                        <i className="dot" style={{ background: s.primary }} />
                        {s.short}
                      </td>
                      <td>
                        {s.w}-{s.l}
                      </td>
                      <td>{s.g}</td>
                      <td>{s.car}</td>
                      <td>{fmt(s.yds)}</td>
                      <td>{avg(s)}</td>
                      <td>{s.td}</td>
                      <td>{s.long}</td>
                      <td>{s.hundred}</td>
                      <td>{s.fum}</td>
                    </tr>
                  ))}
                  <tr className="me">
                    <td>Total</td>
                    <td />
                    <td />
                    <td>{t.g}</td>
                    <td>{fmt(t.car)}</td>
                    <td>{fmt(t.yds)}</td>
                    <td>{avg(t)}</td>
                    <td>{t.td}</td>
                    <td>{t.long}</td>
                    <td>{t.hundred}</td>
                    <td>{t.fum}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
      <p className="note">Totals include playoff games.</p>
    </>
  );
}

function Trophies({ c }: { c: RbCareer }) {
  return (
    <>
      <h2>Titles and awards</h2>
      {c.titles.length + c.honors.length === 0 ? (
        <p className="note">Nothing on the shelf yet. All-Region starts at 750 yards.</p>
      ) : (
        <div className="trophies">
          {c.titles.map((t) => (
            <div key={t} className="trophy title">
              🏆 {t}
            </div>
          ))}
          {c.honors.map((t) => (
            <div key={t} className="trophy">
              🏅 {t}
            </div>
          ))}
        </div>
      )}
      {c.books.map((b) => (
        <section key={b.title}>
          <h2>{b.title}</h2>
          <div className="records">
            {b.rows.map((r) => {
              const all = careerAt(c, b.level);
              const seasons = [...c.past, ...(c.season ? [c.season] : [])].filter((s) => s.level === b.level);
              const best = r.mine ?? { gameYds: 0, long: all.long, careerYds: all.yds, careerTd: all.td, seasonYds: Math.max(0, ...seasons.map((s) => s.yds)), seasonTd: Math.max(0, ...seasons.map((s) => s.td)) }[r.stat];
              return (
                <div key={r.id} className={`rec ${r.mine ? 'broken' : ''}`}>
                  <div className="rec-top">
                    <span className="rec-label">{r.label}</span>
                    <span className="rec-val">{fmt(r.mine ?? r.mark)}</span>
                  </div>
                  <div className="rec-bar" aria-hidden="true">
                    <div style={{ width: `${Math.min(100, (best / r.mark) * 100)}%` }} />
                  </div>
                  <div className="rec-holder">{r.mine ? `${c.name}, ${r.year} (was ${fmt(r.mark)})` : r.stat === 'gameYds' ? 'The mark to beat' : `Your best: ${fmt(best)}`}</div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Between seasons

function Between({ c, set }: { c: RbCareer; set: (c: RbCareer) => void }) {
  const p = c.pending!;
  const [sure, setSure] = useState(false);
  const style = { '--accent': accentFor(p.kind === 'draft' ? p.team : c.team) } as CSSProperties;
  if (p.kind === 'review') {
    const s = p.season;
    const title = /champions/.test(s.finish) ? s.finish : null;
    return (
      <div className="screen panel-screen" style={style}>
        <div className="panel-wrap">
          <div className="eyebrow">
            {s.year} · {LEVEL_NAME[s.level]} season review
          </div>
          <h1 className="panel-title">
            {s.w}-{s.l} · {s.finish}
          </h1>
          <AwardBadges honors={s.honors} title={title}>
            <p className="note">No awards this year.</p>
          </AwardBadges>
          <section className="card">
            <h2>{s.team}</h2>
            <Line t={s} />
            {p.notes.map((n) => (
              <p key={n} className="note">
                {n}
              </p>
            ))}
            {p.points > 0 && <p className="note">+{p.points} skill points from awards.</p>}
          </section>
          <div className="btn-row">
            <button className="primary" autoFocus onClick={() => set(closeReview(c))}>
              On to the offseason
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (p.kind === 'draft')
    return (
      <div className="screen panel-screen" style={style}>
        <Confetti colors={[p.team.primary, p.team.secondary, '#ffffff']} count={60} />
        <div className="panel-wrap">
          <div className="eyebrow">The NFL draft</div>
          <h1 className="panel-title">{p.team.name}</h1>
          <p className="lede">
            {p.text}. {p.contract.years} year{p.contract.years > 1 ? 's' : ''}, ${p.contract.salary}M a year.
          </p>
          <div className="btn-row">
            <button className="primary" autoFocus onClick={() => set(acceptDraft(c))}>
              Put on the hat
            </button>
          </div>
        </div>
      </div>
    );
  return (
    <div className="screen panel-screen" style={style}>
      <div className="panel-wrap">
        <div className="eyebrow">{c.year} offseason</div>
        <h1 className="panel-title">{p.title}</h1>
        <p className="lede">{p.intro}</p>
        <div className="offers">
          {p.offers.map((o, i) => (
            <div key={o.id} className="offer" style={{ '--team': o.team.primary, '--team2': o.team.secondary } as CSSProperties}>
              <div className="offer-band" />
              <div className="offer-body">
                <div className="offer-kind">{o.kind}</div>
                <div className="offer-title">{o.team.name}</div>
                <p className="note">{o.note}</p>
                <button className="primary" onClick={() => set(decide(c, i))}>
                  {c.stage === 'hs' ? 'Commit' : c.stage === 'college' ? 'Transfer' : o.team.name === c.team.name ? 'Re-sign' : 'Sign'}
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="btn-row">
          {p.stay && (
            <button className="primary" onClick={() => set(decide(c, 'stay'))}>
              {p.stay}
            </button>
          )}
          {p.declare && (
            <button className="primary" onClick={() => set(decide(c, 'declare'))}>
              {p.declare}
            </button>
          )}
          {p.retire && (
            <button className={sure ? 'ghost danger' : 'ghost'} onClick={() => (sure ? set(decide(c, 'retire')) : setSure(true))}>
              {sure ? 'Yes, retire for good' : 'Retire'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Legacy({ c }: { c: RbCareer }) {
  const n = careerAt(c, 'nfl');
  const score = hofScore(c);
  return (
    <div className="home-grid">
      <section className="card next">
        {c.hof && <Confetti colors={['#f2c94c', '#ffffff', c.team.primary]} count={50} />}
        <div className="eyebrow">Career over at {c.age}</div>
        <h2 className="next-title">{c.hof ? 'Hall of Famer' : score > HOF_LINE * 0.6 ? 'One of the great ones' : 'A career to be proud of'}</h2>
        <p className="note">
          {n.car ? `${fmt(n.yds)} NFL rushing yards, ${n.td} touchdowns and $${c.earned.toFixed(1)}M earned over ${c.past.filter((s) => s.level === 'nfl').length} seasons.` : 'He never played a down in the NFL, but the town still talks about him.'}{' '}
          {c.titles.length ? `Champion ${c.titles.length === 1 ? 'once' : `${c.titles.length} times`}.` : ''}
        </p>
      </section>
      <section className="card">
        <h2>NFL career</h2>
        <Line t={n} />
      </section>
      <section className="card news">
        <h2>Honors</h2>
        <ul>
          {[...c.titles, ...c.honors].slice(-12).map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
