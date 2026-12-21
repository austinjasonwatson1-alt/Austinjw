// Plays a saved highlight: the same kick, the same flight, the same call.
import { useState } from 'react';
import { CONFIG } from '../../config';
import { accentFor, kitFor, oppKitFor } from '../../career/look';
import type { Career, Highlight } from '../../career/types';
import { KickScene } from '../../kick/KickScene';
import { ScoreBug } from './ScoreBug';

export function HighlightPlayer({ c, h, onBack }: { c: Career; h: Highlight; onBack: () => void }) {
  const [take, setTake] = useState(0);
  const s = h.scene;
  return (
    <div className="hl-player">
      <KickScene
        key={take}
        mode="game"
        highlight={h.shot.inputs}
        setup={h.shot.setup}
        kicker={h.shot.kicker}
        seed={h.shot.seed}
        home={s.home}
        venue={s.venue}
        kickerName={c.kicker.name}
        kickerNumber={c.kicker.number}
        leftFoot={c.kicker.foot === 'L'}
        accent={accentFor(s.team)}
        teamKit={kitFor(s.team, CONFIG.practice.team)}
        oppKit={oppKitFor(s.opp)}
        cardTitle={s.cardTitle}
        cardTag={s.cardTag}
        clutch={s.clutch}
        recordLong={s.recordLong}
        board={s.board}
        endzone={s.endzone}
        weatherLabel={s.weatherLabel}
        continueLabel="Back to the trophy room"
        bug={<ScoreBug us={s.team} them={s.opp} usScore={s.bug.us} themScore={s.bug.them} q={s.bug.q} clock={s.bug.clock} home={s.home} />}
        onResult={() => {}}
        onAgain={onBack}
      />
      <div className="hl-banner" aria-hidden="true">
        <span className="rec-dot" /> Highlight · {h.year}
      </div>
      <div className="hl-controls">
        <button className="ghost small" onClick={() => setTake((t) => t + 1)}>
          ↺ Watch again
        </button>
        <button className="ghost small" onClick={onBack}>
          ✕ Close
        </button>
      </div>
    </div>
  );
}
