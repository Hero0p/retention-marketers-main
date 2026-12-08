/** Timing helpers for the guide scenes. `t` = milliseconds since the scene started. */

export const STAGE_W = 640;
export const STAGE_H = 360;

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** 0 → 1 between `start` and `start + duration`. */
export const progress = (t: number, start: number, duration: number) => clamp((t - start) / duration);
export const easeInOut = (p: number) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);

/** The first characters of `text`, as if typed from `start` at `cps` characters per second. */
export function typed(text: string, t: number, start: number, cps = 22) {
  return text.slice(0, Math.max(0, Math.floor(((t - start) / 1000) * cps)));
}

/** Count up from 0 to `to` between `start` and `start + duration`. */
export function countUp(to: number, t: number, start: number, duration: number) {
  return Math.round(to * easeInOut(progress(t, start, duration)));
}

export interface CursorKey {
  at: number;
  x: number;
  y: number;
  click?: boolean;
}
