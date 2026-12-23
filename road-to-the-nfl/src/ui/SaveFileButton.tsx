// "Save to a file", with the save code as the way out when this browser won't download.
import { useState, type ReactNode } from 'react';
import { saveFile } from './saveFile';

export function SaveFileButton({ filename, text, onSaved, children, className = 'ghost small' }: { filename: () => string; text: () => string; onSaved?: () => void; children: ReactNode; className?: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'blocked'>('idle');
  const [code, setCode] = useState('');
  return (
    <>
      <button
        className={className}
        disabled={state === 'busy'}
        onClick={async () => {
          const t = text();
          setState('busy');
          const r = await saveFile(filename(), t);
          if (r === 'blocked') setCode(t);
          setState(r === 'declined' ? 'idle' : r);
          if (r === 'saved') onSaved?.();
        }}
      >
        {state === 'busy' ? 'Saving…' : state === 'saved' ? 'File saved ✓' : children}
      </button>
      {state === 'blocked' && (
        <span className="save-blocked">
          <span className="note">This page can't save files here. Copy this code and keep it in a note instead.</span>
          <textarea className="code-box" readOnly value={code} aria-label="Save code" onFocus={(e) => e.currentTarget.select()} autoFocus />
        </span>
      )}
    </>
  );
}
