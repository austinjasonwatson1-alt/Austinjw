// The retirement ceremony: last press conference, career film, jersey retirements and, for the best,
// induction night in Canton. Shown once when a career ends; replayable from the summary.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { sound } from '../../audio/sound';
import { voice } from '../../audio/voice';
import { careerFilm, classYear, farewell, isHallOfFamer, jerseyHonors, PRESENTERS, speech, type JerseyHonor, type PresenterId } from '../../career/ceremony';
import { accentFor, inkOn } from '../../career/look';
import type { Career } from '../../career/types';
import { Confetti } from '../../ui/Celebrate';
import { HighlightPlayer } from './HighlightPlayer';

type Step = 'press' | 'film' | 'jerseys' | 'presenter' | 'jacket' | 'speech' | 'bust';

export function Ceremony({ c, onDone }: { c: Career; onDone: (c: Career) => void }) {
  const film = useRef(careerFilm(c)).current;
  const jerseys = useRef(jerseyHonors(c)).current;
  const hof = isHallOfFamer(c.summary?.verdict);
  const steps: Step[] = ['press', ...(film.length ? ['film' as const] : []), ...(jerseys.length ? ['jerseys' as const] : []), ...(hof ? (['presenter', 'jacket', 'speech', 'bust'] as const) : [])];
  const [i, setI] = useState(0);
  const [clip, setClip] = useState(-1); // -1 = the film's title card
  const [hung, setHung] = useState(0);
  const [quote, setQuote] = useState<string | null>(null);
  const [presenter, setPresenter] = useState<PresenterId | null>(null);
  const [line, setLine] = useState(0);
  const step = steps[i];
  const who = presenter ?? (c.ceremony?.presenter as PresenterId | undefined) ?? 'coach';
  const lines = speech(c, who);
  const finish = () => {
    voice.stop();
    onDone({ ...c, ceremony: { farewell: quote ?? c.ceremony?.farewell ?? null, presenter: presenter ?? c.ceremony?.presenter ?? null } });
  };
  const next = () => (i < steps.length - 1 ? setI(i + 1) : finish());
  const skip = (
    <button className="link cer-skip" onClick={finish}>
      Skip to the summary
    </button>
  );
  const last = i === steps.length - 1;

  if (step === 'film' && clip >= 0) {
    const h = film[clip];
    return (
      <HighlightPlayer
        key={h.id + clip}
        c={c}
        h={h}
        film={`Career film · ${clip + 1} of ${film.length}`}
        continueLabel={clip < film.length - 1 ? 'Next kick' : 'End of the film'}
        onBack={() => (clip < film.length - 1 ? setClip(clip + 1) : next())}
        onSkip={next}
      />
    );
  }

  const years = `${c.history[0]?.year ?? c.year}–${c.year}`;
  return (
    <div className={`screen panel-screen ceremony at-${step}`} style={{ '--accent': step === 'press' || step === 'film' || step === 'jerseys' ? accentFor(c.team) : '#f2c94c' } as CSSProperties}>
      {step === 'press' && (
        <Stage key="press" eyebrow={`Last press conference · ${c.year}`} title={`${c.kicker.name} retires`} skip={skip} onEnter={() => sound.crowd(0.15, 1)}>
          <p className="press-q">"{farewell(c).question}"</p>
          {quote === null ? (
            <div className="press-choices">
              {farewell(c).choices.map((ch) => (
                <button key={ch.label} className="ghost" onClick={() => setQuote(ch.quote)}>
                  <b>{ch.label}</b>
                  <span>"{ch.quote}"</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <blockquote className="cer-quote">"{quote}"</blockquote>
              <div className="btn-row">
                <button className="primary" autoFocus onClick={next}>
                  {last ? 'See the career summary' : 'Leave the podium'}
                </button>
              </div>
            </>
          )}
        </Stage>
      )}

      {step === 'film' && (
        <Stage key="film" eyebrow={years} title="The career film" skip={skip} onEnter={() => sound.fanfare('award')}>
          <p className="lede">
            {film.length === 1 ? 'The kick' : `The ${film.length} kicks`} people will be talking about, just as {film.length === 1 ? 'it' : 'they'} happened.
          </p>
          <ol className="cer-reel">
            {film.map((h) => (
              <li key={h.id}>
                <b>{h.year}</b> {h.title} <span>{h.context.split(' · ')[0]}</span>
              </li>
            ))}
          </ol>
          <div className="btn-row">
            <button className="ghost" onClick={next}>
              Skip the film
            </button>
            <button className="primary" autoFocus onClick={() => setClip(0)}>
              ▶ Roll it
            </button>
          </div>
        </Stage>
      )}

      {step === 'jerseys' && (
        <Stage key={`j${hung}`} eyebrow={`${jerseys[hung].team} · Jersey retirement`} title={`Number ${c.kicker.number}, retired`} skip={skip} onEnter={() => { sound.fanfare('title'); sound.roar(1.2); }}>
          <Confetti colors={[jerseys[hung].primary, jerseys[hung].secondary, '#ffffff']} count={50} />
          <JerseyBanner j={jerseys[hung]} number={c.kicker.number} name={c.kicker.name} big />
          <p className="lede">
            {jerseys[hung].years}: {jerseys[hung].why}. Nobody here wears {c.kicker.number} again.
          </p>
          <div className="btn-row">
            <button className="primary" autoFocus onClick={() => (hung < jerseys.length - 1 ? setHung(hung + 1) : next())}>
              {hung < jerseys.length - 1 ? 'Next ceremony' : last ? 'See the career summary' : `${classYear(c) - c.year} years later…`}
            </button>
          </div>
        </Stage>
      )}

      {step === 'presenter' && (
        <Stage key="presenter" eyebrow={`Canton, Ohio · Class of ${classYear(c)}`} title="The phone rings. You're in." skip={skip} onEnter={() => sound.fanfare('record')}>
          <p className="lede">{c.summary!.verdict}. Who do you want to present you?</p>
          <div className="press-choices">
            {PRESENTERS.map((p) => (
              <button
                key={p.id}
                className="ghost"
                onClick={() => {
                  setPresenter(p.id);
                  next();
                }}
              >
                <b>{p.name}</b>
                <span>{p.note}</span>
              </button>
            ))}
          </div>
        </Stage>
      )}

      {step === 'jacket' && (
        <Stage key="jacket" eyebrow={`Presented by ${PRESENTERS.find((p) => p.id === who)!.name.replace('Your', 'your')}`} title="The gold jacket" skip={skip} onEnter={() => { sound.fanfare('title'); sound.roar(1.4); }}>
          <Jacket />
          <p className="lede">It fits. You walk out past every name you grew up watching.</p>
          <div className="btn-row">
            <button className="primary" autoFocus onClick={next}>
              Step up to the podium
            </button>
          </div>
        </Stage>
      )}

      {step === 'speech' && (
        <Stage key="speech" eyebrow="Induction speech" title={c.kicker.name} skip={skip} onEnter={() => sound.crowd(0.1, 1)}>
          <div className="cer-speech" aria-live="polite">
            {/* The last few lines only, so the button stays on a phone screen. */}
            {lines.map((l, n) =>
              n > line || n < line - 2 ? null : (
                <p key={n} className={n === line ? 'now' : ''}>
                  {l}
                </p>
              ),
            )}
          </div>
          <div className="btn-row">
            <button
              className="primary"
              autoFocus
              onClick={() => {
                if (line < lines.length - 1) {
                  setLine(line + 1);
                  if (line % 2 === 1) sound.roar(0.5);
                } else {
                  sound.roar(1.5);
                  next();
                }
              }}
            >
              {line < lines.length - 1 ? 'Go on' : 'Unveil the bust'}
            </button>
          </div>
        </Stage>
      )}

      {step === 'bust' && (
        <Stage key="bust" eyebrow="Pro Football Hall of Fame" title={c.kicker.name} skip={null} onEnter={() => sound.fanfare('record')}>
          <Confetti colors={['#f2c94c', '#ffffff', '#a8771c']} count={80} />
          <Bust name={c.kicker.name} year={classYear(c)} size={220} />
          <p className="lede">Kicker. {years}. The bust stays in Canton. A copy goes in your Trophy room.</p>
          <div className="btn-row">
            <button className="primary" autoFocus onClick={finish}>
              See the career summary
            </button>
          </div>
        </Stage>
      )}
    </div>
  );
}

function Stage({ eyebrow, title, children, skip, onEnter }: { eyebrow: string; title: string; children: ReactNode; skip: ReactNode; onEnter: () => void }) {
  const once = useRef(false);
  const top = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    sound.start();
    onEnter();
    // Screen readers start at the new scene's heading; the main button still takes focus where there is one.
    if (document.activeElement === document.body) top.current?.focus();
  }, []);
  return (
    <div className="panel-wrap cer-stage">
      <div className="eyebrow">{eyebrow}</div>
      <h1 className="panel-title" ref={top} tabIndex={-1}>
        {title}
      </h1>
      {children}
      {skip}
    </div>
  );
}

/** A retired number hanging from the rafters. */
export function JerseyBanner({ j, number, name, big = false }: { j: JerseyHonor; number: string; name: string; big?: boolean }) {
  const ink = inkOn(j.primary);
  const last = name.split(' ').slice(-1)[0].toUpperCase();
  return (
    <figure className={`jersey ${big ? 'big' : ''}`}>
      <svg viewBox="0 0 120 150" aria-hidden="true">
        <rect x="6" y="0" width="108" height="5" rx="2" fill="#8c95a8" />
        <path d="M12 5 H108 V126 L60 146 L12 126 Z" fill={j.primary} stroke={j.secondary} strokeWidth="4" />
        <text x="60" y="40" textAnchor="middle" fill={ink} fontSize={last.length > 9 ? 12 : 16} fontFamily="Oswald, Impact, sans-serif" letterSpacing="1.5">
          {last}
        </text>
        <text x="60" y="100" textAnchor="middle" fill={ink} fontSize="58" fontWeight="700" fontFamily="Oswald, Impact, sans-serif">
          {number}
        </text>
        <text x="60" y="121" textAnchor="middle" fill={ink} fontSize="11" fontFamily="Oswald, Impact, sans-serif">
          {j.years}
        </text>
      </svg>
      {!big && (
        <figcaption>
          <b>{j.team}</b>
          <span>
            Number {number} retired · {j.years}
          </span>
        </figcaption>
      )}
    </figure>
  );
}

function Jacket() {
  return (
    <svg className="cer-jacket" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id="jk" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="0.5" stopColor="#dda82e" />
          <stop offset="1" stopColor="#9a6c12" />
        </linearGradient>
      </defs>
      <path d="M72 22 L38 38 L18 122 L42 130 L50 92 V186 H150 V92 L158 130 L182 122 L162 38 L128 22 L100 60 Z" fill="url(#jk)" stroke="#6f4d0c" strokeWidth="2" strokeLinejoin="round" />
      <path d="M72 22 L100 60 L128 22 L118 18 H82 Z" fill="#f7f7f7" />
      <path d="M96 30 H104 L108 84 L100 96 L92 84 Z" fill="#14203f" />
      <path d="M72 22 L60 52 L74 58 L68 66 L100 112 L132 66 L126 58 L140 52 L128 22 L100 96 Z" fill="#c8931f" stroke="#6f4d0c" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M100 112 V186" stroke="#6f4d0c" strokeWidth="2" />
      <circle cx="107" cy="130" r="3" fill="#6f4d0c" />
      <circle cx="107" cy="152" r="3" fill="#6f4d0c" />
      <path d="M120 88 h18 v14 q-9 9 -18 0 Z" fill="#14203f" stroke="#fff" strokeWidth="1" />
    </svg>
  );
}

/** A bronze bust on a stone base with a name plate. */
export function Bust({ name, year, size = 120 }: { name: string; year: number; size?: number }) {
  return (
    <svg className="cer-bust" width={size} height={size * 1.25} viewBox="0 0 160 200" role="img" aria-label={`Hall of Fame bust of ${name}, class of ${year}`}>
      <defs>
        <linearGradient id="bz" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e7b27a" />
          <stop offset="0.45" stopColor="#a4683a" />
          <stop offset="1" stopColor="#4c2a14" />
        </linearGradient>
      </defs>
      {/* Shoulders and neck */}
      <path d="M26 152 Q28 124 58 116 L64 100 H96 L102 116 Q132 124 134 152 Z" fill="url(#bz)" />
      <path d="M58 116 Q80 136 102 116" fill="none" stroke="#3b200e" strokeOpacity="0.6" strokeWidth="2.5" />
      {/* Head, ears, hair */}
      <ellipse cx="50" cy="66" rx="6" ry="10" fill="#8a5530" />
      <ellipse cx="110" cy="66" rx="6" ry="10" fill="#6d4022" />
      <path d="M52 52 Q52 20 80 20 Q108 20 108 52 V72 Q106 96 90 106 Q80 111 70 106 Q54 96 52 72 Z" fill="url(#bz)" />
      <path d="M50 56 Q46 14 82 13 Q116 14 110 56 Q106 38 92 36 Q74 40 62 36 Q52 42 50 56 Z" fill="#6a3d1f" />
      <path d="M62 24 Q80 16 98 26 M58 31 Q78 22 102 33" fill="none" stroke="#c98d58" strokeOpacity="0.6" strokeWidth="1.6" />
      {/* Face */}
      <path d="M60 56 Q67 51 74 55 M86 55 Q93 51 100 56" fill="none" stroke="#3b200e" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="67.5" cy="62" rx="4.6" ry="2.6" fill="#3b200e" opacity="0.75" />
      <ellipse cx="92.5" cy="62" rx="4.6" ry="2.6" fill="#3b200e" opacity="0.75" />
      <path d="M80 60 L76 77 Q80 81 85 77" fill="none" stroke="#3b200e" strokeOpacity="0.8" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M69 88 Q80 94 91 88" fill="none" stroke="#3b200e" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M60 74 Q63 90 72 99" fill="none" stroke="#f3c996" strokeOpacity="0.35" strokeWidth="3" />
      {/* Base */}
      <rect x="34" y="152" width="92" height="40" rx="2" fill="#23262f" />
      <rect x="34" y="152" width="92" height="4" fill="#4a4f5e" />
      <rect x="40" y="162" width="80" height="24" fill="#c79a3a" />
      <text x="80" y="173" textAnchor="middle" fontSize={name.length > 16 ? 7.5 : 9.5} fontFamily="Oswald, Impact, sans-serif" fill="#1a1204">
        {name.toUpperCase()}
      </text>
      <text x="80" y="183" textAnchor="middle" fontSize="7.5" fontFamily="Oswald, Impact, sans-serif" fill="#1a1204">
        CLASS OF {year}
      </text>
    </svg>
  );
}
