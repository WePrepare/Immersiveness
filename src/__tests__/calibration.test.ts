import { describe, expect, it } from "vitest";

import { CALIBRATION, cornerTargets, createCalibrator, gazeFeature, middleFeature } from "../calibration";
import { classify, createEstimator } from "../estimator";
import type { GazePoint } from "../estimator";
import type { Layout, PresenceFrame, Rect } from "../types";

/**
 * A simulated person: gaze angle is a known linear function of the screen point, split between head and iris, plus
 * seeded noise. This tests the calibration PIPELINE against known geometry. It says nothing about real eyes, whose
 * accuracy is the region-accuracy run on real people (build day 11).
 */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function person(seed = 1, noiseDeg = 0.8, drift = { x: 0, y: 0 }) {
  const r = rng(seed);
  const noise = () => (r() + r() + r() - 1.5) * noiseDeg * 1.4;      // roughly normal, sd about noiseDeg
  return {
    drift,
    frame(t: number, at: GazePoint): PresenceFrame {
      const gx = ((at.x - 500) / 1000) * 40 + drift.x + noise();
      const gy = ((at.y - 300) / 600) * 25 + drift.y + noise();
      return {
        t, facePresent: true, faceCount: 1, headYawDeg: 0.6 * gx, headPitchDeg: 0.6 * gy, headRollDeg: 0,
        headOffset: { x: 0, y: 0, z: 0 }, eyeDir: { x: (0.4 * gx) / CALIBRATION.eyeGainDeg, y: (0.4 * gy) / CALIBRATION.eyeGainDeg },
        quality: { ok: true },
      };
    },
    /** `ms` of frames at 15 fps looking at `at`. */
    look(at: GazePoint, ms = 3000, t0 = 0): PresenceFrame[] {
      const n = Math.round(ms / 66);
      return Array.from({ length: n }, (_, i) => this.frame(t0 + i * 66, at));
    },
  };
}

const win: Rect = { x: 0, y: 0, w: 1000, h: 600 };
const tile = (x: number, y: number): Rect => ({ x, y, w: 200, h: 150 });
const centre = (r: Rect): GazePoint => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

const grid: Layout = {
  window: win, self: { x: 800, y: 450, w: 180, h: 130 }, workspace: { x: 20, y: 440, w: 500, h: 140 },
  panelists: { a: tile(60, 40), b: tile(540, 40), c: tile(60, 240), d: tile(540, 240) },
};
const column: Layout = {
  ...grid, panelists: { a: tile(60, 20), b: tile(60, 200), c: tile(60, 380) },
};

function greetings(layout: Layout, p = person(), ids = Object.keys(layout.panelists)) {
  const cal = createCalibrator();
  for (const id of ids) cal.addPoint("greeting", centre(layout.panelists[id]), p.look(centre(layout.panelists[id])));
  return cal;
}

describe("gaze feature and the middle of a greeting", () => {
  it("is null for a frame that cannot be trusted", () => {
    const p = person();
    const ok = p.frame(0, { x: 500, y: 300 });
    expect(gazeFeature(ok)).not.toBeNull();
    expect(gazeFeature({ ...ok, facePresent: false })).toBeNull();
    expect(gazeFeature({ ...ok, quality: { ok: false, reason: "lighting" } })).toBeNull();
    expect(gazeFeature({ ...ok, eyeDir: null })).toBeNull();
  });

  it("uses the middle of the greeting, so the glance toward the speaker and back is ignored", () => {
    const p = person(2, 0.1);
    const target = { x: 160, y: 115 };
    const stray = { x: 900, y: 500 };
    const frames = [...p.look(stray, 700, 0), ...p.look(target, 1600, 700), ...p.look(stray, 700, 2300)];
    const clean = middleFeature(p.look(target, 3000));
    const got = middleFeature(frames)!;
    expect(Math.hypot(got[0] - clean![0], got[1] - clean![1])).toBeLessThan(0.8);
  });

  it("needs enough usable frames", () => {
    expect(middleFeature([])).toBeNull();
    expect(middleFeature(person().look({ x: 100, y: 100 }, 300))).toBeNull();
  });
});

describe("implicit calibration (spec 6.3)", () => {
  it("nothing is calibrated before any point, and a mapper then returns null instead of guessing", () => {
    const cal = createCalibrator();
    expect(cal.status().calibration).toBe("none");
    expect(cal.mapper()(person().frame(0, { x: 500, y: 300 }))).toBeNull();
  });

  it("four panelists in a grid reach full calibration and tell one tile from another", () => {
    const cal = greetings(grid);
    const s = cal.fit(win);
    expect(s).toMatchObject({ calibration: "full", points: 4 });
    expect(s.residual).toBeLessThan(CALIBRATION.maxResidual);

    const viewer = person(99, 0.8);                         // a fresh pass, new noise
    const map = cal.mapper();
    let right = 0, total = 0;
    for (const [id, r] of Object.entries(grid.panelists)) {
      for (let i = 0; i < 60; i++) {
        const jitter = { x: centre(r).x + (i % 7 - 3) * 14, y: centre(r).y + (i % 5 - 2) * 12 };   // looking about within the tile
        const p = map(viewer.frame(i * 66, jitter));
        total++;
        const got = p ? classify(p, grid) : null;
        if (got?.kind === "panelist" && got.id === id) right++;
      }
    }
    expect(right / total).toBeGreaterThanOrEqual(0.85);     // AC-23.6's target, on a simulated person
  });

  it("exactly three non-collinear panelists are enough for the fit", () => {
    const s = greetings(grid, person(), ["a", "b", "c"]).fit(win);
    expect(s).toMatchObject({ calibration: "full", points: 3 });
    expect(s.residual).toBeUndefined();                       // three points fit exactly: no error to read
  });

  it("a column of panelists is collinear: head_only, until the student's own tile and the question add points", () => {
    const p = person();
    const cal = greetings(column, p);
    expect(cal.fit(win)).toMatchObject({ calibration: "head_only", reason: "collinear_targets" });
    cal.addPoint("self", centre(column.self), p.look(centre(column.self)));
    cal.addPoint("question", { x: 600, y: 100 }, p.look({ x: 600, y: 100 }));
    expect(cal.fit(win)).toMatchObject({ calibration: "full", points: 5 });
  });

  it("fewer than three usable points is head_only, naming why", () => {
    const cal = greetings(grid, person(), ["a", "b"]);
    expect(cal.fit(win)).toMatchObject({ calibration: "head_only", reason: "too_few_points", points: 2 });
    expect(cal.mapper()(person().frame(0, { x: 100, y: 100 }))).toBeNull();
  });

  it("a student who stared at one spot through every greeting gives no usable map", () => {
    const p = person(3, 0.05);
    const cal = createCalibrator();
    for (const id of Object.keys(grid.panelists)) cal.addPoint("greeting", centre(grid.panelists[id]), p.look({ x: 500, y: 300 }));
    expect(cal.fit(win)).toMatchObject({ calibration: "head_only", reason: "degenerate_features" });
  });

  it("one greeting where the student was looking somewhere else makes the fit too poor to trust", () => {
    const p = person();
    const cal = createCalibrator();
    for (const [id, r] of Object.entries(grid.panelists)) {
      const at = id === "d" ? { x: 100, y: 500 } : centre(r);          // looked away during d's greeting
      cal.addPoint("greeting", centre(r), p.look(at));
    }
    cal.addPoint("self", centre(grid.self), p.look(centre(grid.self)));
    expect(cal.fit(win)).toMatchObject({ calibration: "head_only", reason: "high_residual" });
  });

  it("a one-interviewer session uses the four-corner camera check", () => {
    const p = person();
    const cal = createCalibrator();
    for (const c of cornerTargets(win)) cal.addPoint("corner", c, p.look(c, 2000));
    expect(cal.fit(win)).toMatchObject({ calibration: "full", points: 4 });
    expect(cornerTargets(win)).toHaveLength(4);
  });

  it("a point whose frames were unusable is refused, and counted as missing", () => {
    const cal = createCalibrator();
    expect(cal.addPoint("greeting", { x: 100, y: 100 }, person().look({ x: 100, y: 100 }, 200))).toBe(false);
    expect(cal.status().points).toBe(0);
  });

  it("is deterministic", () => {
    const run = () => greetings(grid, person(7)).fit(win);
    expect(run()).toEqual(run());
  });
});

describe("refining the map during the session", () => {
  const drifted = () => person(5, 0.4, { x: 3, y: 0 });             // the student shifts in their seat: +3 degrees

  it("pulls a drifted map back toward the speaking tile", () => {
    const cal = greetings(grid, person(4, 0.4));
    cal.fit(win);
    const d = drifted();
    const target = centre(grid.panelists.b);
    const err = () => {
      const p = cal.mapper()(d.frame(0, target))!;
      return Math.hypot(p.x - target.x, p.y - target.y);
    };
    const before = err();
    for (let i = 0; i < 80; i++) cal.refine(d.frame(i * 66, target), grid.panelists.b);
    expect(before).toBeGreaterThan(40);
    expect(err()).toBeLessThan(before * 0.5);
  });

  it("does nothing without the strong prior: a gaze far from the speaking tile never moves the map", () => {
    const cal = greetings(grid, person(4, 0.4));
    cal.fit(win);
    const d = person(6, 0.4);
    const probe = d.frame(0, centre(grid.panelists.a));
    const before = cal.mapper()(probe)!;
    expect(cal.refine(d.frame(0, centre(grid.panelists.d)), grid.panelists.a)).toBe(false);
    expect(cal.mapper()(probe)).toEqual(before);
  });

  it("does nothing before there is a map", () => {
    const cal = createCalibrator();
    expect(cal.refine(person().frame(0, { x: 100, y: 100 }), grid.panelists.a)).toBe(false);
  });
});

describe("with the estimator", () => {
  it("a calibrated mapper turns a held look at a tile into that panelist after the 250 ms hold", () => {
    const cal = greetings(grid);
    cal.fit(win);
    const est = createEstimator({ map: cal.mapper() });
    const viewer = person(42, 0.5);
    let last;
    for (let t = 0; t <= 1000; t += 66) last = est.update(viewer.frame(t, centre(grid.panelists.c)), grid, "full", false);
    expect(last!.target).toEqual({ kind: "panelist", id: "c" });
  });

  it("with no calibration the same frames name nobody", () => {
    const est = createEstimator({ map: createCalibrator().mapper() });
    const viewer = person(42, 0.5);
    let last;
    for (let t = 0; t <= 1000; t += 66) last = est.update(viewer.frame(t, centre(grid.panelists.c)), grid, "full", false);
    expect(last!.target.kind).toBe("unknown");
  });
});
