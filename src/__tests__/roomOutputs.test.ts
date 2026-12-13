import { describe, expect, it } from "vitest";

import { backdropOffset, createDepth, DEPTH, horizontalPosition } from "../depth";
import { PLACED_VOICES, panFor } from "../placedVoices";
import { resolveFeatures } from "../features";
import { conditionOrder, ITEMS, killSwitchFor, pairedDifference, score } from "../study";
import type { Rect } from "../types";

const win: Rect = { x: 0, y: 0, w: 1200, h: 700 };

describe("head-coupled depth (FR-23.17)", () => {
  it("shifts opposite to the head, and settles on the goal", () => {
    const d = createDepth();
    d.update(0, { x: 0, y: 0 }, true);
    let o = d.update(0, { x: 0.1, y: -0.1 }, true);
    for (let t = 50; t <= 2000; t += 50) o = d.update(t, { x: 0.1, y: -0.1 }, true);
    expect(o.x).toBeCloseTo(-1, 2);
    expect(o.y).toBeCloseTo(1, 2);
  });

  it("never passes the clamp, however far the head goes", () => {
    const d = createDepth();
    let o = { x: 0, y: 0 };
    for (let t = 0; t <= 5000; t += 50) o = d.update(t, { x: 9, y: -9 }, true);
    expect(o.x).toBeCloseTo(-DEPTH.maxCm, 5);
    expect(o.y).toBeCloseTo(DEPTH.maxCm, 5);
  });

  it("smooths: one tau in, about 63% of the way", () => {
    const d = createDepth();
    d.update(0, { x: 0, y: 0 }, true);
    const o = d.update(DEPTH.tauMs, { x: -0.2, y: 0 }, true); // goal +2 cm
    expect(o.x).toBeCloseTo(2 * (1 - Math.exp(-1)), 5);
  });

  it("eases back to centre, not a snap, when disabled or when there is no offset", () => {
    const d = createDepth();
    let o = { x: 0, y: 0 };
    for (let t = 0; t <= 2000; t += 50) o = d.update(t, { x: -0.2, y: 0 }, true);
    const before = o.x;
    o = d.update(2050, { x: -0.2, y: 0 }, false);
    expect(o.x).toBeGreaterThan(0);
    expect(o.x).toBeLessThan(before);
    for (let t = 2100; t <= 6000; t += 50) o = d.update(t, null, true);
    expect(o.x).toBeCloseTo(0, 3);
  });

  it("ignores bad input and a clock that stands still or runs backwards", () => {
    const d = createDepth();
    d.update(100, { x: 0, y: 0 }, true);
    const a = d.update(200, { x: -0.2, y: 0 }, true);
    expect(d.update(200, { x: -0.2, y: 0 }, true)).toEqual(a);
    expect(d.update(150, { x: -0.2, y: 0 }, true)).toEqual(a);
    expect(d.update(300, { x: NaN, y: Infinity }, true).x).toBeLessThan(a.x);
  });

  it("the backdrop moves the same way but less far, and is off when depth is off", () => {
    expect(backdropOffset({ x: 2, y: -1 })).toEqual({ x: 2 * DEPTH.backdropScale, y: -DEPTH.backdropScale });
    expect(DEPTH.backdropScale).toBeLessThan(1);
    const f = resolveFeatures({
      killSwitch: false, consent: "respond", cameraAvailable: true, keepItSimple: false,
      reducedMotion: true, device: "desktop", tabHidden: false, calibration: "full",
    });
    expect(f.on.depth).toBe(false); // reduced motion (EC-23.12)
  });
});

describe("placed voices (FR-23.18)", () => {
  const tiles: Record<string, Rect> = {
    a: { x: 0, y: 0, w: 400, h: 225 },
    b: { x: 400, y: 0, w: 400, h: 225 },
    c: { x: 800, y: 0, w: 400, h: 225 },
  };

  it("puts each voice on the side its tile is on, limited to the cap", () => {
    const p = panFor(tiles, win);
    expect(p.a).toBeLessThan(0);
    expect(p.b).toBe(0);
    expect(p.c).toBeGreaterThan(0);
    for (const v of Object.values(p)) expect(Math.abs(v)).toBeLessThanOrEqual(PLACED_VOICES.maxPan);
  });

  it("follows the tiles when they swap (EC-23.9)", () => {
    const swapped = { a: tiles.c, b: tiles.b, c: tiles.a };
    const p = panFor(swapped, win);
    expect(p.a).toBeGreaterThan(0);
    expect(p.c).toBeLessThan(0);
  });

  it("is flat when off, and safe on a degenerate window", () => {
    expect(panFor(tiles, win, false)).toEqual({ a: 0, b: 0, c: 0 });
    expect(panFor(tiles, { x: 0, y: 0, w: 0, h: 0 })).toEqual({ a: 0, b: 0, c: 0 });
    expect(horizontalPosition({ x: 5000, y: 0, w: 10, h: 10 }, win)).toBe(1);
  });
});

describe("presence questionnaire and study flag (FR-23.21)", () => {
  const all = (v: number) => Object.fromEntries(ITEMS.map((i) => [i.id, v]));

  it("scores the mean of the items on the 1 to 7 scale", () => {
    expect(score(all(7))?.score).toBe(7);
    expect(score({ ...all(4), aware: 7, real: 1 })?.score).toBeCloseTo((7 + 1 + 4 * 3) / 5, 10);
  });

  it("refuses a partial, unknown or off-scale questionnaire rather than guessing", () => {
    const { aware: _a, ...partial } = all(5);
    expect(score(partial)).toBeNull();
    expect(score({ ...all(5), extra: 3 })).toBeNull();
    expect(score({ ...all(5), aware: 8 })).toBeNull();
    expect(score({ ...all(5), aware: 0 })).toBeNull();
    expect(score({ ...all(5), aware: 4.5 })).toBeNull();
  });

  it("the paired difference is on minus off, and null if either cannot be scored", () => {
    expect(pairedDifference(all(6), all(4))).toBe(2);
    expect(pairedDifference(all(6), { aware: 1 })).toBeNull();
  });

  it("counterbalances the order, and the off session is the room without M23", () => {
    expect(conditionOrder(0)).toEqual(["layer_on", "layer_off"]);
    expect(conditionOrder(1)).toEqual(["layer_off", "layer_on"]);
    expect(() => conditionOrder(-1)).toThrow(RangeError);
    expect(killSwitchFor("layer_off")).toBe(true);
    const off = resolveFeatures({
      killSwitch: killSwitchFor("layer_off"), consent: "respond", cameraAvailable: true, keepItSimple: false,
      reducedMotion: false, device: "desktop", tabHidden: false, calibration: "full",
    });
    expect(Object.values(off.on).some(Boolean)).toBe(false);
  });
});
