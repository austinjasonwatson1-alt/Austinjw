// Career Depth chart tab.
import { CONFIG } from '../../config';
import { overall } from '../../career/progression';
import { type Career } from '../../career/types';

export function Depth({ c }: { c: Career }) {
  const me = { name: c.kicker.name, ovr: overall(c.skills), role: c.role };
  const heir = c.heir && !c.rival ? [{ name: c.heir.name, ovr: c.heir.overall, role: 'backup' as const }] : [];
  const rows = c.rival ? [me, { name: c.rival.name, ovr: c.rival.overall, role: c.role === 'starter' ? 'backup' : 'starter' }] : [me, ...heir];
  rows.sort((a, b) => (a.role === 'starter' ? -1 : 1) - (b.role === 'starter' ? -1 : 1));
  return (
    <div className="depth">
      <div className="eyebrow">{c.team?.name ?? 'No team'} · Kickers</div>
      <h2 className="next-title">Depth chart</h2>
      {rows.map((r, i) => (
        <div key={r.name} className={`depth-row ${r.name === me.name ? 'me' : ''}`}>
          <div className="depth-pos">K{i + 1}</div>
          <div className="depth-name">
            {r.name}
            <span className="note"> {r.role === 'starter' ? 'Starter' : r.role === 'backup' ? 'Backup' : 'Unsigned'}</span>
          </div>
          <div className="depth-bar">
            <div style={{ width: `${r.ovr}%` }} />
          </div>
          <div className="depth-ovr">{r.ovr}</div>
        </div>
      ))}
      <p className="note">
        {c.pending?.kind === 'camp'
          ? `Camp competition coming: ${c.pending.rival.name}.`
          : c.role === 'backup'
            ? `You get your chance if ${c.rival?.name} slumps or gets hurt. Recent kicks: ${c.rivalForm.map((m) => (m ? '✓' : '✗')).join(' ') || 'none yet'}.`
            : c.rival
              ? `${c.rival.name} will push you in camp next season.`
              : c.heir
                ? `${c.heir.name} was drafted in ${c.heir.drafted} to take this job one day.`
                : 'No one is pushing you right now.'}
      </p>
      {c.nemesis && (
        <div className="nemesis card">
          <div className="eyebrow">Your rival</div>
          <div className="nemesis-name">{c.nemesis.name}</div>
          <p className="note">
            {c.nemesis.note === 'the senior you fought for the job' ? 'The senior you fought for the job in high school.' : `Your old high school rival. Now ${c.nemesis.note}.`}
          </p>
        </div>
      )}
      {c.contract && (
        <p className="note">
          Contract: {c.contract.years} year{c.contract.years === 1 ? '' : 's'} left at ${c.contract.salary.toFixed(2)}M.
        </p>
      )}
      {c.stage === 'nfl' && c.lastTen.length > 0 && (
        <p className="note">
          Last {c.lastTen.length} field goals: {c.lastTen.map((m) => (m ? '✓' : '✗')).join(' ')}. Below {Math.round(CONFIG.career.nfl.hotSeatPct * 100)}% brings in competition; below {Math.round(CONFIG.career.nfl.cutPct * 100)}% gets you cut.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Career stats
