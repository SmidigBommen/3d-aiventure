// How many pixels the view is drawn with, by how long the frames take. A machine that draws the world
// in less than 36 frames per second (one without a graphics card: every light is paid for by each pixel)
// gets about half the pixels, stretched over the same canvas; one that keeps up never notices.
// Pure: no rendering, no browser. `main.ts` feeds it the time of each frame and sets the renderer's pixel ratio.

export const FULL_SCALE = 1;
export const LOW_SCALE = 0.7; // of the pixel ratio: 0.49 of the pixels
export const SLOW_MS = 28; // a window with a mean frame above this is too slow at full scale
export const FAST_MS = 17.5; // a window with a mean frame below this runs at the screen's 60 per second
export const WINDOW_SECONDS = 1; // frames are judged a second at a time
export const SETTLE_SECONDS = 0.3; // after a change or the entry into an area, frames that are not judged
export const STALL_SECONDS = 0.25; // a frame longer than this is a pause (a hidden tab, a file being read), not a slow machine
export const FAST_WINDOWS = 5; // so many fast windows in a row at the low scale before the full one is tried again
export const RETRY_SECONDS = 10; // falling back within this time of a try means the full scale is too much here: no more tries

export interface Resolution {
  scale: number; // FULL_SCALE or LOW_SCALE
  settle: number; // s still to pass before frames count
  time: number; // s in the window
  frames: number; // frames in the window
  fast: number; // fast windows in a row
  sinceTry: number | null; // s since the full scale was tried again, null before the first try
  held: boolean; // the low scale stays for this page load
}

export function startResolution(): Resolution {
  return { scale: FULL_SCALE, settle: SETTLE_SECONDS, time: 0, frames: 0, fast: 0, sinceTry: null, held: false };
}

/** Another area was built, or the canvas changed: what was measured before says nothing about what comes. */
export function settleResolution(r: Resolution): Resolution {
  return { ...r, settle: SETTLE_SECONDS, time: 0, frames: 0, fast: 0 };
}

/** One frame that took `dt` seconds. The answer's `scale` differs from `r.scale` when the pixel ratio has to change. */
export function resolutionStep(r: Resolution, dt: number): Resolution {
  if (!Number.isFinite(dt) || dt <= 0) return r;
  const sinceTry = r.sinceTry === null ? null : r.sinceTry + dt;
  if (dt > STALL_SECONDS) return { ...r, sinceTry, time: 0, frames: 0 };
  if (r.settle > 0) return { ...r, sinceTry, settle: r.settle - dt };
  const time = r.time + dt;
  const frames = r.frames + 1;
  if (time < WINDOW_SECONDS) return { ...r, sinceTry, time, frames };
  const mean = (time / frames) * 1000;
  const next = { ...r, sinceTry, time: 0, frames: 0 };
  if (r.scale === FULL_SCALE) {
    if (mean <= SLOW_MS) return next;
    return { ...next, scale: LOW_SCALE, settle: SETTLE_SECONDS, fast: 0, held: sinceTry !== null && sinceTry < RETRY_SECONDS };
  }
  if (r.held || mean >= FAST_MS) return { ...next, fast: 0 };
  if (r.fast + 1 < FAST_WINDOWS) return { ...next, fast: r.fast + 1 };
  return { ...next, scale: FULL_SCALE, settle: SETTLE_SECONDS, fast: 0, sinceTry: 0 };
}
