// Late-career cards on the Home tab: the injury call, the kicker drafted to replace you, the
// spring decision and the farewell tour.
import { currentGame, retire } from '../../career/career';
import { CONFIG } from '../../config';
import { announceFarewell, breakFarewell, canAnnounceFarewell, chooseBond, comeBack, farewellOver, fillIn, heirReady, hurtHit, onFarewell, setPlay } from '../../career/late';
import { overall, skillCap } from '../../career/progression';
import type { Career } from '../../career/types';
import { maxRangeYd } from '../../kick/physics';
import { Next } from './shared';

export function InjuryCard({ c, setC }: { c: Career; setC: (c: Career) => void }) {
  const h = c.hurt;
  if (!h || !currentGame(c) || c.role !== 'starter') return null;
  const hit = hurtHit(c);
  const sub = fillIn(c);
  const lost = Math.round(maxRangeYd(c.skills) - maxRangeYd({ ...c.skills, power: Math.max(1, c.skills.power - hit.power) }));
  const games = (n: number) => `${n} game${n === 1 ? '' : 's'}`;
  if (h.out)
    return (
      <section className="card late-card hurt">
        <h2>Out: {h.what}</h2>
        <p className="note">
          The doctors shut you down for {games(Math.ceil(h.weeks / 2))}. {sub.name} (rated {sub.overall}) kicks until you're back.
        </p>
      </section>
    );
  return (
    <section className="card late-card hurt">
      <h2>Playing with {h.what}</h2>
      <p className="note">
        Kick through it and it costs you about {lost} yards of range and {hit.accuracy} accuracy, heals in {games(h.weeks)}, and could get worse. Rest and it heals in {games(Math.ceil(h.weeks / 2))}, but {sub.name} (rated {sub.overall}) gets your kicks.
      </p>
      <div className="seg" role="group" aria-label="This week">
        <button className={h.play ? 'on' : ''} aria-pressed={h.play} onClick={() => setC(setPlay(c, true))}>
          Kick through it
        </button>
        <button className={h.play ? '' : 'on'} aria-pressed={!h.play} onClick={() => setC(setPlay(c, false))}>
          Rest this week
        </button>
      </div>
    </section>
  );
}

export function HeirCard({ c, setC }: { c: Career; setC: (c: Career) => void }) {
  const h = c.heir;
  if (!h || c.pending?.kind === 'camp' || c.pending?.kind === 'retired') return null;
  if (h.bond)
    return (
      <section className="card late-card">
        <h2>The next kicker: {h.name}</h2>
        <p className="note">
          Rated {h.overall}, you're {overall(c.skills)}. {h.bond === 'mentor' ? "You're teaching the job." : "You two don't talk much."} {heirReady(c) ? 'Ready to challenge you: expect a camp battle.' : 'Getting better every year.'}
        </p>
      </section>
    );
  return (
    <section className="card late-card">
      <h2>They drafted your replacement</h2>
      <p className="note">
        {h.name}, rated {h.overall}. How do you handle it? Teach, and the coach trusts you more (+{CONFIG.career.late.heir.mentorTrust}) and keeps you as the backup if you lose the job, but {h.name.split(' ')[0]} improves faster. Compete, and progress is slower, but losing the job means you're cut.
      </p>
      <div className="btn-row">
        <button className="primary small" onClick={() => setC(chooseBond(c, 'mentor'))}>
          Teach the rookie
        </button>
        <button className="ghost small" onClick={() => setC(chooseBond(c, 'compete'))}>
          Compete
        </button>
      </div>
    </section>
  );
}

/** Each spring from 35 on: are you coming back? */
export function Spring({ c, done }: { c: Career; done: (c: Career) => void }) {
  if (farewellOver(c)) {
    return (
      <Next eyebrow="The farewell tour is over" title="That was the last one" body="You said this was it, and they gave you a proper goodbye. Hang them up, or go back on your word: the coach would take you, but with less trust.">
        <button className="ghost" onClick={() => done(breakFarewell(c))}>
          I'm not done
        </button>
        <button className="primary" onClick={() => done(retire(c, 'The farewell tour is over.'))}>
          Retire
        </button>
      </Next>
    );
  }
  const last = c.history[c.history.length - 1];
  const now = maxRangeYd(c.skills);
  const next = maxRangeYd({ ...c.skills, power: Math.min(c.skills.power, skillCap('power', c.age + 1)) });
  const facts = [
    last?.fga ? `You went ${last.fgm} for ${last.fga} last season.` : 'You barely kicked last season.',
    `Your leg is good from ${Math.floor(now)} today${next < now - 0.5 ? `, and about ${Math.floor(next)} a year from now` : ''}.`,
    c.heir ? (heirReady(c) ? `${c.heir.name} is ready for your job.` : `${c.heir.name} is a year or more away.`) : '',
    canAnnounceFarewell(c) ? `Announce a farewell season and the job is yours all year, with steadier nerves (+${CONFIG.career.late.farewell.composure} composure). Then you retire.` : '',
  ];
  return (
    <Next eyebrow={`Spring · age ${c.age}`} title="Are you coming back?" body={facts.filter(Boolean).join(' ')}>
      <button className="ghost danger" onClick={() => done(retire(c))}>
        Retire now
      </button>
      {canAnnounceFarewell(c) && (
        <button className="ghost" onClick={() => done(announceFarewell(c))}>
          One farewell season
        </button>
      )}
      <button className="primary" onClick={() => done(comeBack(c))}>
        I'm coming back
      </button>
    </Next>
  );
}

export const farewellLine = (c: Career) => (onFarewell(c) ? 'Farewell tour. ' : '');
