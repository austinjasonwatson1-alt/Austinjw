// Free run: one carry after another, at any level, nothing on the line.
import { useMemo, useState } from 'react';
import { readSettings } from '../career/story';
import type { LevelKey } from '../config';
import { RunScene } from './RunScene';
import { readRb } from './store';
import { PLAYS, type PlayId } from './run';
import { RB } from './tune';

const RATING: Record<LevelKey, number> = { hs: 55, college: 72, nfl: 86 };
const KIT = { jersey: '#7a1f2b', trim: '#f2c14e', pants: '#d8d2c2', socks: '#7a1f2b', helmet: '#7a1f2b' };
const OPP = { jersey: '#ececf0', trim: '#14305c', pants: '#d8d8d8', socks: '#14305c', helmet: '#14305c' };

export function FreeRun({ onExit, name = 'Austin Watson', number = '22' }: { onExit: () => void; name?: string; number?: string }) {
  const [level, setLevel] = useState<LevelKey>('hs');
  const [n, setN] = useState(0);
  const [tally, setTally] = useState({ car: 0, yds: 0, long: 0, td: 0 });
  const [base] = useState(() => Math.floor(Math.random() * 1e9));
  const seed = base + n * 7919;
  const look = useMemo(readRb, []);
  const plays = useMemo<PlayId[]>(() => PLAYS.map((p) => p.id), []);
  const r = RATING[level];
  const L = RB.level[level];
  const spot = useMemo(
    () => ({ level, yardsToGoal: 65, toGo: 10, down: 1, startX: 0, skills: { speed: r, agility: r, power: r, vision: r, security: r }, line: L.line, def: L.def, seed, ...(import.meta.env.DEV ? (window as unknown as { __rbSpot?: object }).__rbSpot : {}) }),
    [level, seed],
  );
  return (
    <div className="screen rb-free">
      <div className="rb-freebar">
        <button className="link" onClick={onExit}>
          ← Menu
        </button>
        <div className="seg" role="group" aria-label="Level">
          {(['hs', 'college', 'nfl'] as const).map((l) => (
            <button key={l} className={level === l ? 'on' : ''} aria-pressed={level === l} onClick={() => { setLevel(l); setN(n + 1); }}>
              {l === 'hs' ? 'High school' : l === 'college' ? 'College' : 'NFL'}
            </button>
          ))}
        </div>
        <span className="rb-tally">
          {tally.car ? `${tally.car} ${tally.car === 1 ? 'carry' : 'carries'} · ${tally.yds} yards · ${(tally.yds / tally.car).toFixed(1)} avg · long ${tally.long}${tally.td ? ` · ${tally.td} TD` : ''}` : 'Free run'}
        </span>
      </div>
      <div className="rb-stage">
        <RunScene
          key={seed + level}
          spot={spot}
          plays={plays}
          difficulty={readSettings().difficulty}
          accent="#f5b82e"
          name={name}
          number={number}
          teamKit={KIT}
          oppKit={OPP}
          look={{ cleats: look.cleats, celebration: look.celebration }}
          tutorial={n === 0}
          continueLabel="Run it again"
          onResult={(res) => setTally((t) => ({ car: t.car + 1, yds: t.yds + res.yards, long: Math.max(t.long, res.yards), td: t.td + (res.end === 'td' ? 1 : 0) }))}
          onNext={() => setN((k) => k + 1)}
        />
      </div>
    </div>
  );
}
