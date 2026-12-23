// Career League tab: kicker leaderboards, award races, draft board.
import { useState } from 'react';
import { awardRaces, awardScore, draftBoard, pct as lgPct, points as lgPoints, type LeagueKicker } from '../../career/league';
import { type Career } from '../../career/types';

export const ORD = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

export function LeagueView({ c }: { c: Career }) {
  const lg = c.league;
  const [sort, setSort] = useState<'score' | 'pct' | 'made' | 'long' | 'pts'>('score');
  const [mine, setMine] = useState(false);
  if (!lg) return <p className="note">No league table right now. It starts with your next season.</p>;
  const me = lg.kickers.find((k) => k.me);
  const races = awardRaces(c);
  const key = (k: LeagueKicker) => (sort === 'score' ? awardScore(k, lg.level) : sort === 'pct' ? (k.fga >= 3 ? lgPct(k) : -1) : sort === 'made' ? k.fgm : sort === 'long' ? k.long : lgPoints(k));
  const rows = (mine && me ? lg.kickers.filter((k) => k.conf === me.conf) : lg.kickers).slice().sort((a, b) => key(b) - key(a));
  const board = draftBoard(c);
  const myBoard = board.findIndex((b) => b.k.me) + 1;
  return (
    <div className="league">
      {races.length > 0 && (
        <>
          <h2>Award races</h2>
          <div className="races">
            {races.map((r) => {
              const inSpot = r.award === 'Second-team All-Pro' ? r.rank === 2 : r.rank > 0 && r.rank <= r.spots;
              return (
                <div key={r.award} className={`race-card ${inSpot ? 'in' : ''}`}>
                  <div className="race-award">{r.award}</div>
                  <div className="race-rank">{r.rank ? ORD(r.rank) : '-'}</div>
                  <div className="note">
                    {r.award === 'Second-team All-Pro' ? 'Goes to the runner-up' : `Top ${r.spots} in ${r.pool}`} · {inSpot ? "you're in right now" : 'you need to climb'}
                  </div>
                  <ol className="race-leaders">
                    {r.leaders.map((k) => (
                      <li key={k.id} className={k.me ? 'me' : ''}>
                        {k.name} <span>{k.short} · {k.fgm}/{k.fga}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </div>
          <p className="note">Voters weigh makes and accuracy, with a little credit for a long one. Only regular-season kicks count.</p>
        </>
      )}
      <h2>{lg.title}</h2>
      <div className="lg-controls">
        <div className="seg">
          {(
            [
              ['score', 'Award race'],
              ['pct', 'FG%'],
              ['made', 'Made'],
              ['long', 'Long'],
              ['pts', 'Points'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={sort === k ? 'on' : ''} aria-pressed={sort === k} onClick={() => setSort(k)}>
              {l}
            </button>
          ))}
        </div>
        {lg.level !== 'hs' && me && (
          <label className="toggle">
            <input id="lgmine" type="checkbox" checked={mine} onChange={() => setMine(!mine)} /> Only the {me.conf}
          </label>
        )}
      </div>
      <div className="table-wrap" tabIndex={0} role="group" aria-label="Table, scrolls sideways">
        <table className="tbl standings">
          <thead>
            <tr>
              <th>#</th>
              <th>Kicker</th>
              <th>Team</th>
              <th>OVR</th>
              <th>FG</th>
              <th>%</th>
              <th>Long</th>
              <th>XP</th>
              <th>Pts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((k, i) => (
              <tr key={k.id} className={k.me ? 'me' : ''}>
                <td>{i + 1}</td>
                <td>
                  {k.name}
                  {k.rival && <span className="chip tiny">Rival</span>}
                </td>
                <td>
                  <i className="dot" style={{ background: k.primary }} />
                  {k.short}
                </td>
                <td>{k.overall}</td>
                <td>
                  {k.fgm}/{k.fga}
                </td>
                <td>{k.fga ? Math.round(lgPct(k) * 100) : '-'}</td>
                <td>{k.long || '-'}</td>
                <td>
                  {k.xpm}/{k.xpa}
                </td>
                <td>{lgPoints(k)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {lg.level === 'college' && (
        <>
          <h2>Draft board · kickers</h2>
          <p className="note">
            Juniors and seniors only. Two or three kickers get drafted in a typical year.{' '}
            {myBoard ? `Scouts have you ${ORD(myBoard)} of ${board.length}.` : "You're not draft-eligible until your junior year."}
          </p>
          <ol className="board">
            {board.slice(0, 8).map((b) => (
              <li key={b.k.id} className={b.k.me ? 'me' : ''}>
                {b.k.name} <span>{b.k.short} · {b.k.year === 3 ? 'Jr' : 'Sr'} · OVR {b.k.overall} · {b.k.fgm}/{b.k.fga}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
