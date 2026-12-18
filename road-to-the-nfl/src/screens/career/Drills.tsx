// Career Practice tab: weekly drills.
import { CONFIG } from '../../config';
import { applyDrill } from '../../career/career';
import { SKILLS } from '../../career/progression';
import { type Career, type SkillKey } from '../../career/types';
import { maxRangeYd } from '../../kick/physics';
import { type SeriesKick } from './KickSeries';
import { kick, type Overlay } from './shared';

export function drillKicks(c: Career, key: SkillKey): { kicks: SeriesKick[]; intro: string } {
  const range = Math.floor(maxRangeYd(c.skills));
  switch (key) {
    case 'power':
      return { intro: 'Three kicks at the edge of your range.', kicks: [range - 6, range - 3, range - 1].map((d) => ({ setup: kick(c, d) })) };
    case 'accuracy':
      return { intro: 'Three kicks from the hashes. Hit the sweet spot.', kicks: [38, 42, 46].map((d, i) => ({ setup: kick(c, d, i % 2 ? 'R' : 'L') })) };
    case 'composure':
      return { intro: 'Three kicks with the pressure turned all the way up.', kicks: [36, 40, 44].map((d) => ({ setup: kick(c, d), pressure: 0.9, label: 'Pressure' })) };
    case 'windControl':
      return { intro: 'Three kicks in a stiff crosswind.', kicks: [35, 40, 44].map((d, i) => ({ setup: kick(c, d, 'M', 15 + i * 3, i % 2 ? 270 : 90) })) };
    case 'consistency':
      return { intro: 'The same 43-yarder, three times.', kicks: [43, 43, 43].map((d) => ({ setup: kick(c, d, 'L', 4, 135) })) };
  }
}

export function Practice({ c, setC, setOverlay }: { c: Career; setC: (c: Career) => void; setOverlay: (o: Overlay) => void }) {
  const can = c.inSeason && !c.drillDone && c.role !== 'unsigned' && !c.pending;
  return (
    <div className="practice">
      <div className="eyebrow">Weekly drill</div>
      <h2 className="next-title">{can ? 'Pick a skill to work on' : c.drillDone ? 'Drill done this week' : 'Drills run during the season'}</h2>
      <p className="lede">
        Three kicks. Each make adds {CONFIG.career.points.drillPerMake} toward the skill you pick, and progress carries over to the next drill.
        {c.drillBank ? ` Carried over: ${c.drillBank}.` : ''}
      </p>
      <div className="drill-grid">
        {SKILLS.map(({ key, label, blurb }) => {
          const d = drillKicks(c, key);
          return (
            <div key={key} className="card drill">
              <h3>{label}</h3>
              <p className="note">{d.intro}</p>
              <p className="note dim">{blurb}</p>
              <div className="btn-row">
                <button className="ghost small" disabled={!can} onClick={() => setC(applyDrill(c, key, d.kicks.map(() => Math.random() < 0.6)))}>
                  Sim
                </button>
                <button
                  className="primary small"
                  disabled={!can}
                  onClick={() =>
                    setOverlay({
                      kind: 'series',
                      title: `${label} drill`,
                      intro: d.intro,
                      kicks: d.kicks,
                      done: (m) => {
                        setC(applyDrill(c, key, m));
                        setOverlay(null);
                      },
                    })
                  }
                >
                  Kick
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Depth chart
