// A nudge to back up after the moments you'd hate to lose.
import { useState } from 'react';
import { backupReason, careerFile, markBackup } from '../../career/backup';
import { exportCode } from '../../career/save';
import type { Career } from '../../career/types';
import { SaveFileButton } from '../../ui/SaveFileButton';

export function BackupCard({ c }: { c: Career }) {
  // Keep the card up once shown, so "File saved" has somewhere to appear.
  const [why, setWhy] = useState(() => backupReason(c));
  if (!why) return null;
  return (
    <section className="card backup-card">
      <div>
        <b>Back up this career</b>
        <p className="note">{why} It only lives in this browser until you save a copy.</p>
      </div>
      <div className="btn-row">
        <SaveFileButton className="primary small" filename={() => careerFile(c)} text={() => exportCode(c)} onSaved={() => markBackup(c)}>
          Save to a file
        </SaveFileButton>
        <button
          className="ghost small"
          onClick={() => {
            markBackup(c);
            setWhy(null);
          }}
        >
          Dismiss
        </button>
      </div>
    </section>
  );
}
