// Celebration pieces for the career screens: confetti, trophies, the championship takeover, and
// the record-book card. Sounds play once when each appears.

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import { voice } from '../audio/voice';

const reduced = () => document.documentElement.classList.contains('reduce-motion');

/** Falling confetti in the team's colours (nothing when motion is reduced). */
export function Confetti({ colors, count = 70 }: { colors: string[]; count?: number }) {
  if (reduced()) return null;
  const bits = Array.from({ length: count }, (_, i) => {
    const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
    return {
      left: `${r(1) * 100}%`,
      delay: `${r(2) * 2.2}s`,
      dur: `${2.6 + r(3) * 2.4}s`,
      color: colors[i % colors.length],
      size: 6 + r(4) * 8,
      drift: `${(r(5) - 0.5) * 160}px`,
      spin: `${(r(6) - 0.5) * 1440}deg`,
    };
  });
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <i
          key={i}
          style={{ left: b.left, animationDelay: b.delay, animationDuration: b.dur, background: b.color, width: b.size, height: b.size * 0.45, '--drift': b.drift, '--spin': b.spin } as CSSProperties}
        />
      ))}
    </div>
  );
}

/** A trophy drawn in code: a ball on a stand for high school, a crystal football for college, the Super Bowl trophy shape for the NFL. */
export function Trophy({ level, size = 160 }: { level: 'hs' | 'college' | 'nfl'; size?: number }) {
  const gold = 'url(#tg)';
  return (
    <svg className="trophy-art" width={size} height={size * 1.25} viewBox="0 0 160 200" aria-hidden="true">
      <defs>
        <linearGradient id="tg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff6c9" />
          <stop offset="0.45" stopColor="#f2c94c" />
          <stop offset="1" stopColor="#a8771c" />
        </linearGradient>
        <linearGradient id="ts" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#cfd8e6" />
          <stop offset="1" stopColor="#8796ad" />
        </linearGradient>
        <linearGradient id="tc" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e9f6ff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#7fb3d9" stopOpacity="0.8" />
        </linearGradient>
      </defs>
      {level === 'nfl' ? (
        <>
          <g transform="translate(80 52) rotate(-28)">
            <ellipse rx="30" ry="19" fill="url(#ts)" />
            <path d="M-16 0 H16" stroke="#8796ad" strokeWidth="2.5" />
            {[-9, -3, 3, 9].map((x) => (
              <path key={x} d={`M${x} -4 V4`} stroke="#8796ad" strokeWidth="2" />
            ))}
          </g>
          <path d="M66 70 Q80 66 94 70 L100 160 H60 Z" fill="url(#ts)" />
          <rect x="44" y="160" width="72" height="22" rx="3" fill="#1d2433" />
          <rect x="44" y="160" width="72" height="5" fill="url(#ts)" />
        </>
      ) : level === 'college' ? (
        <>
          <g transform="translate(80 70) rotate(-20)">
            <ellipse rx="42" ry="27" fill="url(#tc)" stroke="#e9f6ff" strokeWidth="1.5" />
            <path d="M-26 -8 L-6 -16 M10 14 L28 4" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="2" />
          </g>
          <path d="M70 98 H90 L96 156 H64 Z" fill={gold} />
          <rect x="40" y="156" width="80" height="26" rx="3" fill="#2b1d10" />
          <rect x="40" y="156" width="80" height="5" fill={gold} />
        </>
      ) : (
        <>
          <path d="M42 34 H118 V60 Q118 104 80 112 Q42 104 42 60 Z" fill={gold} />
          <path d="M42 44 Q18 44 22 66 Q26 84 46 86" fill="none" stroke={gold} strokeWidth="8" />
          <path d="M118 44 Q142 44 138 66 Q134 84 114 86" fill="none" stroke={gold} strokeWidth="8" />
          <path d="M72 112 H88 L92 150 H68 Z" fill={gold} />
          <rect x="46" y="150" width="68" height="30" rx="3" fill="#2b1d10" />
          <rect x="46" y="150" width="68" height="5" fill={gold} />
          <g transform="translate(80 70) rotate(-25)">
            <ellipse rx="16" ry="10" fill="#8a4a24" />
            <path d="M-8 0 H8" stroke="#fff" strokeWidth="1.6" />
          </g>
        </>
      )}
    </svg>
  );
}

/** Play a sound (and say a line) once when this mounts. */
function useOnce(fn: () => void) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    fn();
  }, []);
}

/** The championship takeover: trophy, confetti, brass and the crowd. */
export function TitleCelebration({
  level,
  title,
  team,
  line,
  colors,
  onClose,
}: {
  level: 'hs' | 'college' | 'nfl';
  title: string;
  team: string;
  line: string;
  colors: string[];
  onClose: () => void;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  useOnce(() => {
    sound.fanfare('title');
    sound.roar(1.5);
    [1.2, 2.1, 3.0, 4.2].forEach((s) => window.setTimeout(() => sound.firework(), s * 1000));
    voice.say('Play-by-play', `${team}, ${title.toLowerCase()}!`);
    btn.current?.focus();
  });
  return (
    <div className="title-cele" role="dialog" aria-modal="true" aria-labelledby="title-cele-h">
      <Confetti colors={colors} count={110} />
      <div className="tc-rays" aria-hidden="true" />
      <div className="tc-body">
        <Trophy level={level} size={150} />
        <div className="tc-eyebrow">{team}</div>
        <h1 id="title-cele-h" className="tc-title">
          {title}
        </h1>
        <p className="tc-line">{line}</p>
        <button ref={btn} className="primary" onClick={onClose}>
          Celebrate later · see the game
        </button>
      </div>
    </div>
  );
}

/** The record book card on the postgame screen: one gold line per record or milestone. */
export function RecordBookCard({ items, heading = 'Record book' }: { items: { text: string; kind: 'record' | 'milestone' | 'clutch' | 'title' }[]; heading?: string }) {
  useOnce(() => {
    if (!items.length) return;
    sound.fanfare(items.some((i) => i.kind === 'record') ? 'record' : 'award');
    items.forEach((_, i) => window.setTimeout(() => sound.chime(i), 700 + i * 280));
  });
  if (!items.length) return null;
  return (
    <section className="card rb-card">
      <h2>
        <span>
          <span aria-hidden="true">★ </span>
          {heading}
        </span>
      </h2>
      <ul>
        {items.map((it, i) => (
          <li key={i} className={`rb-${it.kind}`} style={{ animationDelay: `${0.25 + i * 0.28}s` }}>
            <span className="rb-tag">{it.kind === 'record' ? 'Record' : it.kind === 'milestone' ? 'Milestone' : it.kind === 'title' ? 'Title' : 'Clutch'}</span>
            {it.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Award badges at the end of a season, with brass. */
export function AwardBadges({ honors, title, children }: { honors: string[]; title: string | null; children?: ReactNode }) {
  useOnce(() => {
    if (title || honors.length) sound.fanfare('award');
  });
  if (!honors.length && !title) return <>{children}</>;
  return (
    <div className="award-row">
      {title && (
        <div className="award award-title">
          <span className="award-icon" aria-hidden="true">
            🏆
          </span>
          {title}
        </div>
      )}
      {honors.map((h, i) => (
        <div key={h} className="award" style={{ animationDelay: `${0.2 + (i + (title ? 1 : 0)) * 0.22}s` }}>
          <span className="award-icon" aria-hidden="true">
            🏅
          </span>
          {h}
        </div>
      ))}
      {children}
    </div>
  );
}
