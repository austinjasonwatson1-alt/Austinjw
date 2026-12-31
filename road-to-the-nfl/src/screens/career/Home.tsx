// Career Home tab: the season card, what's next (camp, offers, draft, games), first-day explainer, things to chase.
import { contestKicks, contestOpen, contestRival, contestRivalResults, farewellOver, resolveContest, fillIn, sitting, springQuestion, yards } from '../../career/late';
import { farewellLine, HeirCard, InjuryCard, Spring } from './Late';
import { AwardBadges } from '../../ui/Celebrate';
import { type CSSProperties } from 'react';
import { sound } from '../../audio/sound';
import { CONFIG } from '../../config';
import { afterDraftResult, afterReview, applyOffseasonCamp, applyShowcase, campKicks, canEnterPortal, chooseOffer, choosePortal, enterPortal, currentGame, declareForDraft, finishOffseason, resolveCamp, resolveTryout, retire, rivalCampResults, simUnsignedWeek, toggleAutoXp, toggleBigOnly, tryoutKicks } from '../../career/career';
import { bookName } from '../../career/records';
import { nextMilestones } from '../../career/milestones';
import { coachRangeYd } from '../../career/progression';
import { type Career, type Offer } from '../../career/types';
import { maxRangeYd, type Hash } from '../../kick/physics';
import { PointBar, TrustMeter } from './GameDay';
import { earnMult } from '../../career/business';
import { Next, Stat, kick, type Overlay } from './shared';
import { RaceLine } from './Schedule';
import { BackupCard } from './BackupCard';

export function Home({ c, setC, setOverlay, goSkills }: { c: Career; setC: (c: Career) => void; setOverlay: (o: Overlay) => void; goSkills: () => void }) {
  const s = c.season;
  return (
    <div className="home-grid">
      {!c.welcomed && c.history.length === 0 && c.stage === 'hs' && <Welcome onDone={() => setC({ ...c, welcomed: true })} />}
      <BackupCard c={c} />
      <InjuryCard c={c} setC={setC} />
      <section className="card next">
        <NextUp c={c} setC={setC} setOverlay={setOverlay} goSkills={goSkills} />
      </section>
      <HeirCard c={c} setC={setC} />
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
        <label className="toggle">
          <input id="bigonly" type="checkbox" checked={!!c.settings.bigOnly} onChange={() => setC(toggleBigOnly(c))} /> Big kicks only: sim routine field goals under {CONFIG.career.sim.bigOnly.minDistance} yards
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

export function Welcome({ onDone }: { onDone: () => void }) {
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
export function Chasing({ c }: { c: Career }) {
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

export function NextUp({ c, setC, setOverlay, goSkills }: { c: Career; setC: (c: Career) => void; setOverlay: (o: Overlay) => void; goSkills: () => void }) {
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
        <AwardBadges honors={l.honors} title={/Champion/.test(l.postseason) ? `${c.team?.name ?? ''} · ${l.postseason}` : null} />
        <button className="primary" onClick={() => done(afterReview(c))}>
          On to the offseason
        </button>
      </Next>
    );
  }

  if (p?.kind === 'offseason') {
    if (contestOpen(c)) {
      const rival = contestRival(c);
      const theirs = contestRivalResults(c, rival);
      return (
        <Next eyebrow="Pro Bowl week" title="Kicking contest" body={`You made the team, so you're in the contest: ${contestKicks().join(', ')} yards against ${rival.name} (rated ${rival.overall}). Every make scores its distance. Most yards wins.`}>
          <button className="ghost" onClick={() => done({ ...c, contestYear: c.year })}>
            Skip it
          </button>
          <button
            className="primary"
            onClick={() =>
              setOverlay({
                kind: 'series',
                title: 'Pro Bowl contest',
                intro: `Six kicks, no wind. Every make scores its distance, so the long ones are worth the most.`,
                kicks: contestKicks().map((d, i) => ({ setup: kick(c, d, (['M', 'L', 'R', 'M', 'M', 'M'] as Hash[])[i]) })),
                rival: { name: rival.name, results: theirs },
                verdict: (m) => `${yards(m)} yards to ${yards(theirs)}. ${yards(m) >= yards(theirs) && yards(m) > 0 ? 'You win the contest.' : `${rival.name} wins it.`}`,
                done: (m) => done(resolveContest(c, m, theirs)),
              })
            }
          >
            Kick in the contest
          </button>
        </Next>
      );
    }
    if (springQuestion(c) || farewellOver(c)) return <Spring c={c} done={done} />;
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
        body={`${farewellLine(c)}${CONFIG.weather[g.weather].label}, ${g.tempF}° · wind ${g.windMph} mph. ${sitting(c) ? `You're resting. ${fillIn(c).name} kicks today.` : c.role === 'starter' ? 'You kick every field goal and extra point the coach sends you out for.' : `You're the backup behind ${c.rival?.name}. Win the job back if he slumps.`}`}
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

export function Offers({ title, offers, c, onPick, eyebrow, footer }: { title: string; offers: Offer[]; c: Career; onPick: (o: Offer) => void; eyebrow?: string; footer?: React.ReactNode }) {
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
