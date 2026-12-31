import { fillIn, sitting } from '../../career/late';
import { CountUp } from '../../ui/CountUp';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { sound } from '../../audio/sound';
import { CONFIG } from '../../config';
import { gameSetup, isTitleGame, recordGame, type GameSummary } from '../../career/career';
import { tidy } from '../../career/timeline';
import { addHighlights, highlightScore, highlightTags } from '../../career/highlights';
import { GameSim, type AskMoment, type KickMoment, type KickoffMoment, type TickerLine } from '../../career/gamesim';
import { applyPress, effectiveSkills, hasTrait } from '../../career/story';
import { earnMult } from '../../career/business';
import { kickPoints } from '../../career/progression';
import { accentFor, kitFor, oppKitFor } from '../../career/look';
import type { Career, Highlight, SchedGame } from '../../career/types';
import { KickScene } from '../../kick/KickScene';
import { describeWind, kickoffGoalLineYd, type KickoffInfo, type KickoffType, type KickSetup } from '../../kick/physics';
import { longTargets } from '../../career/records';
import { ScoreBug } from './ScoreBug';
import { awardCareer, readBadges, type BadgeDef } from '../../career/badges';
import { newlyUnlocked } from '../../career/cosmetics';
import { BadgeIcon } from '../../ui/BadgeToast';
import { Confetti, RecordBookCard, TitleCelebration } from '../../ui/Celebrate';

interface Props {
  career: Career;
  game: SchedGame;
  onFinish: (c: Career) => void;
}

const Q = ['', '1st', '2nd', '3rd', '4th', 'OT'];

export function GameDay({ career, game, onFinish }: Props) {
  const role = sitting(career) ? 'backup' : career.role; // resting an injury: someone else kicks
  const sim = useMemo(() => new GameSim(gameSetup(career, game)), [career, game]);
  const [lines, setLines] = useState<TickerLine[]>([]);
  const [phase, setPhase] = useState<'pregame' | 'ticker' | 'ask' | 'kickIntro' | 'kick' | 'koChoice' | 'koIntro' | 'kickoff' | 'post'>('pregame');
  const [koMoment, setKoMoment] = useState<KickoffMoment | null>(null);
  const [koType, setKoType] = useState<KickoffType>('deep');
  const koRef = useRef<KickoffInfo | null>(null);
  const [ask, setAsk] = useState<AskMoment | null>(null);
  const [moment, setMoment] = useState<KickMoment | null>(null);
  const [fast, setFast] = useState(role !== 'starter');
  const [summary, setSummary] = useState<{ c: Career; s: GameSummary; badges: BadgeDef[]; looks: string[] } | null>(null);
  const madeRef = useRef(false);
  // Big makes this game, saved to the highlight reel once the game is recorded.
  const reelRef = useRef<Highlight[]>([]);
  // A long make earlier this game is the new mark to beat (the books update after the game).
  const bestToday = useRef(0);
  const marks = () => longTargets(career).map((t) => ({ ...t, value: Math.max(t.value, bestToday.current) }));
  const kickNo = useRef(0);
  const tickerRef = useRef<HTMLDivElement>(null);
  const accent = accentFor(career.team);
  const team = career.team!;
  const lvl = CONFIG.levels[career.level];

  // Ticker loop
  useEffect(() => {
    if (phase !== 'ticker') return;
    const id = window.setInterval(
      () => {
        const step = sim.next();
        if (step.line) setLines((l) => [...l, step.line!]);
        if (step.kickoff) {
          window.clearInterval(id);
          setKoMoment(step.kickoff);
          setFast(false);
          if (step.kickoff.type === 'onside') {
            setKoType('onside');
            setPhase('koIntro');
          } else setPhase('koChoice');
          return;
        }
        if (step.ask) {
          window.clearInterval(id);
          setAsk(step.ask);
          setFast(false);
          setPhase('ask');
          return;
        }
        if (step.kick) {
          setMoment(step.kick);
          setFast(false);
          setPhase('kickIntro');
        }
        if (step.done) {
          window.clearInterval(id);
          const res = recordGame(career, sim);
          addHighlights(res.career, reelRef.current);
          const had = readBadges();
          const badges = awardCareer(res.career);
          setSummary({ c: res.career, s: res.summary, badges, looks: newlyUnlocked(had, readBadges()) });
          setPhase('post');
        }
      },
      fast ? 70 : 620,
    );
    return () => window.clearInterval(id);
  }, [phase, fast, sim, career]);

  useEffect(() => {
    tickerRef.current?.scrollTo({ top: tickerRef.current.scrollHeight, behavior: 'smooth' });
  }, [lines]);

  useEffect(() => {
    if (phase !== 'koIntro') return;
    const id = window.setTimeout(() => setPhase('kickoff'), 1500);
    return () => window.clearTimeout(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'kickIntro') return;
    const id = window.setTimeout(() => setPhase('kick'), 1500);
    return () => window.clearTimeout(id);
  }, [phase]);

  const last = lines[lines.length - 1];
  const usScore = last?.us ?? 0;
  const themScore = last?.them ?? 0;

  if (phase === 'kickoff' && koMoment) {
    const K = CONFIG.kickoff;
    const tb = K.touchbackYd[career.level];
    const koSetup: KickSetup = { level: career.level, distanceYd: kickoffGoalLineYd(career.level) + 10, hash: 'M', windMph: game.windMph, windToDeg: game.windToDeg, weather: game.weather };
    return (
      <KickScene
        key={`ko${kickNo.current}`}
        mode="game"
        setup={koSetup}
        kickoff={{ type: koType }}
        kicker={effectiveSkills(career, game.weather)}
        home={game.home}
        venue={{ time: game.time ?? 'night', dome: !!game.dome, snowField: game.weather === 'snow' }}
        kickerName={career.kicker.name}
        kickerNumber={career.kicker.number}
        leftFoot={career.kicker.foot === 'L'}
        accent={accent}
        teamKit={kitFor(team, CONFIG.practice.team)}
        oppKit={oppKitFor(game.opp)}
        pressure={koType === 'onside' ? 0.55 : 0.3}
        cardTitle={koType === 'onside' ? 'Onside kick' : koType === 'pin' ? 'Kickoff: pin them in the corner' : 'Kickoff: drive it deep'}
        cardTag={koType === 'onside' ? 'MUST HAVE IT' : undefined}
        weatherLabel={`${CONFIG.weather[game.weather].label} · ${game.tempF}°`}
        endzone={(game.home ? team : game.opp).name.split(' ').slice(-1)[0].toUpperCase()}
        board={[
          game.home ? `${game.opp.short} ${koMoment.them}   ${team.short} ${koMoment.us}` : `${team.short} ${koMoment.us}   ${game.opp.short} ${koMoment.them}`,
          `4TH ${koMoment.clock}`,
        ]}
        seed={career.seed + game.week * 211 + kickNo.current}
        bug={<ScoreBug us={team} them={game.opp} usScore={koMoment.us} themScore={koMoment.them} q={koMoment.q} clock={koMoment.clock} home={game.home} />}
        onResult={(r) => {
          koRef.current = r.ko ?? null;
        }}
        onAgain={() => {
          kickNo.current += 1;
          const k = koRef.current;
          const step =
            koType === 'onside'
              ? sim.answerKickoff({ recovered: !!k?.recovered })
              : sim.answerKickoff({ startYd: k?.startYd ?? tb, quality: k?.outOfBounds ? 'outOfBounds' : k?.touchback ? 'touchback' : (k?.startYd ?? tb) <= tb - 8 ? 'pinned' : 'returned' });
          if (step.line) setLines((l) => [...l, step.line!]);
          setKoMoment(null);
          setPhase('ticker');
          sound.crowd(CONFIG.audio.crowdIdle, 1);
        }}
      />
    );
  }

  if (phase === 'kick' && moment) {
    const setup: KickSetup = {
      level: career.level,
      distanceYd: moment.distance,
      hash: moment.hash,
      windMph: Math.max(0, game.windMph + ((kickNo.current * 7) % 5) - 2),
      windToDeg: game.windToDeg,
      weather: game.weather,
      swirl: !!game.swirl,
    };
    const s = career.season;
    return (
      <KickScene
        key={`k${kickNo.current}`}
        mode="game"
        setup={setup}
        kicker={effectiveSkills(career, game.weather)}
        home={game.home}
        hurry={moment.hurry}
        icingImmune={hasTrait(career, 'iceWater')}
        venue={{ time: game.time ?? 'night', dome: !!game.dome, snowField: game.weather === 'snow' }}
        booth={{
          vouched: moment.vouched,
          seasonLine: s && s.fga ? `${s.fgm} of ${s.fga} on field goals this season` : null,
          longest: s?.long ?? null,
        }}
        kickerName={career.kicker.name}
        kickerNumber={career.kicker.number}
        leftFoot={career.kicker.foot === 'L'}
        accent={accent}
        teamKit={kitFor(team, CONFIG.practice.team)}
        oppKit={oppKitFor(game.opp)}
        pressure={moment.pressure}
        pointsOnMake={kickPoints({ d: moment.distance, made: true, xp: moment.xp, pressure: moment.pressure, gw: false, q: 1, clock: '', by: 'me' }) * CONFIG.career.points.levelMult[career.level] * earnMult(career)}
        iced={moment.iced ? `${game.opp.name} call timeout to ice ${career.kicker.name.split(' ')[0]}.` : null}
        clutch={moment.tag === 'GAME-WINNER' ? 'winner' : moment.tag === 'TO TIE' ? 'tie' : moment.tag === 'GO-AHEAD' ? 'lead' : null}
        recordLong={moment.xp ? null : marks()}
        endzone={(game.home ? team : game.opp).name.split(' ').slice(-1)[0].toUpperCase()}
        board={[
          game.home ? `${game.opp.short} ${moment.them}   ${team.short} ${moment.us}` : `${team.short} ${moment.us}   ${game.opp.short} ${moment.them}`,
          moment.q >= 5 ? 'OVERTIME' : `${['', '1ST', '2ND', '3RD', '4TH'][moment.q]} ${moment.clock}`,
        ]}
        cardTitle={moment.title}
        cardTag={moment.tag ?? undefined}
        weatherLabel={`${CONFIG.weather[game.weather].label} · ${game.tempF}°`}
        seed={career.seed + game.week * 101 + kickNo.current}
        bug={<ScoreBug us={team} them={game.opp} usScore={moment.us} themScore={moment.them} q={moment.q} clock={moment.clock} home={game.home} />}
        onResult={(r, shot) => {
          madeRef.current = r.made;
          if (moment.xp) return;
          const targets = marks();
          if (r.made) bestToday.current = Math.max(bestToday.current, moment.distance);
          const clutch = moment.tag === 'GAME-WINNER' ? 'winner' : moment.tag === 'TO TIE' ? 'tie' : moment.tag === 'GO-AHEAD' ? 'lead' : null;
          const info = { distance: moment.distance, made: r.made, record: targets.some((t) => moment.distance > t.value), clutch, titleGame: isTitleGame(game), playoff: game.playoff } as const;
          const score = highlightScore(info);
          if (!score) return;
          const q = moment.q >= 5 ? 'OT' : `${Q[moment.q]} ${moment.clock}`;
          reelRef.current.push({
            id: `${career.year}-${game.week}-${kickNo.current}`,
            year: career.year,
            stage: career.level,
            title: `${moment.distance}-yard field goal`,
            context: `${game.label ?? `Week ${game.week}`} ${game.home ? 'vs' : 'at'} ${game.opp.name} · ${q}`,
            tags: highlightTags(info),
            made: r.made,
            score,
            shot,
            scene: {
              team: { ...team },
              opp: { ...game.opp },
              home: game.home,
              venue: { time: game.time ?? 'night', dome: !!game.dome, snowField: game.weather === 'snow' },
              board: [
                game.home ? `${game.opp.short} ${moment.them}   ${team.short} ${moment.us}` : `${team.short} ${moment.us}   ${game.opp.short} ${moment.them}`,
                moment.q >= 5 ? 'OVERTIME' : `${['', '1ST', '2ND', '3RD', '4TH'][moment.q]} ${moment.clock}`,
              ],
              endzone: (game.home ? team : game.opp).name.split(' ').slice(-1)[0].toUpperCase(),
              cardTitle: moment.title,
              cardTag: moment.tag ?? undefined,
              clutch,
              recordLong: targets,
              bug: { us: moment.us, them: moment.them, q: moment.q, clock: moment.clock },
              weatherLabel: `${CONFIG.weather[game.weather].label} · ${game.tempF}°`,
            },
          });
        }}
        onAgain={() => {
          kickNo.current += 1;
          const step = sim.answer(madeRef.current);
          if (step.line) setLines((l) => [...l, step.line!]);
          setMoment(null);
          setPhase('ticker');
          sound.crowd(CONFIG.audio.crowdIdle, 1);
        }}
      />
    );
  }

  if (phase === 'post' && summary) return <PostGame career={career} summary={summary.s} after={summary.c} badges={summary.badges} looks={summary.looks} onContinue={(c) => onFinish(c)} />;

  const header = (
    <div className="gd-head">
      <h1 className="sr-only">
        {game.label ?? `Week ${game.week}`}: {team.name} {game.home ? 'vs' : 'at'} {game.opp.name}
      </h1>
      <ScoreBug us={team} them={game.opp} usScore={usScore} themScore={themScore} q={last?.q ?? 1} clock={last?.clock ?? (career.level === 'hs' ? '12:00' : '15:00')} home={game.home} />
      <div className="gd-meta">
        {game.label ?? `Week ${game.week}`} · {CONFIG.weather[game.weather].label}, {game.tempF}° · Wind {game.windMph} mph {game.windMph ? `(${describeWind(game.windMph, game.windToDeg).toLowerCase()})` : ''}
      </div>
    </div>
  );

  return (
    <div className="screen gameday" style={{ '--accent': accent } as CSSProperties}>
      {header}
      {phase === 'pregame' ? (
        <div className="panel-wrap">
          <div className="eyebrow">{game.label ?? `${lvl.label} · Week ${game.week}`}</div>
          <h1 className="panel-title">
            {game.home ? `${game.opp.name} at ${team.name}` : `${team.name} at ${game.opp.name}`}
          </h1>
          <p className="lede">
            {role === 'starter'
              ? `You're the kicker. The game sims drive by drive and stops whenever the coach sends you out. Coach trust: ${career.trust}.`
              : sitting(career)
                ? `You're resting ${career.hurt?.what}. ${fillIn(career).name} kicks today.`
                : `You're the backup behind ${career.rival?.name}. The game sims quickly; stay ready.`}
          </p>
          <div className="btn-row">
            <button
              className="primary"
              onClick={() => {
                sound.start();
                // Dev-only: jump straight to a kickoff moment for automated checks (never in a build).
                if (import.meta.env.DEV) {
                  const f = (window as unknown as { __rtnForce?: { kickoff?: 'onside' | 'key' } }).__rtnForce?.kickoff;
                  if (f) {
                    setKoMoment({ type: f, q: 4, clock: '2:10', us: f === 'onside' ? 17 : 24, them: f === 'onside' ? 24 : 21 });
                    if (f === 'onside') {
                      setKoType('onside');
                      setPhase('koIntro');
                    } else setPhase('koChoice');
                    return;
                  }
                }
                setPhase('ticker');
              }}
            >
              Kickoff
            </button>
          </div>
        </div>
      ) : (
        <div className="ticker-wrap">
          <div className="ticker" ref={tickerRef} role="log" aria-label="Play by play" tabIndex={0}>
            {lines.map((l, i) => (
              <div key={i} className={`tk tk-${l.tone}`}>
                <span className="tk-clock">
                  {Q[l.q] ?? ''} {l.q < 5 ? l.clock : ''}
                </span>
                <span className="tk-text">{l.text}</span>
                <span className="tk-score">
                  {l.us}-{l.them}
                </span>
              </div>
            ))}
            {phase === 'koIntro' && (
              <div className="tk-moment">
                <div className="tkm-big">Onside kick</div>
                <div className="tkm-sub">Hands team on · you need this ball back</div>
              </div>
            )}
            {phase === 'koChoice' && koMoment && (
              <div className="ask" role="group" aria-label="The special teams coach asks how to kick off">
                <div className="ask-who">Special teams coach</div>
                <div className="ask-q">"{koMoment.us === koMoment.them ? 'Tie game' : `Up ${koMoment.us - koMoment.them}`}, {koMoment.clock} left. How do you want to kick it?"</div>
                <p className="note">
                  Deep: through the end zone for a touchback at their {CONFIG.kickoff.touchbackYd[career.level]}. Corner: land it near the goal line by a sideline to pin them inside the {CONFIG.kickoff.touchbackYd[career.level] - 8}, but miss wide and it's out of bounds at their {CONFIG.kickoff.outOfBoundsYd[career.level]}. Squib: no kick to play, no return, {CONFIG.kickoff.squibBurnS} seconds off the clock, they start at their {CONFIG.kickoff.squibStartYd}.
                </p>
                <div className="btn-row">
                  {(['deep', 'pin'] as KickoffType[]).map((t) => (
                    <button
                      key={t}
                      className={t === 'deep' ? 'primary' : 'ghost'}
                      autoFocus={t === 'deep'}
                      onClick={() => {
                        setKoType(t);
                        setPhase('kickoff');
                      }}
                    >
                      {t === 'deep' ? 'Kick it deep' : 'Pin them in the corner'}
                    </button>
                  ))}
                  <button
                    className="ghost"
                    onClick={() => {
                      const step = sim.answerKickoff({ startYd: CONFIG.kickoff.squibStartYd, squib: true });
                      if (step.line) setLines((l) => [...l, step.line!]);
                      setKoMoment(null);
                      setPhase('ticker');
                    }}
                  >
                    Squib it
                  </button>
                </div>
              </div>
            )}
            {phase === 'ask' && ask && (
              <div className="ask" role="group" aria-label="The coach asks if you can make it">
                <div className="ask-who">Coach</div>
                <div className="ask-q">
                  "{ask.distance} yards. That's past where I'd normally send you. Can you make it?"
                </div>
                <p className="note">
                  {ask.spot} · {ask.q >= 5 ? 'OT' : `${['', '1st', '2nd', '3rd', '4th'][ask.q]} ${ask.clock}`} · {ask.us}-{ask.them}. Say yes and make it: big trust gain. Say yes and miss: it craters. Say no: he punts, and remembers.
                </p>
                <div className="btn-row">
                  <button
                    className="primary"
                    autoFocus
                    onClick={() => {
                      const step = sim.answerAsk(true);
                      if (step.line) setLines((l) => [...l, step.line!]);
                      setAsk(null);
                      setPhase('ticker');
                    }}
                  >
                    "I've got it"
                  </button>
                  <button
                    className="ghost"
                    onClick={() => {
                      const step = sim.answerAsk(false);
                      if (step.line) setLines((l) => [...l, step.line!]);
                      setAsk(null);
                      setPhase('ticker');
                    }}
                  >
                    "Not from there"
                  </button>
                </div>
              </div>
            )}
            {phase === 'kickIntro' && moment && (
              <div className="tk-moment">
                <div className="tkm-big">{moment.xp ? 'Extra point' : `${moment.distance}-yard try`}</div>
                <div className="tkm-sub">
                  {moment.tag ? `${moment.tag} · ` : ''}Field goal unit, take the field
                </div>
              </div>
            )}
          </div>
          {phase === 'ticker' && (
            <div className="btn-row">
              <button className="ghost" onClick={() => setFast((f) => !f)}>
                {fast ? 'Normal speed' : role === 'starter' ? 'Fast-forward to my next kick' : 'Fast-forward'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PostGame({ career, summary, after: after0, badges, looks, onContinue }: { career: Career; summary: GameSummary; after: Career; badges: BadgeDef[]; looks: string[]; onContinue: (c: Career) => void }) {
  const [after, setAfter] = useState(after0);
  const [answered, setAnswered] = useState<number | null>(null);
  const press = summary.press;
  const g = summary.game;
  const r = g.result!;
  const won = r.us > r.them;
  const accent = accentFor(career.team);
  const fgs = r.kicks.filter((k) => !k.xp);
  const xps = r.kicks.filter((k) => k.xp);
  // Big news from this game: a title, a playoff win, records, milestones, a game-winner.
  const newTitle = after0.titles.length > career.titles.length ? after0.titles[after0.titles.length - 1].replace(/^\d{4} /, '') : null;
  const nextGame = after0.schedule.length > career.schedule.length ? after0.schedule[after0.schedule.length - 1] : null;
  const advancing = nextGame?.playoff ? nextGame.label ?? null : null;
  const advanceWord = g.playoff ? 'Advancing' : 'Playoff bound';
  const [showTitle, setShowTitle] = useState(!!newTitle);
  const oldIds = new Set((career.highlights ?? []).map((h) => h.id));
  const savedHl = (after0.highlights ?? []).filter((h) => !oldIds.has(h.id));
  const pretty = (n: string) => `${tidy(n)}.`;
  const book = [
    ...(newTitle ? [{ text: `${career.team!.name}: ${newTitle}`, kind: 'title' as const }] : []),
    ...summary.notes.filter((n) => n.startsWith('Game-winning')).map((n) => ({ text: n, kind: 'clutch' as const })),
    ...summary.notes.filter((n) => n.startsWith('NEW ')).map((n) => ({ text: pretty(n), kind: 'record' as const })),
    ...summary.notes.filter((n) => n.startsWith('MILESTONE')).map((n) => ({ text: pretty(n), kind: 'milestone' as const })),
  ];
  const otherNotes = summary.notes.filter((n) => !n.startsWith('NEW ') && !n.startsWith('MILESTONE') && !n.startsWith('Game-winning'));
  const colors = [career.team!.primary, career.team!.secondary, '#f2c94c', '#ffffff'];
  const bonusWhy = [newTitle && 'the title', book.some((b) => b.kind === 'record') && 'records', book.some((b) => b.kind === 'milestone') && 'milestones', after0.season === null || after0.pending?.kind === 'review' ? 'season awards' : null].filter(Boolean).join(', ');
  const myFg = `${fgs.filter((k) => k.made).length}/${fgs.length} field goals, ${xps.filter((k) => k.made).length}/${xps.length} extra points`;
  return (
    <div className="screen panel-screen" style={{ '--accent': accent } as CSSProperties}>
      {showTitle && newTitle && (
        <TitleCelebration
          level={career.level}
          title={newTitle}
          team={career.team!.name}
          line={`${career.team!.short} ${r.us}, ${g.opp.short} ${r.them}${r.ot ? ' (OT)' : ''} · You: ${myFg}`}
          colors={colors}
          onClose={() => setShowTitle(false)}
        />
      )}
      {(newTitle || book.some((b) => b.kind === 'record')) && !showTitle && <Confetti colors={colors} count={50} />}
      <div className="panel-wrap">
        <div className="eyebrow">{g.label ?? `Week ${g.week}`} · Final</div>
        <h1 className={`panel-title ${won ? '' : 'loss'}`}>
          {won ? 'Win' : r.us < r.them ? 'Loss' : 'Tie'} · {career.team!.short} {r.us}, {g.opp.short} {r.them}
          {r.ot ? ' (OT)' : ''}
        </h1>
        {newTitle && (
          <div className="banner-title">
            <span aria-hidden="true">🏆 </span>
            {career.team!.name} · {newTitle}
          </div>
        )}
        {advancing && <AdvanceBanner label={advancing} word={advanceWord} />}
        {!showTitle && <RecordBookCard items={book} heading={newTitle ? 'Championship day' : 'Record book'} />}
        {badges.length > 0 && (
          <section className="card badge-card">
            <h2>{badges.length === 1 ? 'New badge' : `${badges.length} new badges`}</h2>
            <ul className="badge-new">
              {badges.map((b) => (
                <li key={b.id} className="badge on">
                  <BadgeIcon group={b.group} on />
                  <div>
                    <b>{b.name}</b>
                    <span>{b.goal}</span>
                  </div>
                </li>
              ))}
            </ul>
            {looks.length > 0 && <p className="note">Unlocked: {looks.join(', ')}. Wear {looks.length === 1 ? 'it' : 'them'} from Badges and looks on the main menu.</p>}
          </section>
        )}
        {savedHl.length > 0 && (
          <p className="hl-saved">
            <span aria-hidden="true">▶ </span>
            {savedHl.length === 1 ? `${savedHl[0].title} saved to your highlight reel` : `${savedHl.length} kicks saved to your highlight reel`} · watch it in the Trophy room
          </p>
        )}
        <div className="post-grid">
          <section className="card">
            <h2>Your kicks</h2>
            {r.kicks.length === 0 ? (
              <p className="note">{career.role === 'starter' && !sitting(career) ? 'No kicks today.' : `${sitting(career) ? 'You rested.' : 'You watched from the sideline.'}${after.role === 'starter' && !sitting(career) ? ' Next week, the job is yours.' : ''}`}</p>
            ) : (
              <>
                <div className="kick-chart">
                  <div className="kc-axis">
                    {[20, 30, 40, 50, 60].map((d) => (
                      <span key={d} style={{ left: `${((d - 15) / 50) * 100}%` }}>
                        {d}
                      </span>
                    ))}
                  </div>
                  {r.kicks.map((k, i) => (
                    <div
                      key={i}
                      className={`kc-dot ${k.made ? 'good' : 'miss'} ${k.xp ? 'xp' : ''}`}
                      style={{ left: `${((Math.min(65, k.d) - 15) / 50) * 100}%`, top: `${18 + (i % 3) * 14}px` }}
                      title={`${k.xp ? 'XP' : 'FG'} ${k.d} · ${k.made ? 'good' : 'miss'}`}
                    />
                  ))}
                </div>
                <div className="kick-list">
                  {r.kicks.map((k, i) => (
                    <div key={i} className="kl-row">
                      <span>{k.xp ? 'Extra point' : `${k.d}-yd FG`}</span>
                      <span className="kl-when">
                        {Q[k.q]} {k.q < 5 ? k.clock : ''}
                        {k.gw ? ' · clutch' : ''}
                      </span>
                      <span className={k.made ? 'good' : 'miss'}>{k.made ? 'Good' : 'No good'}</span>
                    </div>
                  ))}
                </div>
                <p className="note">
                  FG {fgs.filter((k) => k.made).length}/{fgs.length} · XP {xps.filter((k) => k.made).length}/{xps.length}
                </p>
              </>
            )}
          </section>
          <section className="card">
            <h2>Earned</h2>
            <div className="big-num"><CountUp value={summary.pointsEarned} decimals={1} prefix="+" ms={900} /></div>
            <p className="note">skill points · {Math.floor(after.points)} to spend</p>
            <PointBar points={after.points} from={after.points - summary.pointsEarned} />
            {summary.pointsEarned - summary.kickPoints >= 0.05 && (
              <p className="note">
                {summary.kickPoints.toFixed(1)} from your kicks + {(summary.pointsEarned - summary.kickPoints).toFixed(1)} in bonuses{bonusWhy ? ` (${bonusWhy})` : ''}
              </p>
            )}
            <h2>Coach trust</h2>
            <TrustMeter value={summary.trustAfter} before={summary.trustBefore} />
            {otherNotes.length > 0 && (
              <ul className="notes">
                {otherNotes.map((n, i) => (
                  <li key={i} className={n.startsWith('NEW ') || n.startsWith('MILESTONE') ? 'rec-note' : n.startsWith('Game-winning') ? 'gw-note' : ''}>
                    {n}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        {press && (
          <section className="card press">
            <div className="eyebrow">Press conference · {press.headline}</div>
            <p className="press-q">"{press.question}"</p>
            {answered === null ? (
              <div className="press-choices">
                {press.choices.map((ch, i) => (
                  <button
                    key={ch.label}
                    className="ghost"
                    onClick={() => {
                      setAfter(applyPress(after, press, i));
                      setAnswered(i);
                    }}
                  >
                    <b>{ch.label}</b>
                    <span>"{ch.quote}"</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="note">
                You said: "{press.choices[answered].quote}"{' '}
                {press.choices[answered].trust > 0 ? 'The coach liked that.' : press.choices[answered].trust < 0 ? "The coach didn't love that." : ''}
              </p>
            )}
          </section>
        )}
        {after.slump && (
          <p className="note warn">
            Slump: {after.slump.reason.toLowerCase()}. Composure and touch are down until it fades or you make a big kick.
          </p>
        )}
        <div className="btn-row">
          <button className="primary" onClick={() => onContinue(after)}>
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}

/** Progress toward the next whole skill point. */
export function PointBar({ points, from }: { points: number; from?: number }) {
  const frac = points - Math.floor(points);
  const start = from !== undefined && Math.floor(from) === Math.floor(points) ? Math.max(0, from - Math.floor(from)) : 0;
  return (
    <div className="ptbar" title="Progress toward your next skill point">
      <div className="ptbar-track" aria-hidden="true">
        <div className="ptbar-old" style={{ width: `${start * 100}%` }} />
        <div className="ptbar-new" style={{ left: `${start * 100}%`, width: `${Math.max(0, frac - start) * 100}%` }} />
      </div>
      <div className="ptbar-l">{Math.round(frac * 100)}% of the way to the next point</div>
    </div>
  );
}

export function TrustMeter({ value, before }: { value: number; before?: number }) {
  const d = before === undefined ? 0 : Math.round(value - before);
  return (
    <div className="trust">
      <div className="trust-bar" aria-hidden="true">
        <div className="trust-fill" style={{ width: `${value}%` }} />
        {before !== undefined && <div className="trust-before" style={{ left: `${before}%` }} />}
      </div>
      <div className="trust-txt">
        {Math.round(value)}
        {d !== 0 && <span className={d > 0 ? 'good' : 'miss'}> {d > 0 ? `+${d}` : d}</span>}
        <span className="trust-lbl"> {value >= 75 ? 'Full trust: long tries and big moments' : value >= 45 ? 'Steady' : value >= 20 ? 'Shaky: he may pass on long kicks' : 'On thin ice'}</span>
      </div>
    </div>
  );
}

/** "Advancing to the State Semifinal", with a brass stab. */
function AdvanceBanner({ label, word }: { label: string; word: string }) {
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    sound.fanfare('win');
  }, []);
  return (
    <div className="banner-advance">
      <span className="ba-k">{word}</span> {label}
    </div>
  );
}
