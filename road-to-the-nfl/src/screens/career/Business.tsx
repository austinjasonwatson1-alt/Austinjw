// Career Business tab (NFL): money, staff, endorsements.
import { CONFIG } from '../../config';
import { type Career } from '../../career/types';
import { answerDeal, fire, hire, hireCost, noStaff, staffCost, type StaffKey } from '../../career/business';
import { Stat } from './shared';

export function Business({ c, setC }: { c: Career; setC: (c: Career) => void }) {
  const B = CONFIG.business;
  const money = c.money ?? 0;
  const staff = c.staff ?? noStaff();
  const campOpen = c.pending?.kind === 'offseason' && !c.pending.campDone;
  const m = (n: number) => `$${n.toFixed(2)}M`;
  const row = (key: StaffKey, title: string, effect: string, cost: number, have: boolean, tier = 1, upgrade = false) => (
    <div className={`staff-row ${have ? 'have' : ''}`} key={`${key}${tier}`}>
      <div>
        <div className="staff-name">{title}</div>
        <div className="note">{effect}</div>
      </div>
      <div className="staff-act">
        <div className="staff-cost">{m(cost)} a season</div>
        {have ? (
          <button className="ghost small" onClick={() => setC(fire(c, key))}>
            Let go
          </button>
        ) : (
          <button className="primary small" disabled={money < hireCost(c, key, tier)} onClick={() => setC(hire(c, key, tier))}>
            {upgrade ? `Upgrade · ${m(hireCost(c, key, tier))}` : `Hire · ${m(hireCost(c, key, tier))}`}
          </button>
        )}
      </div>
    </div>
  );
  return (
    <div className="home-grid">
      <section className="card">
        <h2>Money</h2>
        <div className="line-grid">
          <Stat k="In the bank" v={m(money)} />
          <Stat k="Salary" v={c.contract ? `${m(c.contract.salary)}` : '—'} />
          <Stat k="Years left" v={c.contract ? (c.contract.years > 0 ? c.contract.years : 'Expiring') : '—'} />
          <Stat k="Staff cost" v={m(staffCost(staff))} />
        </div>
        <p className="note">Your salary lands in the bank at the end of each season. Staff are paid for a season when you hire them, and again at the start of each season after that. If you can't cover them, they leave.</p>
        <h2>Endorsements</h2>
        {(c.deals ?? []).length === 0 && <p className="note">No offers right now. Honors, titles and broken records bring brands to the table after the season.</p>}
        {(c.deals ?? []).map((d) => {
          const blocked = d.catch === 'camp' && !campOpen;
          return (
            <div className="staff-row" key={d.id}>
              <div>
                <div className="staff-name">
                  {d.brand} · {m(d.pay)}
                </div>
                <div className="note">{d.text}{blocked ? ' You already went to camp, so this one is off the table.' : ''}</div>
              </div>
              <div className="staff-act">
                <button className="primary small" disabled={blocked} onClick={() => setC(answerDeal(c, d.id, true))}>
                  Sign
                </button>
                <button className="ghost small" onClick={() => setC(answerDeal(c, d.id, false))}>
                  Pass
                </button>
              </div>
            </div>
          );
        })}
      </section>
      <section className="card">
        <h2>Your staff</h2>
        {B.coach.map((k, i) =>
          row('coach', k.name, `Skill points come ${Math.round(k.bonus * 100)}% faster.`, k.cost, staff.coach === i + 1, i + 1, staff.coach > 0 && staff.coach < i + 1),
        )}
        {row('psych', 'Sports psychologist', 'Slumps hit softer and clear up twice as fast.', B.psych.cost, staff.psych)}
        {row('trainer', 'Personal trainer', `From your mid-30s, your leg loses ${B.trainer.agingSave} less Power each year.`, B.trainer.cost, staff.trainer)}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skills
