// Shared pieces of the career screens: tab and overlay types, small cards, practice-kick setups.
import { type Career, type Highlight } from '../../career/types';
import { type Hash, type KickSetup } from '../../kick/physics';
import { type SeriesKick } from './KickSeries';

export type Tab = 'home' | 'schedule' | 'league' | 'skills' | 'practice' | 'depth' | 'business' | 'stats' | 'trophies';
export type Overlay =
  | { kind: 'game' }
  | { kind: 'highlight'; h: Highlight }
  | { kind: 'series'; title: string; intro: string; kicks: SeriesKick[]; rival?: { name: string; results: boolean[] }; verdict?: (m: boolean[]) => string; done: (m: boolean[]) => void }
  | null;

export const STAGE_LABEL = { hs: 'High school', college: 'College', draft: 'The draft', nfl: 'NFL', retired: 'Retired' };

export function kick(c: Career, d: number, hash: Hash = 'M', windMph = 0, windToDeg = 0): KickSetup {
  return { level: c.level, distanceYd: d, hash, windMph, windToDeg, weather: 'clear' };
}

export function Stat({ k, v }: { k: string; v: string | number }) {
  return (
    <div className="stat">
      <div className="stat-v">{v}</div>
      <div className="stat-k">{k}</div>
    </div>
  );
}

export function Next({ eyebrow, title, body, children }: { eyebrow: string; title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="next-up">
      <div className="eyebrow">{eyebrow}</div>
      <h2 className="next-title">{title}</h2>
      {body && <p className="lede">{body}</p>}
      <div className="btn-row">{children}</div>
    </div>
  );
}
