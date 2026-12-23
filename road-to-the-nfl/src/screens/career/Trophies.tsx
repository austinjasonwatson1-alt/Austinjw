// Trophy room: every title, award and record the career has won, the highlight reel and the timeline.
import { useState } from 'react';
import { reel } from '../../career/highlights';
import { KIND_LABEL, tidy } from '../../career/timeline';
import type { Career, Highlight, TimelineEvent } from '../../career/types';
import { Trophy } from '../../ui/Celebrate';
import { STAGE_LABEL } from './shared';
import { classYear, isHallOfFamer, jerseyHonors } from '../../career/ceremony';
import { Bust, JerseyBanner } from './Ceremony';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const titleLevel = (t: string): 'hs' | 'college' | 'nfl' => (/Super Bowl/.test(t) ? 'nfl' : /National/.test(t) ? 'college' : 'hs');

/** Titles on the shelf, oldest first: "2026 State Champion" → year, title, team. */
export function shelf(c: Career) {
  return c.titles.map((t) => {
    const m = /^(\d{4}) (.+)$/.exec(t);
    const year = m ? Number(m[1]) : c.year;
    const title = m ? m[2] : t;
    const line = [...c.history, ...(c.season ? [c.season] : [])].find((h) => h.year === year);
    return { year, title, team: line?.team ?? c.team?.name ?? '', level: titleLevel(title) };
  });
}

/** Honors counted across the career: "All-Pro" ×3, with the years. */
export function honorCounts(c: Career) {
  const lines = [...c.history, ...(c.inSeason && c.season ? [c.season] : [])];
  const map = new Map<string, number[]>();
  for (const h of lines) for (const hon of h.honors) map.set(hon, [...(map.get(hon) ?? []), h.year]);
  return [...map.entries()].map(([name, years]) => ({ name, years })).sort((a, b) => b.years.length - a.years.length);
}

/** Records set, one line per record (the latest mark wins). */
export function recordsSet(c: Career) {
  const map = new Map<string, { year: number; text: string }>();
  for (const r of c.recordsBroken ?? []) {
    const m = /^(\d{4}) (.+)$/.exec(r);
    if (!m) continue;
    const text = tidy(m[2]);
    const key = text.replace(/ \(.*$/, '').replace(/,.*$/, '');
    map.set(key, { year: Number(m[1]), text });
  }
  return [...map.values()].sort((a, b) => b.year - a.year);
}

export function Trophies({ c, onWatch }: { c: Career; onWatch: (h: Highlight) => void }) {
  const titles = shelf(c);
  const honors = honorCounts(c);
  const records = recordsSet(c);
  const hl = reel(c);
  const jerseys = c.stage === 'retired' ? jerseyHonors(c) : [];
  const hof = isHallOfFamer(c.summary?.verdict);
  const lines = [...c.history, ...(c.inSeason && c.season ? [c.season] : [])];
  const tot = { fgm: lines.reduce((a, h) => a + h.fgm, 0), fga: lines.reduce((a, h) => a + h.fga, 0), points: lines.reduce((a, h) => a + h.points, 0) };
  return (
    <div className="trophy-room">
      <section className="card tr-shelf-card">
        <h2>
          <span>Trophy case</span>
          <span className="val">
            {titles.length} title{titles.length === 1 ? '' : 's'} · {plural(honors.reduce((a, h) => a + h.years.length, 0), 'honor')} · {plural(records.length, 'record')}
          </span>
        </h2>
        <div className="tr-shelf">
          {hof && (
            <figure className="tr-trophy tr-bust">
              <Bust name={c.kicker.name} year={classYear(c)} size={84} />
              <figcaption>
                <b>Hall of Fame</b>
                <span>Class of {classYear(c)}</span>
              </figcaption>
            </figure>
          )}
          {titles.map((t, i) => (
            <figure key={i} className="tr-trophy">
              <Trophy level={t.level} size={84} />
              <figcaption>
                <b>{t.title}</b>
                <span>
                  {t.year} · {t.team}
                </span>
              </figcaption>
            </figure>
          ))}
          {titles.length === 0 && (
            <figure className="tr-trophy tr-empty">
              <div className="tr-ghost" aria-hidden="true" />
              <figcaption>
                <b>Room for a trophy</b>
                <span>Win a state title, a national title or a Super Bowl to fill the shelf.</span>
              </figcaption>
            </figure>
          )}
        </div>
        {jerseys.length > 0 && (
          <div className="tr-shelf tr-rafters">
            {jerseys.map((j) => (
              <JerseyBanner key={j.team} j={j} number={c.kicker.number} name={c.kicker.name} />
            ))}
          </div>
        )}
        {honors.length > 0 && (
          <div className="award-row tr-honors">
            {honors.map((h) => (
              <div key={h.name} className="award" title={h.years.join(', ')}>
                <span className="award-icon" aria-hidden="true">
                  🏅
                </span>
                {h.name}
                {h.years.length > 1 && <span className="tr-x">×{h.years.length}</span>}
              </div>
            ))}
          </div>
        )}
        <p className="note tr-totals">
          Career: {tot.fgm}/{tot.fga} field goals · long {c.longest || '—'} · {tot.points} points
        </p>
      </section>

      <div className="post-grid">
        <section className="card">
          <h2>
            <span>Highlight reel</span>
            <span className="val">{hl.length}</span>
          </h2>
          {hl.length === 0 ? (
            <p className="note">Your biggest kicks land here to watch again: game-winners, records, title-game makes and anything from 50 yards out.</p>
          ) : (
            <ul className="hl-list">
              {hl.map((h) => (
                <li key={h.id} className="hl-item">
                  <div className="hl-main">
                    <div className="hl-title">
                      {h.title} <span className="hl-year">{h.year}</span>
                    </div>
                    <div className="hl-ctx">{h.context}</div>
                    {h.tags.length > 0 && (
                      <div className="hl-tags">
                        {h.tags.map((t) => (
                          <span key={t} className={`hl-tag ${t === 'Record' ? 'hl-rec' : t === 'Game-winner' ? 'hl-gw' : t === 'Title game' ? 'hl-ttl' : ''}`}>
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <button className="primary small" onClick={() => onWatch(h)} aria-label={`Watch ${h.title}, ${h.context}`}>
                    ▶ Watch
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2>
            <span>Records set</span>
            <span className="val">{records.length}</span>
          </h2>
          {records.length === 0 ? (
            <p className="note">Pass a mark in any record book (school, program, conference, college football, NFL) and it is written here.</p>
          ) : (
            <ul className="tr-records">
              {records.map((r, i) => (
                <li key={i}>
                  <span className="rb-tag">{r.year}</span>
                  {r.text}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <Timeline c={c} />
    </div>
  );
}

const FILTERS: { k: string; l: string; kinds: TimelineEvent['kind'][] | null }[] = [
  { k: 'all', l: 'Everything', kinds: null },
  { k: 'big', l: 'Big moments', kinds: ['title', 'record', 'clutch', 'firstFg', 'draft'] },
  { k: 'moves', l: 'Teams and jobs', kinds: ['start', 'move', 'debut', 'draft', 'contract', 'cut', 'retire'] },
];

export function Timeline({ c }: { c: Career }) {
  const [f, setF] = useState('all');
  const kinds = FILTERS.find((x) => x.k === f)!.kinds;
  const events = (c.timeline ?? []).filter((e) => !kinds || kinds.includes(e.kind));
  // Group by year, newest first.
  const years = [...new Set(events.map((e) => e.year))].sort((a, b) => b - a);
  return (
    <section className="card tl-card">
      <h2>
        <span>Career timeline</span>
      </h2>
      <div className="seg tl-filter" role="group" aria-label="Show">
        {FILTERS.map((x) => (
          <button key={x.k} className={f === x.k ? 'on' : ''} aria-pressed={f === x.k} onClick={() => setF(x.k)}>
            {x.l}
          </button>
        ))}
      </div>
      {events.length === 0 ? (
        <p className="note">Nothing here yet. Play a season and the moments that matter show up here.</p>
      ) : (
        <ol className="timeline">
          {years.map((y) => {
            const ev = events.filter((e) => e.year === y);
            return (
              <li key={y} className="tl-year">
                <div className="tl-y">
                  {y}
                  <span>
                    {STAGE_LABEL[ev[0].stage]} · age {ev[0].age}
                  </span>
                </div>
                <ul>
                  {[...ev].reverse().map((e, i) => (
                    <li key={i} className={`tl-ev tl-${e.kind}`}>
                      <span className="tl-kind">{KIND_LABEL[e.kind]}</span>
                      {e.text}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
