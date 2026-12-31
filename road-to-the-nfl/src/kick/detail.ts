// How much detail the 3D scene draws. "Auto" watches the frame rate and steps down on slow devices.

export type Detail = 'auto' | 'high' | 'saver';

export interface Tier {
  dpr: number; // sharpest pixel ratio to draw at
  shadow: number; // shadow map size
  crowd: number; // share of the crowd drawn
  crowdFps: number; // how often jumping fans are updated
}

export const TIERS: Tier[] = [
  { dpr: 2, shadow: 2048, crowd: 1, crowdFps: 60 },
  { dpr: 1.5, shadow: 1024, crowd: 0.65, crowdFps: 20 },
  { dpr: 1, shadow: 512, crowd: 0.4, crowdFps: 12 },
];

const SLOW_MS = 25; // under about 40 frames a second
const SKIP = 30; // frames ignored after a change, while the graphics card settles
const WINDOW = 60;
const WORTH_IT = 0.88; // a step down has to cut frame time to this share, or it is undone

/** Steps detail down while frames are slow. Undoes a step that didn't help (a phone in low-power
 *  mode caps the frame rate whatever we draw), then leaves it alone. */
export class Governor {
  tier = 0;
  settled = false;
  private seen: number[] = [];
  private skip = SKIP;
  private before: number | null = null;

  /** Feed the time between two frames. Returns true when the tier changed. */
  frame(ms: number): boolean {
    if (this.settled || ms <= 0 || ms > 400) return false; // a paused tab is not a slow phone
    if (this.skip > 0) {
      this.skip--;
      return false;
    }
    this.seen.push(ms);
    if (this.seen.length < WINDOW) return false;
    const mid = [...this.seen].sort((a, b) => a - b)[WINDOW >> 1];
    this.seen = [];
    if (this.before !== null && mid > this.before * WORTH_IT) {
      this.settled = true;
      this.tier--;
      return true;
    }
    this.before = null;
    if (mid <= SLOW_MS) return false;
    if (this.tier === TIERS.length - 1) {
      this.settled = true;
      return false;
    }
    this.before = mid;
    this.tier++;
    this.skip = SKIP;
    return true;
  }
}

/** Battery saver draws every other frame on a 60 Hz screen. */
export const SAVER_FRAME_S = 0.03;
