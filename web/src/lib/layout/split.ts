/** Request/response split geometry (pure; used by the shell). */

/** Side-by-side needs this much work-area width; below it the layout falls back to stacked. */
export const SIDE_MIN_WIDTH = 1100;
/** The stored default split ratio. While it is unchanged the stacked split is sized automatically. */
export const AUTO_SPLIT = 0.45;

/** Stacked: smallest request pane (URL bar + sub-tabs + a little content). */
export const REQ_MIN = 140;
/** Stacked: status line + sub-tabs + toolbar + 160 px of body (first review, finding 1). */
export const RESP_MIN = 40 + 36 + 40 + 160;
/** Stacked, automatic split: the response keeps at least this much (≈ 14 lines of body at 720p). */
export const RESP_PREFERRED = RESP_MIN + 124;
/** Side by side: the request pane must fit method + a 240 px URL + Send + Save + More. */
export const SIDE_REQ_MIN = 460;
/** Side by side: the response toolbar's segmented control, chip and actions. */
export const SIDE_RESP_MIN = 480;

export interface Split {
  /** Request pane size in px (height when stacked, width when side by side); whole pixels. */
  size: number;
  min: number;
  max: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Request pane size for a work area. The size depends only on the window and the user's
 * split, never on the pane's content, so switching sub-tabs or adding rows never moves it.
 */
export function splitFor(side: boolean, total: number, ratio: number): Split {
  const min = side ? SIDE_REQ_MIN : REQ_MIN;
  const max = Math.max(min, total - (side ? SIDE_RESP_MIN : RESP_MIN));
  if (!side && ratio === AUTO_SPLIT) {
    const auto = clamp(total * AUTO_SPLIT, min, Math.max(min, total - RESP_PREFERRED));
    return { size: Math.round(clamp(auto, min, max)), min, max };
  }
  return { size: Math.round(clamp(ratio * total, min, max)), min, max };
}

/** Ratio to store for a dragged size (clamped, 3 decimals, never exactly the automatic default). */
export function ratioFor(px: number, split: Split, total: number): number {
  if (total <= 0) return AUTO_SPLIT;
  const r = Math.min(0.9, Math.max(0.1, Math.round((clamp(px, split.min, split.max) / total) * 1000) / 1000));
  return r === AUTO_SPLIT ? AUTO_SPLIT + 0.001 : r;
}
