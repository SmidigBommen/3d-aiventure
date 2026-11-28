import { describe, expect, it } from 'vitest';
import {
  FAST_WINDOWS, FULL_SCALE, LOW_SCALE, RETRY_SECONDS, SETTLE_SECONDS, WINDOW_SECONDS,
  resolutionStep, settleResolution, startResolution, type Resolution,
} from './resolution';

/** `seconds` of frames that each take `ms`. */
function run(r: Resolution, ms: number, seconds: number): Resolution {
  let now = r;
  for (let t = 0; t < seconds; t += ms / 1000) now = resolutionStep(now, ms / 1000);
  return now;
}

describe('resolution', () => {
  it('stays at the full scale on a machine that keeps up', () => {
    expect(run(startResolution(), 16.7, 30).scale).toBe(FULL_SCALE);
    expect(run(startResolution(), 25, 30).scale).toBe(FULL_SCALE);
  });

  it('halves the pixels within 1.5 s of frames of 33 ms or more, and stays there while they are not fast', () => {
    for (const ms of [33.3, 40, 50, 66.7]) {
      const r = run(startResolution(), ms, SETTLE_SECONDS + WINDOW_SECONDS + 0.2);
      expect(r.scale, `${ms} ms`).toBe(LOW_SCALE);
      expect(run(r, 33.3, 60).scale).toBe(LOW_SCALE);
    }
    expect(LOW_SCALE * LOW_SCALE).toBeLessThan(0.5);
  });

  it('does not judge the frames right after an area was built, nor a pause', () => {
    let r = run(startResolution(), 16.7, 3);
    r = settleResolution(r);
    r = run(r, 100, SETTLE_SECONDS); // the first frames of new shaders
    expect(run(r, 16.7, 3).scale).toBe(FULL_SCALE);
    r = resolutionStep(r, 30); // the tab was hidden for half a minute
    r = resolutionStep(r, 0.3);
    expect(run(r, 16.7, 3).scale).toBe(FULL_SCALE);
    expect(resolutionStep(r, NaN)).toBe(r);
    expect(resolutionStep(r, 0)).toBe(r);
  });

  it('tries the full scale again after fast windows in a row, and gives up when that fails', () => {
    let r = run(startResolution(), 40, 2);
    expect(r.scale).toBe(LOW_SCALE);
    r = run(r, 16.7, FAST_WINDOWS * WINDOW_SECONDS - 1);
    expect(r.scale).toBe(LOW_SCALE);
    r = run(r, 16.7, 2.5);
    expect(r.scale).toBe(FULL_SCALE);
    // Too slow again at once: the low scale is held for good.
    r = run(r, 40, 2);
    expect(r.scale).toBe(LOW_SCALE);
    expect(r.held).toBe(true);
    expect(run(r, 16.7, 60).scale).toBe(LOW_SCALE);
  });

  it('keeps trying when the full scale held for a while', () => {
    let r = run(startResolution(), 40, 2);
    r = run(r, 16.7, FAST_WINDOWS * WINDOW_SECONDS + 2);
    expect(r.scale).toBe(FULL_SCALE);
    r = run(r, 16.7, RETRY_SECONDS + 1);
    r = run(r, 40, 2);
    expect(r.scale).toBe(LOW_SCALE);
    expect(r.held).toBe(false);
  });
});
