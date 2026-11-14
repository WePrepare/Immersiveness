import { describe, expect, it } from "vitest";

import { classify, createEstimator, ESTIMATOR } from "../estimator";
import type { Layout, PresenceFrame } from "../types";

const layout: Layout = {
  window: { x: 0, y: 0, w: 1000, h: 600 },
  self: { x: 800, y: 450, w: 180, h: 130 },
  workspace: { x: 20, y: 300, w: 500, h: 280 },
  panelists: {
    a: { x: 20, y: 20, w: 200, h: 150 },
    b: { x: 300, y: 20, w: 200, h: 150 },
  },
};

const frame = (t: number, over: Partial<PresenceFrame> = {}): PresenceFrame => ({
  t, facePresent: true, faceCount: 1, headYawDeg: 0, headPitchDeg: 0, headRollDeg: 0,
  headOffset: { x: 0, y: 0, z: 0 }, eyeDir: null, quality: { ok: true }, ...over,
});

describe("classify (spec 6.2)", () => {
  it("a point inside a panelist tile is that panelist, and the tile is grown by 15%", () => {
    expect(classify({ x: 100, y: 80 }, layout)).toEqual({ kind: "panelist", id: "a" });
    // 10% of the width left of tile b: outside the tile, inside the grown one.
    expect(classify({ x: 300 - 20, y: 80 }, layout)).toEqual({ kind: "panelist", id: "b" });
    expect(classify({ x: 300 - 40, y: 80 }, layout).kind).toBe("unknown");   // beyond 15%
  });

  it("own tile, workspace, and outside the window", () => {
    expect(classify({ x: 880, y: 500 }, layout)).toEqual({ kind: "self" });
    expect(classify({ x: 200, y: 400 }, layout)).toEqual({ kind: "workspace" });
    expect(classify({ x: -50, y: 100 }, layout)).toEqual({ kind: "offscreen" });
    expect(classify({ x: 600, y: 250 }, layout).kind).toBe("unknown");       // the gap between tiles is no target
  });
});

describe("estimator", () => {
  const point = (p: { x: number; y: number } | null) => () => p;

  it("a saccade shorter than 250 ms is not an event", () => {
    let p: { x: number; y: number } | null = { x: 100, y: 80 };
    const est = createEstimator({ map: () => p });
    const states = [];
    for (let t = 0; t <= 600; t += 50) {
      if (t === 300) p = { x: 340, y: 80 };       // glance at b
      if (t === 450) p = { x: 100, y: 80 };       // back to a after 150 ms
      states.push(est.update(frame(t), layout, "full", false));
    }
    expect(states.at(-1)!.target).toEqual({ kind: "panelist", id: "a" });
    expect(states.filter((s) => s.target.kind === "panelist" && s.target.id === "b")).toHaveLength(0);
  });

  it("a new target commits after it has held 250 ms, and counts its hold from when it began", () => {
    let p = { x: 100, y: 80 };
    const est = createEstimator({ map: () => p });
    for (let t = 0; t <= 400; t += 50) est.update(frame(t), layout, "full", false);
    p = { x: 340, y: 80 };
    const log: Record<number, ReturnType<typeof est.update>> = {};
    for (let t = 450; t <= 1000; t += 50) log[t] = est.update(frame(t), layout, "full", false);
    expect(log[650].target).toEqual({ kind: "panelist", id: "a" });                // 200 ms in: still a
    expect(log[700].target).toEqual({ kind: "panelist", id: "b" });                // 250 ms in: b
    expect(log[1000].targetSinceMs).toBe(550);                                      // held since t=450
  });

  it("quality failure is unknown at once, with no confidence", () => {
    const est = createEstimator({ map: point({ x: 100, y: 80 }) });
    for (let t = 0; t <= 500; t += 50) est.update(frame(t), layout, "full", false);
    const s = est.update(frame(550, { quality: { ok: false, reason: "lighting" } }), layout, "full", false);
    expect(s.target.kind).toBe("unknown");
    expect(s.confidence).toBe(0);
  });

  it("no face for under 1 s keeps the target; at 1 s it is away, counted from the last face", () => {
    const est = createEstimator({ map: point({ x: 100, y: 80 }) });
    for (let t = 0; t <= 500; t += 50) est.update(frame(t), layout, "full", false);
    expect(est.update(frame(1000, { facePresent: false }), layout, "full", false).target.kind).toBe("panelist");
    const away = est.update(frame(1500, { facePresent: false }), layout, "full", false);
    expect(away.target.kind).toBe("away");
    expect(away.targetSinceMs).toBe(1000);                                          // absent since the face at t=500
    expect(away.confidence).toBe(1);
  });

  it("head_only yields only onscreen and offscreen, never a panelist (spec 6.2)", () => {
    const est = createEstimator({ map: point({ x: 100, y: 80 }) });                 // a mapper is ignored here
    const kinds = new Set<string>();
    for (let t = 0; t <= 2000; t += 50) {
      const yaw = t > 1000 ? 50 : 5;
      kinds.add(est.update(frame(t, { headYawDeg: yaw }), layout, "head_only", false).target.kind);
    }
    expect([...kinds].sort()).toEqual(["offscreen", "onscreen", "unknown"]);          // unknown only before the first commit
    expect(ESTIMATOR.headOnlyYawDeg).toBe(35);
  });

  it("with no calibration nothing is read from the face", () => {
    const est = createEstimator({ map: point({ x: 100, y: 80 }) });
    let last;
    for (let t = 0; t <= 1000; t += 50) last = est.update(frame(t), layout, "none", false);
    expect(last!.target.kind).toBe("unknown");
  });

  it("is replayable: the same frames give the same states", () => {
    const run = () => {
      const est = createEstimator({ map: point({ x: 340, y: 80 }) });
      return Array.from({ length: 20 }, (_, i) => est.update(frame(i * 50), layout, "full", true));
    };
    expect(run()).toEqual(run());
  });
});
