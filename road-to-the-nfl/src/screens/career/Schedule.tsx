// Career Schedule tab: games, standings, playoff race and record books.
import { CONFIG } from '../../config';
import { playoffRace, sorted } from '../../career/standings';
import { bookName, type RecordBook } from '../../career/records';
import { type Career } from '../../career/types';

export function RaceLine({ c }: { c: Career }) {
  const r = playoffRace(c);
  if (!r) return null;
  return <div className={`race race-${r.state}`}>{r.text}</div>;
}

export function Schedule({ c }: { c: Career }) {
  const st = c.standings;
  const rows = st ? sorted(st) : [];
  const lvl = c.level;
  const S = CONFIG.career.seasons;
  const cutRank = lvl === 'nfl' ? S.nfl.playoffSeeds : null;
  const lineWins = lvl === 'hs' ? S.hs.playoffWins : lvl === 'college' ? S.college.playoffWins : null;
  const post = c.schedule.filter((g) => g.playoff);
  if (!c.inSeason && !c.season) return <p className="note">No season in progress.</p>;
  return (
    <div className="schedule">
      <RaceLine c={c} />
      <div className="sched-grid">
        <section>
          <h2>{c.season?.year ?? c.year} schedule</h2>
          <div className="sched-list">
            {c.schedule.map((g, i) => {
              const r = g.result;
              const next = i === c.week && c.inSeason;
              const res = r ? (r.us > r.them ? 'W' : r.us < r.them ? 'L' : 'T') : null;
              return (
                <div key={i} className={`sched-row ${next ? 'next' : ''} ${g.playoff ? 'post' : ''}`}>
                  <span className="sr-wk">{g.label ? g.label : `Wk ${g.week}`}</span>
                  <span className="sr-opp">
                    <i style={{ background: g.opp.primary }} />
                    {g.home ? 'vs' : 'at'} {g.opp.name}
                  </span>
                  {r && g.opp.short !== '—' ? (
                    <span className={`sr-res ${res === 'W' ? 'good' : res === 'L' ? 'miss' : ''}`}>
                      {res} {r.us}-{r.them}
                      {r.ot ? ' OT' : ''}
                    </span>
                  ) : (
                    <span className="sr-res dim">{next ? 'Next' : `${CONFIG.weather[g.weather].label}`}</span>
                  )}
                  {r && r.kicks.length > 0 && (
                    <span className="sr-kicks">
                      {r.kicks.filter((k) => !k.xp && k.made).length}/{r.kicks.filter((k) => !k.xp).length} FG
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {post.length > 0 && (
            <>
              <h2>Postseason</h2>
              <div className="bracket">
                {post.map((g, i) => {
                  const r = g.result;
                  return (
                    <div key={i} className={`br-round ${r ? (r.us > r.them ? 'won' : 'lost') : 'live'}`}>
                      <div className="br-label">{g.label}</div>
                      <div className="br-opp">vs {g.opp.name}</div>
                      <div className="br-res">{r ? `${r.us > r.them ? 'Won' : 'Lost'} ${r.us}-${r.them}` : 'Up next'}</div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
        <section>
          <h2>{st?.title ?? 'Standings'}</h2>
          {rows.length === 0 ? (
            <p className="note">No standings while unsigned.</p>
          ) : (
            <div className="table-wrap" tabIndex={0} role="group" aria-label="Table, scrolls sideways">
              <table className="tbl standings">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Team</th>
                    <th>W</th>
                    <th>L</th>
                    <th>Pct</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const showLine = (cutRank !== null && i === cutRank) || (lineWins !== null && i > 0 && rows[i - 1].w >= lineWins && r.w < lineWins);
                    return (
                      <tr key={r.name} className={`${r.me ? 'me' : ''} ${showLine ? 'cut' : ''}`}>
                        <td>{i + 1}</td>
                        <td>
                          <i className="dot" style={{ background: r.primary }} />
                          {r.name}
                        </td>
                        <td>{r.w}</td>
                        <td>{r.l}</td>
                        <td>{r.w + r.l ? (r.w / (r.w + r.l)).toFixed(3).replace(/^0/, '') : '.000'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="note">
            {lvl === 'nfl'
              ? `Top ${S.nfl.playoffSeeds} in the conference make the playoffs; the 1 seed gets a bye. The line marks the cut.`
              : lvl === 'hs'
                ? `${S.hs.playoffWins} wins makes the state playoffs (up to 4 rounds).`
                : `${S.college.playoffWins} wins makes the playoff; ${S.college.bowlWins} wins gets a bowl game.`}
          </p>
        </section>
      </div>
    </div>
  );
}

export function RecordBookView({ c }: { c: Career }) {
  // Current books first; college books stay on display after you leave for the NFL.
  const books: RecordBook[] = [...(c.records ? [c.records] : []), ...(c.collegeBooks ?? [])];
  if (!books.length) return null;
  return (
    <>
      {books.map((b) => (
        <BookView key={b.title} b={b} />
      ))}
    </>
  );
}

export function BookView({ b }: { b: RecordBook }) {
  const pro = b.scope === 'nfl' || b.scope === 'fbs';
  return (
    <>
      <h2>{b.title}</h2>
      <div className="records">
        {b.entries.map((e) => {
          const pct = Math.min(100, (e.mine / Math.max(1, e.value)) * 100);
          return (
            <div key={e.kind} className={`rec ${e.brokenYear ? 'broken' : ''}`}>
              <div className="rec-top">
                <span className="rec-label">{e.label}</span>
                <span className="rec-val">{e.brokenYear ? `${e.mine} · record since ${e.brokenYear}` : `${e.mine} / ${e.value}`}</span>
              </div>
              <div className="rec-bar" aria-hidden="true">
                <div style={{ width: `${pct}%` }} />
              </div>
              <div className="note rec-holder">
                {e.brokenYear
                  ? `You broke the ${bookName(b)} record of ${e.value}${pro ? '' : ` (${e.holder})`}.`
                  : `${pro ? `${b.scope === 'nfl' ? 'NFL' : 'FBS'} record` : `Held by ${e.holder}`}: ${e.value}`}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// The league: every other kicker, the award races and the draft board
