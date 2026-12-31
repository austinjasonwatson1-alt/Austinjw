import { useEffect, useState, type CSSProperties } from 'react';
import { CONFIG } from './config';
import { newCareer, seasonLabel } from './career/career';
import { overall } from './career/progression';
import { deleteCareer, exportCode, loadCareer, saveCareer, SLOTS } from './career/save';
import { careerFile, everythingFile, exportAll, markBackup, parseBackup, restoreAll } from './career/backup';
import { BADGES, readBadges } from './career/badges';
import { warmDownloads } from './ui/saveFile';
import { Badges } from './screens/Badges';
import { BadgeToasts } from './ui/BadgeToast';
import { SaveFileButton } from './ui/SaveFileButton';
import { readLegacy, readSettings, writeSettings, type Difficulty } from './career/story';
import type { Career } from './career/types';
import { Practice } from './screens/Practice';
import { Challenges } from './screens/Challenges';
import { CareerApp } from './screens/career/CareerApp';

type Screen = { name: 'start' } | { name: 'practice' } | { name: 'challenges' } | { name: 'badges' } | { name: 'create'; slot: number } | { name: 'career'; career: Career };

const STAGE = { hs: 'High school', college: 'College', draft: 'Draft', nfl: 'NFL', retired: 'Retired' };

export function App() {
  return (
    <>
      <Screens />
      <BadgeToasts />
    </>
  );
}

function Screens() {
  const [screen, setScreen] = useState<Screen>({ name: 'start' });
  const [, refresh] = useState(0);
  useEffect(warmDownloads, []);

  if (screen.name === 'practice') return <Practice onExit={() => setScreen({ name: 'start' })} />;
  if (screen.name === 'challenges') return <Challenges onExit={() => setScreen({ name: 'start' })} />;
  if (screen.name === 'badges') return <Badges onExit={() => setScreen({ name: 'start' })} />;
  if (screen.name === 'create') return <CreateKicker slot={screen.slot} onBack={() => setScreen({ name: 'start' })} onCreate={(c) => setScreen({ name: 'career', career: c })} />;
  if (screen.name === 'career') return <CareerApp initial={screen.career} onMenu={() => setScreen({ name: 'start' })} />;

  const slots = SLOTS.map((s) => ({ slot: s, c: loadCareer(s) }));
  return (
    <div className="screen start" style={{ '--accent': CONFIG.practice.accent } as CSSProperties}>
      <div className="start-inner">
        <div className="kicker-tag">A kicker's career</div>
        <h1 className="title">
          Road to the <span>NFL</span>
        </h1>
        <div className="slots">
          {slots.map(({ slot, c }) => (
            <div key={slot} className={`slot ${c ? 'used' : ''}`}>
              <div className="slot-n">Slot {slot}</div>
              {c ? (
                <>
                  <div className="slot-name">{c.kicker.name}</div>
                  <div className="slot-meta">
                    {STAGE[c.stage]}
                    {c.stage !== 'retired' && c.stage !== 'draft' ? ` · ${seasonLabel(c)}` : ''} · {c.team?.short ?? '—'} · OVR {overall(c.skills)} · {c.year}
                  </div>
                  <SlotButtons
                    career={c}
                    onOpen={() => setScreen({ name: 'career', career: c })}
                    onDelete={() => {
                      deleteCareer(slot);
                      refresh((n) => n + 1);
                    }}
                  />
                </>
              ) : (
                <>
                  <div className="slot-name dim">Empty</div>
                  <div className="slot-btns">
                    <button className="ghost small" onClick={() => setScreen({ name: 'create', slot })}>
                      New career
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
        <div className="menu">
          <button className="ghost" onClick={() => setScreen({ name: 'practice' })}>
            Free Practice
          </button>
          <button className="ghost" onClick={() => setScreen({ name: 'challenges' })}>
            Challenges
            <small>Daily kick · Distance ladder · Head-to-head</small>
          </button>
          <button className="ghost" onClick={() => setScreen({ name: 'badges' })}>
            Badges and looks
            <small>
              {Object.keys(readBadges()).length} of {BADGES.length} badges · cleats, tees, celebrations
            </small>
          </button>
        </div>
        <Settings />
        <LegacyWall />
        <ImportSave
          used={slots.filter((s) => s.c).map((s) => s.slot)}
          onImported={() => refresh((n) => n + 1)}
        />
      </div>
    </div>
  );
}

/** Continue is the big button. Copying and deleting live behind Manage, away from it. */
function SlotButtons({ career, onOpen, onDelete }: { career: Career; onOpen: () => void; onDelete: () => void }) {
  const [manage, setManage] = useState(false);
  return (
    <>
      <div className="slot-btns">
        <button className="primary slot-go" onClick={onOpen}>
          {career.stage === 'retired' ? 'View' : 'Continue'}
        </button>
        <button className="ghost small slot-manage" aria-expanded={manage} onClick={() => setManage(!manage)}>
          {manage ? 'Done' : 'Manage'}
        </button>
      </div>
      {manage && (
        <div className="slot-btns slot-tools">
          <SaveFileButton filename={() => careerFile(career)} text={() => exportCode(career)} onSaved={() => markBackup(career)}>
            Save to a file
          </SaveFileButton>
          <CopyCode career={career} />
          <DeleteButton onDelete={onDelete} />
        </div>
      )}
    </>
  );
}

function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  return sure ? (
    <>
      <button className="ghost small danger" onClick={onDelete}>
        Delete for good
      </button>
      <button className="ghost small" onClick={() => setSure(false)}>
        Keep it
      </button>
    </>
  ) : (
    <button className="ghost small" onClick={() => setSure(true)}>
      Delete career
    </button>
  );
}

function CreateKicker({ slot, onBack, onCreate }: { slot: number; onBack: () => void; onCreate: (c: Career) => void }) {
  const [name, setName] = useState(CONFIG.practice.kickerName);
  const [hometown, setHometown] = useState('');
  const [school, setSchool] = useState('');
  const [foot, setFoot] = useState<'R' | 'L'>('R');
  const [number, setNumber] = useState(CONFIG.practice.kickerNumber);
  const ok = name.trim() && school.trim();
  return (
    <div className="screen setup" style={{ '--accent': CONFIG.practice.accent } as CSSProperties}>
      <header className="screen-head">
        <button className="link" onClick={onBack}>
          ← Menu
        </button>
        <h1>Create a kicker</h1>
        <div className="sub">High school junior, ratings in the 40s, a leg good for about 40 yards. Slot {slot}.</div>
      </header>
      <form
        className="card create"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          const seed = Math.floor(Math.random() * 2 ** 31);
          onCreate(newCareer(slot, { name: name.trim(), hometown: hometown.trim(), school: school.trim(), foot, number: number.trim() || '3' }, seed));
        }}
      >
        <label htmlFor="cname">Name</label>
        <input id="cname" value={name} onChange={(e) => setName(e.target.value)} maxLength={28} />
        <label htmlFor="ctown">Hometown</label>
        <input id="ctown" value={hometown} onChange={(e) => setHometown(e.target.value)} placeholder="Where you grew up" maxLength={28} />
        <label htmlFor="cschool">High school</label>
        <input id="cschool" value={school} onChange={(e) => setSchool(e.target.value)} placeholder="e.g. Lakeview High" maxLength={28} />
        <label id="cfoot">Kicking foot</label>
        <div className="seg" role="group" aria-labelledby="cfoot">
          {(['R', 'L'] as const).map((f) => (
            <button type="button" key={f} className={foot === f ? 'on' : ''} aria-pressed={foot === f} onClick={() => setFoot(f)}>
              {f === 'R' ? 'Right' : 'Left'}
            </button>
          ))}
        </div>
        <label htmlFor="cnum">Jersey number</label>
        <input id="cnum" value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" />
        <div className="btn-row">
          <button className="primary" type="submit" disabled={!ok}>
            Start career
          </button>
        </div>
      </form>
    </div>
  );
}

function CopyCode({ career }: { career: Career }) {
  const [state, setState] = useState<'idle' | 'copied' | 'show'>('idle');
  const code = state === 'show' ? exportCode(career) : '';
  return (
    <>
      <button
        className="ghost small"
        onClick={() => {
          const text = exportCode(career);
          navigator.clipboard
            .writeText(text)
            .then(() => setState('copied'))
            .catch(() => setState('show'));
        }}
      >
        {state === 'copied' ? 'Copied' : 'Copy save code'}
      </button>
      {state === 'show' && (
        <textarea
          className="code-box"
          readOnly
          value={code}
          aria-label="Save code"
          onFocus={(e) => e.currentTarget.select()}
          autoFocus
        />
      )}
    </>
  );
}

/** Back up everything, or bring a career or a whole backup in from a file or a pasted code. */
function ImportSave({ used, onImported }: { used: number[]; onImported: () => void }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [slot, setSlot] = useState(SLOTS.find((s) => !used.includes(s)) ?? 1);
  const [msg, setMsg] = useState('');
  const [confirm, setConfirm] = useState(false);
  if (!open)
    return (
      <button className="link import-link" onClick={() => setOpen(true)}>
        Back up or import saves
      </button>
    );
  const parsed = code.trim() ? parseBackup(code) : null;
  const all = parsed?.kind === 'all' ? parsed.backup : null;
  const clash = all ? all.careers.map((c) => c.slot).filter((s) => used.includes(s)) : used.includes(slot) ? [slot] : [];
  const change = (text: string) => {
    setCode(text);
    setConfirm(false);
    setMsg('');
  };
  const doImport = () => {
    if (!parsed) {
      setMsg("That isn't a save. Pick a file saved from this game, or paste a whole save code.");
      return;
    }
    if (clash.length && !confirm) {
      setConfirm(true);
      setMsg(`Slot${clash.length > 1 ? 's' : ''} ${clash.join(' and ')} already ${clash.length > 1 ? 'have careers' : 'has a career'}. Import again to replace ${clash.length > 1 ? 'them' : 'it'}.`);
      return;
    }
    const ok = parsed.kind === 'all' ? restoreAll(parsed.backup) : saveCareer({ ...parsed.career, slot });
    if (!ok) {
      setMsg('This browser is blocking saved games, so nothing could be stored here.');
      return;
    }
    // It came from a backup, so it is backed up.
    markBackup(...(parsed.kind === 'all' ? parsed.backup.careers : [parsed.career]));
    setMsg(parsed.kind === 'all' ? `Restored ${parsed.backup.careers.length} career${parsed.backup.careers.length === 1 ? '' : 's'}, plus badges, challenge bests and the legacy wall.` : `Imported ${parsed.career.kicker.name} into slot ${slot}.`);
    setCode('');
    setConfirm(false);
    onImported();
  };
  return (
    <div className="import card">
      <h2>Back up</h2>
      <p className="note">Careers live in this browser. Clearing its data erases them, so keep a file somewhere safe.</p>
      <div className="slot-btns">
        <SaveFileButton
          filename={() => everythingFile()}
          text={exportAll}
          onSaved={() => markBackup(...SLOTS.map(loadCareer).filter((c): c is Career => !!c))}
          className="primary small"
        >
          Save everything to a file
        </SaveFileButton>
      </div>
      <h2>Import</h2>
      <label htmlFor="importfile">Choose a save file</label>
      <input
        id="importfile"
        type="file"
        accept=".txt,text/plain"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            change(await f.text());
          } catch {
            setMsg("That file couldn't be read.");
          }
        }}
      />
      <label htmlFor="importcode">Or paste a save code</label>
      <textarea id="importcode" className="code-box" value={code} onChange={(e) => change(e.target.value)} placeholder="RTN1:..." />
      {all ? (
        <p className="note">
          Full backup{all.savedAt ? ` from ${new Date(all.savedAt).toLocaleDateString()}` : ''}: {all.careers.map((c) => `${c.kicker.name} (slot ${c.slot})`).join(', ') || 'no careers'}. Each career goes back to its own slot.
        </p>
      ) : (
        <>
          {parsed?.kind === 'career' && (
            <p className="note">
              {parsed.career.kicker.name} · {STAGE[parsed.career.stage]} · {parsed.career.year}
            </p>
          )}
          <div className="seg">
            {SLOTS.map((s) => (
              <button key={s} type="button" className={slot === s ? 'on' : ''} aria-pressed={slot === s} onClick={() => { setSlot(s); setConfirm(false); }}>
                Slot {s}
                {used.includes(s) ? ' (used)' : ''}
              </button>
            ))}
          </div>
        </>
      )}
      <p className="note" role="status">{msg}</p>
      <div className="slot-btns">
        <button className="primary small" onClick={doImport} disabled={!code.trim()}>
          {confirm ? 'Replace and import' : 'Import'}
        </button>
        <button className="ghost small" onClick={() => { setOpen(false); setMsg(''); }}>
          Close
        </button>
      </div>
    </div>
  );
}

function Settings() {
  const [st, setSt] = useState(readSettings());
  const set = (d: Difficulty) => {
    writeSettings({ difficulty: d });
    setSt({ ...st, difficulty: d });
  };
  return (
    <div className="settings">
      <div className="settings-row">
        <span className="settings-l" id="set-diff">Difficulty</span>
        <div className="seg" role="group" aria-labelledby="set-diff">
          {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
            <button key={d} className={st.difficulty === d ? 'on' : ''} aria-pressed={st.difficulty === d} onClick={() => set(d)}>
              {CONFIG.difficulty[d].label}
            </button>
          ))}
        </div>
      </div>
      <p className="note settings-note">{CONFIG.difficulty[st.difficulty].blurb}</p>
      <div className="settings-row" style={{ marginTop: 8 }}>
        <span className="settings-l" id="set-gfx">Graphics</span>
        <div className="seg" role="group" aria-labelledby="set-gfx">
          {(['3d', 'classic'] as const).map((g) => (
            <button
              key={g}
              className={st.graphics === g ? 'on' : ''} aria-pressed={st.graphics === g}
              onClick={() => {
                writeSettings({ graphics: g });
                setSt({ ...st, graphics: g });
              }}
            >
              {g === '3d' ? '3D' : 'Classic 2D'}
            </button>
          ))}
        </div>
      </div>
      {st.graphics === '3d' && (
        <>
          <div className="settings-row" style={{ marginTop: 8 }}>
            <span className="settings-l" id="set-detail">3D detail</span>
            <div className="seg" role="group" aria-labelledby="set-detail">
              {(['auto', 'high', 'saver'] as const).map((d) => (
                <button
                  key={d}
                  className={st.detail === d ? 'on' : ''}
                  aria-pressed={st.detail === d}
                  onClick={() => {
                    writeSettings({ detail: d });
                    setSt({ ...st, detail: d });
                  }}
                >
                  {d === 'auto' ? 'Auto' : d === 'high' ? 'High' : 'Battery saver'}
                </button>
              ))}
            </div>
          </div>
          <p className="note settings-note">
            {st.detail === 'auto' ? 'Starts sharp and eases off if your device is struggling.' : st.detail === 'high' ? 'Full crowd and sharpest picture, whatever the frame rate.' : 'Half the frames, a smaller crowd and a softer picture. Runs cooler and lasts longer.'}
          </p>
        </>
      )}
      <div className="settings-row" style={{ marginTop: 8 }}>
        <span className="settings-l" id="set-motion">Motion</span>
        <div className="seg" role="group" aria-labelledby="set-motion">
          {(['full', 'reduced'] as const).map((m) => (
            <button
              key={m}
              className={st.motion === m ? 'on' : ''}
              aria-pressed={st.motion === m}
              title={m === 'reduced' ? 'No camera shake, slow-motion push-in, skycam sweep, fireworks, confetti or crowd flashes' : undefined}
              onClick={() => {
                writeSettings({ motion: m });
                setSt({ ...st, motion: m });
              }}
            >
              {m === 'full' ? 'Full' : 'Reduced'}
            </button>
          ))}
        </div>
      </div>
      <div className="settings-row" style={{ marginTop: 8 }}>
        <span className="settings-l" id="set-meters">Meter colours</span>
        <div className="seg" role="group" aria-labelledby="set-meters">
          {(['standard', 'colorblind'] as const).map((m) => (
            <button
              key={m}
              className={st.meters === m ? 'on' : ''}
              aria-pressed={st.meters === m}
              title={m === 'colorblind' ? 'Blue for the sweet spot, orange for danger, instead of green and red' : undefined}
              onClick={() => {
                writeSettings({ meters: m });
                setSt({ ...st, meters: m });
              }}
            >
              {m === 'standard' ? 'Standard' : 'Colour-blind'}
            </button>
          ))}
        </div>
      </div>
      <div className="settings-row" style={{ marginTop: 8 }}>
        <span className="settings-l" id="set-voice">Spoken commentary</span>
        <div className="seg" role="group" aria-labelledby="set-voice">
          {([true, false] as const).map((v) => (
            <button
              key={String(v)}
              className={st.voice === v ? 'on' : ''} aria-pressed={st.voice === v}
              onClick={() => {
                writeSettings({ voice: v });
                setSt({ ...st, voice: v });
              }}
            >
              {v ? 'On' : 'Off'}
            </button>
          ))}
        </div>
      </div>
      <button
        className="link import-link"
        onClick={() => {
          writeSettings({ tutorialDone: false });
          setSt({ ...st, tutorialDone: false });
        }}
      >
        {st.tutorialDone ? 'Show the kicking tutorial again' : 'The kicking tutorial will show on your next kick'}
      </button>
    </div>
  );
}

function LegacyWall() {
  const list = readLegacy();
  if (!list.length) return null;
  return (
    <div className="legacy">
      <div className="settings-l">Legacy wall</div>
      {list.map((e, i) => (
        <div key={i} className="legacy-row">
          <div>
            <div className="legacy-name">{e.name}</div>
            <div className="note">
              {e.years} · {e.points} pts · long {e.longest}
              {e.titles ? ` · ${e.titles} title${e.titles > 1 ? 's' : ''}` : ''}
              {e.honors ? ` · ${e.honors} honors` : ''}
            </div>
          </div>
          <div className="legacy-verdict">{e.verdict}</div>
        </div>
      ))}
    </div>
  );
}
