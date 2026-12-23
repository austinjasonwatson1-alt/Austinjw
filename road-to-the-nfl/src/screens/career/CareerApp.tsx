import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { currentGame, seasonLabel } from '../../career/career';
import { accentFor, inkOn } from '../../career/look';
import { overall } from '../../career/progression';
import { saveCareer } from '../../career/save';
import { type Career } from '../../career/types';
import { GameDay } from './GameDay';
import { KickSeries } from './KickSeries';
import { STAGE_LABEL, type Overlay, type Tab } from './shared';
import { Home } from './Home';
import { Business } from './Business';
import { Skills } from './Skills';
import { Practice } from './Drills';
import { Depth } from './Depth';
import { Stats, Summary } from './Stats';
import { Schedule } from './Schedule';
import { LeagueView } from './League';
import { Trophies } from './Trophies';
import { HighlightPlayer } from './HighlightPlayer';
import { Ceremony } from './Ceremony';
import { announce } from '../../ui/BadgeToast';
import { awardCareer } from '../../career/badges';

/** Light team colours get darkened behind the white header text. */
const teamShade = (hex: string) => (inkOn(hex) === '#ffffff' ? hex : `color-mix(in srgb, ${hex} 50%, #000)`);

export function CareerApp({ initial, onMenu }: { initial: Career; onMenu: () => void }) {
  const [c, setC] = useState<Career>(initial);
  const [tab, setTab] = useState<Tab>('home');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [saved, setSaved] = useState(true);
  const [more, setMore] = useState(false);
  const [again, setAgain] = useState(false); // watching the retirement ceremony again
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
    announce(awardCareer(c));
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
  if (overlay?.kind === 'highlight') return <HighlightPlayer c={c} h={overlay.h} onBack={() => setOverlay(null)} />;
  if (overlay?.kind === 'series') {
    return <KickSeries title={overlay.title} intro={overlay.intro} kicks={overlay.kicks} career={c} rival={overlay.rival} verdict={overlay.verdict} onDone={overlay.done} onBack={() => setOverlay(null)} />;
  }

  if (c.pending?.kind === 'retired' && c.summary) {
    if (!c.ceremony || again) return <Ceremony c={c} onDone={(n) => { setC(n); setAgain(false); }} />;
    return <Summary c={c} onMenu={onMenu} onCeremony={() => setAgain(true)} />;
  }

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
    ['trophies', `Trophy room${c.titles.length ? ` · ${c.titles.length}` : ''}`],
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
        <div key={tab} className="tab-in">
        {tab === 'home' && <Home c={c} setC={setC} setOverlay={setOverlay} goSkills={() => setTab('skills')} />}
        {tab === 'schedule' && <Schedule c={c} />}
        {tab === 'league' && <LeagueView c={c} />}
        {tab === 'skills' && <Skills c={c} setC={setC} />}
        {tab === 'practice' && <Practice c={c} setC={setC} setOverlay={setOverlay} />}
        {tab === 'depth' && <Depth c={c} />}
        {tab === 'business' && <Business c={c} setC={setC} />}
        {tab === 'stats' && <Stats c={c} />}
        {tab === 'trophies' && <Trophies c={c} onWatch={(h) => setOverlay({ kind: 'highlight', h })} />}
        {s && tab === 'home' && null}
        </div>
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
