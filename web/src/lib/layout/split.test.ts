import { describe, expect, it } from 'vitest';
import { AUTO_SPLIT, RESP_MIN, ratioFor, REQ_MIN, SIDE_REQ_MIN, splitFor } from './split.ts';

describe('splitFor', () => {
  it('automatic stacked split leaves the response its preferred height at 720p', () => {
    expect(splitFor(false, 640, AUTO_SPLIT).size).toBe(240); // 1280×720 work area
    expect(splitFor(false, 820, AUTO_SPLIT).size).toBe(369); // 1440×900
    expect(splitFor(false, 1000, AUTO_SPLIT).size).toBe(450); // 1920×1080
  });
  it('a dragged split is honoured within the limits', () => {
    expect(splitFor(false, 640, 0.5).size).toBe(320);
    expect(splitFor(false, 640, 0.9).size).toBe(640 - RESP_MIN);
    expect(splitFor(false, 640, 0.1).size).toBe(REQ_MIN);
  });
  it('side by side keeps the request wide enough for a 240 px URL', () => {
    expect(splitFor(true, 1160, AUTO_SPLIT).size).toBe(522);
    expect(splitFor(true, 1100, 0.1).size).toBe(SIDE_REQ_MIN);
  });
  it('sizes are whole pixels', () => {
    for (let t = 500; t < 1100; t += 7) expect(Number.isInteger(splitFor(false, t, 0.333).size)).toBe(true);
  });
});

describe('ratioFor', () => {
  it('clamps, rounds and never lands on the automatic default', () => {
    const sp = splitFor(false, 640, 0.5);
    expect(ratioFor(320, sp, 640)).toBe(0.5);
    expect(ratioFor(288, sp, 640)).not.toBe(AUTO_SPLIT);
    expect(ratioFor(10, sp, 640)).toBe(Math.round((REQ_MIN / 640) * 1000) / 1000);
  });
});
