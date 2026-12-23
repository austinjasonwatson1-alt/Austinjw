// Career stats tab, the end-of-career summary and the copyable career report.
import { useEffect, useState, type CSSProperties } from 'react';
import { careerTotals } from '../../career/career';
import { accentFor } from '../../career/look';
import { addLegacy, readSettings } from '../../career/story';
import { careerReport } from '../../career/report';
import { type Career, type Highlight } from '../../career/types';
import { Trophies } from './Trophies';
import { BackupCard } from './BackupCard';
import { HighlightPlayer } from './HighlightPlayer';
import { Stat } from './shared';
import { RecordBookView } from './Schedule';

export function Stats({ c, hideTotals = false }: { c: Career; hideTotals?: boolean }) {
  const lines = [...c.history, ...(c.inSeason && c.season ? [{ ...c.season, label: `${c.season.label} (now)` }] : [])];
  const fgs = c.log.filter((k) => !k.xp);
  const buckets = [
    [0, 29, 'Under 30'],
    [30, 39, '30-39'],
    [40, 49, '40-49'],
    [50, 99, '50+'],
  ] as const;
  const t = careerTotals({ ...c, history: lines });
  return (
    <div className="stats">
      {!hideTotals && <ReportButton c={c} />}
      <div className="line-grid wide" hidden={hideTotals}>
        <Stat k="Field goals" v={`${t.fgm}/${t.fga}`} />
        <Stat k="FG%" v={t.fga ? Math.round((t.fgm / t.fga) * 100) : '—'} />
        <Stat k="Extra points" v={`${t.xpm}/${t.xpa}`} />
        <Stat k="Points" v={t.points} />
        <Stat k="Longest" v={c.longest || '—'} />
      </div>
      <h2>Accuracy by distance</h2>
      <div className="buckets">
        {buckets.map(([lo, hi, l]) => {
          const b = fgs.filter((k) => k.d >= lo && k.d <= hi);
          const m = b.filter((k) => k.made).length;
          return (
            <div key={l} className="bucket">
              <div className="bucket-l">{l}</div>
              <div className="bucket-v">{b.length ? `${m}/${b.length}` : '—'}</div>
              {b.length > 0 && <div className="bucket-pct">{Math.round((m / b.length) * 100)}%</div>}
            </div>
          );
        })}
      </div>
      <h2>Season by season</h2>
      <div className="table-wrap" tabIndex={0} role="group" aria-label="Table, scrolls sideways">
        <table className="tbl">
          <thead>
            <tr>
              <th>Year</th>
              <th>Team</th>
              <th>Season</th>
              <th>Role</th>
              <th>W-L</th>
              <th>FG</th>
              <th>%</th>
              <th>Long</th>
              <th>XP</th>
              <th>Pts</th>
              <th>Honors</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td>{l.year}</td>
                <td>{l.teamShort}</td>
                <td>{l.label}</td>
                <td>{l.role === 'starter' ? 'K1' : l.role === 'backup' ? 'K2' : '—'}</td>
                <td>
                  {l.w}-{l.l}
                </td>
                <td>
                  {l.fgm}/{l.fga}
                </td>
                <td>{l.fga ? Math.round((l.fgm / l.fga) * 100) : '—'}</td>
                <td>{l.long || '—'}</td>
                <td>
                  {l.xpm}/{l.xpa}
                </td>
                <td>{l.points}</td>
                <td>{[...l.honors, l.postseason && /Champion/.test(l.postseason) ? l.postseason : ''].filter(Boolean).join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <RecordBookView c={c} />
      <h2>Trophy case</h2>
      {c.titles.length + c.honors.length + (c.recordsBroken?.length ?? 0) === 0 ? (
        <p className="note">Empty for now. All-state, All-American, Pro Bowls and titles land here.</p>
      ) : (
        <div className="trophies">
          {c.titles.map((h) => (
            <div key={h} className="trophy title">
              🏆 {h}
            </div>
          ))}
          {c.honors.map((h, i) => (
            <div key={h + i} className="trophy">
              {h}
            </div>
          ))}
          {(c.recordsBroken ?? []).map((h, i) => (
            <div key={h + i} className="trophy record">
              ★ {h}
            </div>
          ))}
        </div>
      )}
      <p className="note">Records to chase: the NFL's longest field goal (66 yards) and its career scoring record (2,673 points).</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Retirement

export function Summary({ c, onMenu, onCeremony }: { c: Career; onMenu: () => void; onCeremony: () => void }) {
  const s = c.summary!;
  const [watch, setWatch] = useState<Highlight | null>(null);
  useEffect(() => {
    const first = c.history[0]?.year ?? c.year;
    addLegacy({ name: c.kicker.name, years: `${first}-${c.year}`, verdict: s.verdict, points: s.points, nflPoints: s.nflPoints, longest: s.longest, titles: s.titles.length, honors: s.honors.length });
  }, []);
  if (watch) return <HighlightPlayer c={c} h={watch} onBack={() => setWatch(null)} />;
  return (
    <div className="screen panel-screen" style={{ '--accent': accentFor(c.team) } as CSSProperties}>
      <div className="panel-wrap">
        <div className="eyebrow">Career summary · Retired at {c.age}</div>
        <h1 className="panel-title">{c.kicker.name}</h1>
        <div className="verdict">
          <div className="verdict-big">{s.verdict}</div>
          <p className="lede">{s.verdictNote}</p>
          {c.ceremony?.farewell && <p className="tr-farewell">"{c.ceremony.farewell}"</p>}
        </div>
        <BackupCard c={c} />
        <div className="line-grid wide">
          <Stat k="Career points" v={s.points} />
          <Stat k="NFL points" v={s.nflPoints} />
          <Stat k="Field goals" v={`${s.fgm}/${s.fga}`} />
          <Stat k="Extra points" v={`${s.xpm}/${s.xpa}`} />
          <Stat k="Longest" v={s.longest} />
          <Stat k="NFL seasons" v={s.nflSeasons} />
        </div>
        <Trophies c={c} onWatch={setWatch} />
        <Stats c={c} hideTotals />
        <div className="btn-row">
          <button className="ghost" onClick={onCeremony}>
            Watch the ceremony again
          </button>
          <button className="primary" onClick={onMenu}>
            Back to menu
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Schedule, standings, playoff race

export function ReportButton({ c }: { c: Career }) {
  const [state, setState] = useState<'idle' | 'copied' | 'show'>('idle');
  const text = state === 'idle' ? '' : careerReport(c, readSettings().difficulty);
  return (
    <div className="report">
      <button
        className="ghost small"
        onClick={() => {
          const t = careerReport(c, readSettings().difficulty);
          navigator.clipboard
            .writeText(t)
            .then(() => setState('copied'))
            .catch(() => setState('show'));
        }}
      >
        {state === 'copied' ? 'Report copied' : 'Copy career report'}
      </button>
      <span className="note"> Your real numbers in plain text. Paste it to Claude to tune the game to how you play.</span>
      {state !== 'idle' && <textarea className="code-box" readOnly value={text} aria-label="Career report" onFocus={(e) => e.currentTarget.select()} />}
    </div>
  );
}
