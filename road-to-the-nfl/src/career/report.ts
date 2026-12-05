// A plain-text career report: the real numbers from your play, for tuning the game.

import { awardRaces } from './league';
import { overall } from './progression';
import { TRAITS } from './story';
import type { Career } from './types';

const pctS = (m: number, a: number) => (a ? `${m}/${a} (${Math.round((m / a) * 100)}%)` : '0/0');

export function careerReport(c: Career, difficulty: string): string {
  const L: string[] = [];
  const lines = [...c.history, ...(c.inSeason && c.season ? [c.season] : [])];
  L.push('ROAD TO THE NFL · CAREER REPORT v1');
  L.push(`${c.kicker.name} · age ${c.age} · ${c.stage} season ${c.seasonNo} · ${c.team?.name ?? 'unsigned'} · ${c.role} · difficulty ${difficulty}`);
  const s = c.skills;
  L.push(`Overall ${overall(s)} · Power ${s.power} · Accuracy ${s.accuracy} · Composure ${s.composure} · Wind ${s.windControl} · Consistency ${s.consistency}`);
  L.push(`Traits: ${(c.traits ?? []).map((t) => TRAITS.find((x) => x.id === t)?.name ?? t).join(', ') || 'none'} · unspent points ${Math.floor(c.points)} · coach trust ${Math.round(c.trust)}${c.slump ? ` · in a slump (${Math.round(c.slump.level * 100)}%)` : ''}`);
  L.push('');
  L.push('SEASONS (year stage season team role W-L | FG | long | XP | skill pts earned | trust at end | honors)');
  for (const h of lines) {
    L.push(
      `${h.year} ${h.stage} ${h.label} ${h.teamShort} ${h.role} ${h.w}-${h.l} | ${pctS(h.fgm, h.fga)} | ${h.long || '-'} | ${h.xpm}/${h.xpa} | ${h.pts !== undefined ? h.pts.toFixed(1) : '?'} | ${h.trustEnd ?? '?'} | ${[...h.honors, h.postseason].filter(Boolean).join(', ') || '-'}`,
    );
  }
  L.push('');
  L.push('FIELD GOALS BY DISTANCE');
  for (const lvl of ['hs', 'college', 'nfl'] as const) {
    const fg = c.log.filter((k) => !k.xp && k.stage === lvl);
    if (!fg.length) continue;
    const b = (lo: number, hi: number) => {
      const x = fg.filter((k) => k.d >= lo && k.d <= hi);
      return pctS(x.filter((k) => k.made).length, x.length);
    };
    const xp = c.log.filter((k) => k.xp && k.stage === lvl);
    L.push(`${lvl}: under 30 ${b(0, 29)} · 30-39 ${b(30, 39)} · 40-49 ${b(40, 49)} · 50-59 ${b(50, 59)} · 60+ ${b(60, 99)} · XP ${pctS(xp.filter((k) => k.made).length, xp.length)}`);
  }
  const fgAll = c.log.filter((k) => !k.xp);
  const grp = (f: (k: (typeof fgAll)[number]) => boolean) => {
    const x = fgAll.filter(f);
    return pctS(x.filter((k) => k.made).length, x.length);
  };
  L.push('');
  L.push(`PRESSURE (tracked since this version): high-pressure ${grp((k) => !!k.p)} · clutch ${grp((k) => !!k.gw)} · told the coach "I've got it" ${grp((k) => !!k.v)}`);
  const t = c.tally;
  if (t) {
    L.push(`COACH ASKS: yes ${t.askYes} · no ${t.askNo}`);
    L.push(`KICKOFFS: onside ${t.onsideRec}/${t.onsideAtt} recovered · key kickoffs ${t.keyKickoffs} (pinned ${t.pinned}, out of bounds ${t.kickoffOob})`);
    L.push(`SETBACKS: slumps ${t.slumps} · cuts ${t.cuts} · transfers ${c.transfers ?? 0}`);
  }
  const k = c.counters;
  if (k) L.push(`COUNTERS: FG made ${k.fgMade} · best streak ${k.bestStreak} · long ${k.long} · windy makes ${k.windMade} · bad-weather makes ${k.badWeatherMade} · pressure makes ${k.pressureMade} · clutch makes ${k.clutchMade}`);
  L.push(`HONORS ${c.honors.length} · TITLES ${c.titles.length} · RECORDS BROKEN ${(c.recordsBroken ?? []).length}`);
  const races = awardRaces(c);
  if (races.length) L.push(`AWARD RACES NOW: ${races.map((r) => `${r.award} #${r.rank || '-'} (top ${r.spots})`).join(' · ')}`);
  return L.join('\n');
}
