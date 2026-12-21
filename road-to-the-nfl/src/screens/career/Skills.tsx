// Career Skills tab: spend points, traits, undo.
import { CountUp } from '../../ui/CountUp';
import { useState } from 'react';
import { spendPoint } from '../../career/career';
import { blankCounters, TRAITS } from '../../career/story';
import { levelCost, nextLevelEffect, skillCap, SKILLS } from '../../career/progression';
import { type Career, type SkillKey } from '../../career/types';

export function Skills({ c, setC }: { c: Career; setC: (c: Career) => void }) {
  // Spending is permanent once you leave the tab; until then, Undo walks it back.
  const [undo, setUndo] = useState<Career[]>([]);
  const spend = (key: SkillKey) => {
    const n = spendPoint(c, key);
    if (n === c) return;
    setUndo([...undo, c].slice(-30));
    setC(n);
  };
  return (
    <div className="skills">
      <div className="skills-head">
        <div>
          <div className="eyebrow">Skill points</div>
          <div className="big-num"><CountUp value={Math.floor(c.points)} /></div>
        </div>
        <p className="note">
          Costs: 1 point per level below 60, 2 from 60 to 79, 3 from 80 to 89, 5 from 90 up. Points come slower once you are among the best. Undo works until you leave this tab.{' '}
          {c.age >= 31 ? 'Age sets a ceiling now: Power tops out a little lower each year, then Accuracy, Consistency and Wind control. Composure never fades.' : ''}
        </p>
        <button className="ghost small undo" disabled={!undo.length} onClick={() => { setC(undo[undo.length - 1]); setUndo(undo.slice(0, -1)); }}>
          Undo{undo.length ? ` (${undo.length})` : ''}
        </button>
      </div>
      {SKILLS.map(({ key, label, blurb }) => {
        const v = c.skills[key];
        const cost = levelCost(v);
        const cap = skillCap(key, c.age);
        const can = c.points >= cost && v < cap;
        const atCap = v >= cap && cap < 99;
        return (
          <div key={key} className="skill">
            <div className="skill-top">
              <div className="skill-name">{label}</div>
              <div className="skill-v">{v}</div>
            </div>
            <div className="skill-bar" role="meter" aria-label={label} aria-valuenow={v} aria-valuemin={1} aria-valuemax={99}>
              <div className="skill-fill" style={{ width: `${v}%` }} />
              {cap < 99 && <div className="skill-cap" style={{ left: `${cap}%` }} title={`Age ceiling ${cap}`} />}
              {[60, 80, 90].map((t) => (
                <div key={t} className="skill-tick" style={{ left: `${t}%` }} />
              ))}
            </div>
            <div className="skill-foot">
              <span className="note">{blurb}</span>
              <span className="note">{atCap ? `Age ceiling ${cap}` : v < 99 ? `Next: ${nextLevelEffect(key as SkillKey, c.skills)}` : 'Maxed'}</span>
              <button className={can ? 'primary small' : 'ghost small'} disabled={!can} aria-label={`Raise ${label} for ${cost} point${cost > 1 ? 's' : ''}`} onClick={() => spend(key as SkillKey)}>
                +1 · {v < cap ? `${cost} pt${cost > 1 ? 's' : ''}` : '—'}
              </button>
            </div>
          </div>
        );
      })}
      <h2>Traits</h2>
      <div className="traits">
        {TRAITS.map((t) => {
          const have = (c.traits ?? []).includes(t.id);
          const [now, goal] = t.progress(c.counters ?? blankCounters());
          return (
            <div key={t.id} className={`trait ${have ? 'have' : ''}`}>
              <div className="trait-name">
                {have ? '★ ' : ''}
                {t.name}
              </div>
              <div className="trait-effect">{t.effect}</div>
              <div className="note">{have ? 'Unlocked' : `${t.goal} · ${Math.min(now, goal)}/${goal}`}</div>
              {!have && (
                <div className="rec-bar" aria-hidden="true">
                  <div style={{ width: `${Math.min(100, (now / goal) * 100)}%` }} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Practice: the weekly drill
