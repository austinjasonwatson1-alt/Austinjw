// New badges, wherever they are earned: a small card in the corner that leaves on its own.
import { useEffect, useState } from 'react';
import { sound } from '../audio/sound';
import type { BadgeDef } from '../career/badges';

type Listener = (b: BadgeDef[]) => void;
const listeners = new Set<Listener>();

/** Show a toast for these badges (does nothing for an empty list). */
export function announce(b: BadgeDef[]) {
  if (b.length) listeners.forEach((l) => l(b));
}

export function BadgeToasts() {
  const [list, setList] = useState<BadgeDef[]>([]);
  useEffect(() => {
    const l: Listener = (b) => {
      setList(b);
      sound.chime(2);
    };
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  useEffect(() => {
    if (!list.length) return;
    const id = window.setTimeout(() => setList([]), 6500);
    return () => window.clearTimeout(id);
  }, [list]);
  return (
    <div className="badge-toasts" role="status">
      {list.length > 0 && (
        <div className="badge-toast">
          <BadgeIcon id={list[0].id} group={list[0].group} on size={44} />
          <div>
            <b>{list.length === 1 ? `Badge: ${list[0].name}` : `${list.length} badges earned`}</b>
            <span>{list.length === 1 ? list[0].goal : list.map((b) => b.name).slice(0, 4).join(', ') + (list.length > 4 ? '…' : '')}</span>
          </div>
          <button className="link" onClick={() => setList([])} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

const SYMBOL: Record<BadgeDef['group'], string> = {
  'High school': 'M20 11 L31 16 L20 21 L9 16 Z M13 19 V25 Q20 30 27 25 V19',
  College: 'M10 12 H30 L27 27 L20 31 L13 27 Z',
  NFL: 'M20 9 L31 13 V21 Q31 28 20 32 Q9 28 9 21 V13 Z',
  Range: 'M12 10 V22 H28 V10 M20 22 V32',
  Weather: 'M20 9 V31 M10 14.5 L30 25.5 M30 14.5 L10 25.5',
  Clutch: 'M20 11 A10 10 0 1 0 20.1 11 M20 15 V21 L25 24',
  Accuracy: 'M20 10 A10 10 0 1 0 20.1 10 M20 16 A4 4 0 1 0 20.1 16',
  Legacy: 'M20 9 L23.2 16.4 L31 17 L25 22.2 L27 30 L20 25.8 L13 30 L15 22.2 L9 17 L16.8 16.4 Z',
  Challenges: 'M13 31 V10 M13 11 H29 L25 16 L29 21 H13',
};

/** A medal with a line symbol for its group. */
export function BadgeIcon({ group, on, size = 40 }: { id?: string; group: BadgeDef['group']; on: boolean; size?: number }) {
  return (
    <svg className={`badge-icon ${on ? 'on' : ''}`} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18.5" />
      <path d={SYMBOL[group]} />
    </svg>
  );
}
