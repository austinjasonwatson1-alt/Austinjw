// The running back game's front door: three career slots, free run, settings and save files.

import { useEffect, useState, type CSSProperties } from 'react';
import { CELEBRATIONS } from '../career/cosmetics';
import { readSettings, writeSettings } from '../career/story';
import { SaveFileButton } from '../ui/SaveFileButton';
import { warmDownloads } from '../ui/saveFile';
import { newCareer, LEVEL_NAME, ovr } from './career';
import { CareerScreen, seasonName } from './CareerScreen';
import { FreeRun } from './FreeRun';
import { fromCode, load, readRb, remove, save, SLOTS, toCode, writeRb } from './store';
import { RB, type Difficulty } from './tune';
import type { RbCareer } from './types';

type Screen = { k: 'menu' } | { k: 'free' } | { k: 'new'; slot: number } | { k: 'career'; c: RbCareer };
const ACCENT = '#f5b82e';

export function RbApp() {
  const [s, setS] = useState<Screen>({ k: 'menu' });
  const [, bump] = useState(0);
  useEffect(warmDownloads, []);
  const menu = () => setS({ k: 'menu' });
  if (s.k === 'free') return <FreeRun onExit={menu} />;
  if (s.k === 'new') return <Create slot={s.slot} onBack={menu} onCreate={(c) => setS({ k: 'career', c })} />;
  if (s.k === 'career') return <CareerScreen initial={s.c} onMenu={menu} />;
  const slots = SLOTS.map((slot) => ({ slot, c: load(slot) }));
  return (
    <div className="screen start" style={{ '--accent': ACCENT } as CSSProperties}>
      <div className="start-inner">
        <div className="kicker-tag">A running back's career</div>
        <h1 className="title">
          Road to the <span>NFL</span>
        </h1>
        <div className="slots">
          {slots.map(({ slot, c }) => (
            <div key={slot} className={`slot ${c ? 'used' : ''}`}>
              <div className="slot-n">Slot {slot}</div>
              {c ? (
                <>
                  <div className="slot-name">{c.name}</div>
                  <div className="slot-meta">
                    {c.stage === 'retired' ? `Retired${c.hof ? ' · Hall of Fame' : ''}` : `${LEVEL_NAME[c.stage]} · ${seasonName(c)}`} · {c.team.short} · OVR {ovr(c.skills)} · {c.year}
                  </div>
                  <SlotTools c={c} onOpen={() => setS({ k: 'career', c })} onDelete={() => { remove(slot); bump((n) => n + 1); }} />
                </>
              ) : (
                <>
                  <div className="slot-name dim">Empty</div>
                  <div className="slot-btns">
                    <button className="ghost small" onClick={() => setS({ k: 'new', slot })}>
                      New career
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
        <div className="menu">
          <button className="ghost" onClick={() => setS({ k: 'free' })}>
            Free run
            <small>One carry after another, nothing on the line</small>
          </button>
        </div>
        <Settings />
        <Import used={slots.filter((x) => x.c).map((x) => x.slot)} onDone={() => bump((n) => n + 1)} />
      </div>
    </div>
  );
}

function SlotTools({ c, onOpen, onDelete }: { c: RbCareer; onOpen: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  return (
    <>
      <div className="slot-btns">
        <button className="primary slot-go" onClick={onOpen}>
          {c.stage === 'retired' ? 'View' : 'Continue'}
        </button>
        <button className="ghost small slot-manage" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Done' : 'Manage'}
        </button>
      </div>
      {open && (
        <div className="slot-btns slot-tools">
          <SaveFileButton filename={() => `${c.name.replace(/[^\w]+/g, '-')}-running-back-${c.year}.txt`} text={() => toCode(c)}>
            Save to a file
          </SaveFileButton>
          <button className={`ghost small ${sure ? 'danger' : ''}`} onClick={() => (sure ? onDelete() : setSure(true))}>
            {sure ? 'Delete for good' : 'Delete career'}
          </button>
        </div>
      )}
    </>
  );
}

function Create({ slot, onBack, onCreate }: { slot: number; onBack: () => void; onCreate: (c: RbCareer) => void }) {
  const [name, setName] = useState('Austin Watson');
  const [hometown, setHometown] = useState('');
  const [school, setSchool] = useState('');
  const [number, setNumber] = useState('22');
  const ok = name.trim() && school.trim();
  return (
    <div className="screen setup" style={{ '--accent': ACCENT } as CSSProperties}>
      <header className="screen-head">
        <button className="link" onClick={onBack}>
          ← Menu
        </button>
        <h1>Create a running back</h1>
        <div className="sub">High school junior, ratings in the 40s, sharing carries. Slot {slot}.</div>
      </header>
      <form
        className="card create"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onCreate(newCareer(slot, { name: name.trim(), hometown: hometown.trim(), school: school.trim(), number: number || '22' }, Math.floor(Math.random() * 2 ** 31)));
        }}
      >
        <label htmlFor="rname">Name</label>
        <input id="rname" value={name} onChange={(e) => setName(e.target.value)} maxLength={28} />
        <label htmlFor="rtown">Hometown</label>
        <input id="rtown" value={hometown} onChange={(e) => setHometown(e.target.value)} placeholder="Where you grew up" maxLength={28} />
        <label htmlFor="rschool">High school</label>
        <input id="rschool" value={school} onChange={(e) => setSchool(e.target.value)} placeholder="e.g. Lakeview High" maxLength={28} />
        <label htmlFor="rnum">Jersey number</label>
        <input id="rnum" value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" />
        <div className="btn-row">
          <button className="primary" type="submit" disabled={!ok}>
            Start career
          </button>
        </div>
      </form>
    </div>
  );
}

function Pick<T extends string>({ id, label, value, options, onPick }: { id: string; label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="settings-row" style={{ marginTop: 8 }}>
      <span className="settings-l" id={id}>
        {label}
      </span>
      <div className="seg" role="group" aria-labelledby={id}>
        {options.map(([v, l]) => (
          <button key={v} className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onPick(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function Settings() {
  const [st, setSt] = useState(readSettings());
  const [rb, setRb] = useState(readRb());
  const a = (p: Partial<typeof st>) => {
    writeSettings(p);
    setSt({ ...st, ...p });
  };
  const b = (p: Partial<typeof rb>) => {
    writeRb(p);
    setRb({ ...rb, ...p });
  };
  return (
    <div className="settings">
      <Pick id="s-diff" label="Difficulty" value={st.difficulty} options={(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => [d, RB.difficulty[d].label])} onPick={(difficulty) => a({ difficulty })} />
      <p className="note settings-note">{RB.difficulty[st.difficulty].blurb}</p>
      <Pick id="s-car" label="Carries you play" value={rb.carries} options={[['key', 'Key carries'], ['every', 'Every carry']]} onPick={(carries) => b({ carries })} />
      <Pick id="s-gfx" label="Graphics" value={st.graphics} options={[['3d', '3D'], ['classic', 'Classic 2D']]} onPick={(graphics) => a({ graphics })} />
      <Pick id="s-mot" label="Motion" value={st.motion} options={[['full', 'Full'], ['reduced', 'Reduced']]} onPick={(motion) => a({ motion })} />
      <div className="settings-row" style={{ marginTop: 8 }}>
        <label className="settings-l" htmlFor="s-cel">
          Touchdown celebration
        </label>
        <select id="s-cel" className="rb-select" value={rb.celebration} onChange={(e) => b({ celebration: e.target.value as typeof rb.celebration })}>
          {CELEBRATIONS.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </div>
      <Pick id="s-cle" label="Cleats" value={rb.cleats} options={[['#f5f5f5', 'White'], ['#1a1a1a', 'Black'], ['#e5383b', 'Red'], ['#39d98a', 'Green'], ['#f2c94c', 'Gold']]} onPick={(cleats) => b({ cleats })} />
    </div>
  );
}

function Import({ used, onDone }: { used: number[]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [slot, setSlot] = useState(SLOTS.find((s) => !used.includes(s)) ?? 1);
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState(false);
  if (!open)
    return (
      <button className="link import-link" onClick={() => setOpen(true)}>
        Import a save
      </button>
    );
  const go = () => {
    const c = fromCode(code);
    if (!c) return setMsg("That isn't a running back save. Pick a file saved from this game, or paste a whole save code.");
    if (used.includes(slot) && !sure) {
      setSure(true);
      return setMsg(`Slot ${slot} already has a career. Import again to replace it.`);
    }
    setMsg(save({ ...c, slot }) ? `Imported ${c.name} into slot ${slot}.` : 'This browser is blocking saved games, so nothing could be stored here.');
    setCode('');
    setSure(false);
    onDone();
  };
  return (
    <div className="import card">
      <h2>Import a save</h2>
      <p className="note">Careers live in this browser. Use Manage, then Save to a file, to keep a copy somewhere safe.</p>
      <label htmlFor="rfile">Choose a save file</label>
      <input
        id="rfile"
        type="file"
        accept=".txt,text/plain"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) setCode(await f.text().catch(() => ''));
          setMsg('');
          setSure(false);
        }}
      />
      <label htmlFor="rcode">Or paste a save code</label>
      <textarea id="rcode" className="code-box" value={code} onChange={(e) => { setCode(e.target.value); setMsg(''); setSure(false); }} />
      <div className="seg" role="group" aria-label="Slot">
        {SLOTS.map((s) => (
          <button key={s} type="button" className={slot === s ? 'on' : ''} aria-pressed={slot === s} onClick={() => { setSlot(s); setSure(false); }}>
            Slot {s}
            {used.includes(s) ? ' (used)' : ''}
          </button>
        ))}
      </div>
      <p className="note" role="status">
        {msg}
      </p>
      <div className="slot-btns">
        <button className="primary small" disabled={!code.trim()} onClick={go}>
          {sure ? 'Replace and import' : 'Import'}
        </button>
        <button className="ghost small" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
    </div>
  );
}
