// The 3D scene (and three.js with it) loads on demand, so the menus open fast. The app starts
// fetching it in the background once the start screen is up; a kick that starts before it arrives
// draws in Classic for the moment it takes.

import type { Scene3D } from './scene3d';

let mod: typeof import('./scene3d') | null = null;
let pending: Promise<typeof import('./scene3d')> | null = null;

export function preload3D(): Promise<typeof import('./scene3d')> {
  if (!pending) {
    pending = import('./scene3d').then((m) => (mod = m));
    pending.catch(() => {
      pending = null;
    });
  }
  return pending;
}

/** The shared scene if the module has loaded (null when WebGL is unavailable), else undefined. */
export function scene3DNow(): Scene3D | null | undefined {
  return mod ? mod.Scene3D.get() : undefined;
}
