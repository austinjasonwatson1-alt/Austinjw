// Badges and looks: everything to chase across careers, and what it unlocks.
import { useState, type CSSProperties } from 'react';
import { CONFIG } from '../config';
import { BADGES, GROUPS, readBadges } from '../career/badges';
import { CELEBRATIONS, CLEATS, howTo, readLook, TEES, unlocked, writeLook, type CelebrationId, type LookItem } from '../career/cosmetics';
import { BadgeIcon } from '../ui/BadgeToast';

const TEAM = CONFIG.practice.team.trim;

export function Badges({ onExit }: { onExit: () => void }) {
  const have = readBadges();
  const n = BADGES.filter((b) => have[b.id]).length;
  const [look, setLook] = useState(readLook());
  const pick = (l: Partial<typeof look>) => {
    writeLook(l);
    setLook({ ...look, ...l });
  };
  return (
    <div className="screen panel-screen" style={{ '--accent': CONFIG.practice.accent } as CSSProperties}>
      <div className="panel-wrap badges">
        <button className="link" onClick={onExit}>
          ← Menu
        </button>
        <h1 className="panel-title">Badges and looks</h1>
        <p className="lede">
          {n} of {BADGES.length} badges. They count across every career, and some of them unlock a new look for your kicker. Looks never change a kick.
        </p>

        <section className="card">
          <h2>Your kicker's look</h2>
          <LookRow title="Cleats" items={CLEATS} value={look.cleats} onPick={(id) => pick({ cleats: id })} />
          <LookRow title="Kicking tee" note="Shows on kickoffs and high school field goals." items={TEES} value={look.tee} onPick={(id) => pick({ tee: id })} />
          <LookRow title="Celebration" note="What you do after a make." items={CELEBRATIONS} value={look.celebration} onPick={(id) => pick({ celebration: id as CelebrationId })} />
        </section>

        {GROUPS.map((g) => {
          const list = BADGES.filter((b) => b.group === g);
          return (
            <section key={g} className="card">
              <h2>
                <span>{g}</span>
                <span className="val">
                  {list.filter((b) => have[b.id]).length}/{list.length}
                </span>
              </h2>
              <ul className="badge-grid">
                {list.map((b) => {
                  const w = have[b.id];
                  return (
                    <li key={b.id} className={`badge ${w ? 'on' : ''}`}>
                      <BadgeIcon group={b.group} on={!!w} />
                      <div>
                        <b>{b.name}</b>
                        <span>{b.goal}</span>
                        {w && (
                          <span className="badge-by">
                            <span aria-hidden="true">✓ </span>Earned{w.by === 'Challenges' ? '' : ` by ${w.by}`}
                            {w.year ? `, ${w.year}` : ''}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function LookRow({ title, note, items, value, onPick }: { title: string; note?: string; items: LookItem[]; value: string; onPick: (id: string) => void }) {
  const have = readBadges();
  return (
    <div className="look-row">
      <h3>
        {title} {note && <span className="note">{note}</span>}
      </h3>
      <div className="look-items" role="group" aria-label={title}>
        {items.map((i) => {
          const open = unlocked(i, have);
          return (
            <button key={i.id} className={`look-item ${value === i.id ? 'on' : ''}`} aria-pressed={value === i.id} disabled={!open} onClick={() => onPick(i.id)}>
              {i.color && <span className="look-dot" style={{ background: i.color === 'team' ? `linear-gradient(135deg, ${TEAM} 50%, #2b6cff 50%)` : i.color }} aria-hidden="true" />}
              <span>
                <b>{i.name}</b>
                {!open && (
                  <small>
                    <span aria-hidden="true">🔒 </span>
                    {howTo(i)}
                  </small>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
