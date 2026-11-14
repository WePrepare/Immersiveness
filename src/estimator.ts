import type { AttentionTarget, Layout, PresenceFrame, PresenceState, Rect } from "./types";

/** Spec 6.2. Every number is [chosen]: a starting value to tune, not a measurement. */
export const ESTIMATOR = {
  panelistGrow: 0.15,
  holdMs: 250,
  awayAfterMs: 1000,
  headOnlyYawDeg: 35,
  headOnlyPitchDeg: 25,
} as const;

export interface GazePoint {
  x: number;
  y: number;
}

/** Turns a frame into a screen point. Calibration (build day 5) supplies the real one; the estimator only classifies. */
export type GazeMapper = (frame: PresenceFrame) => GazePoint | null;

export type Calibration = PresenceState["calibration"];

const inside = (r: Rect, p: GazePoint) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

const grow = (r: Rect, by: number): Rect => ({
  x: r.x - r.w * by,
  y: r.y - r.h * by,
  w: r.w * (1 + 2 * by),
  h: r.h * (1 + 2 * by),
});

const centreDistance = (r: Rect, p: GazePoint) => Math.hypot(r.x + r.w / 2 - p.x, r.y + r.h / 2 - p.y);

/**
 * The point is an intermediate: it is classified at once and never kept (spec 6.2).
 * A point inside the window but in no region is `unknown`; the gap between tiles is not a target.
 */
export function classify(point: GazePoint, layout: Layout): AttentionTarget {
  const hits = Object.entries(layout.panelists)
    .filter(([, r]) => inside(grow(r, ESTIMATOR.panelistGrow), point))
    .sort(([, a], [, b]) => centreDistance(a, point) - centreDistance(b, point));
  if (hits.length > 0) return { kind: "panelist", id: hits[0][0] };
  if (inside(layout.self, point)) return { kind: "self" };
  if (inside(layout.workspace, point)) return { kind: "workspace" };
  if (!inside(layout.window, point)) return { kind: "offscreen" };
  return { kind: "unknown" };
}

export function sameTarget(a: AttentionTarget, b: AttentionTarget): boolean {
  return a.kind === b.kind && (a.kind !== "panelist" || (b.kind === "panelist" && a.id === b.id));
}

export interface EstimatorOptions {
  map?: GazeMapper;
}

/**
 * Frames in, one smoothed `PresenceState` out. Time comes only from `frame.t`, so it is replayable.
 * A new target is committed only after it has held 250 ms, so a saccade across a tile is not an event.
 */
export function createEstimator(options: EstimatorOptions = {}) {
  let committed: AttentionTarget = { kind: "unknown" };
  let since: number | null = null;
  let candidate: { target: AttentionTarget; since: number } | null = null;
  let lastFaceT: number | null = null;

  return {
    update(frame: PresenceFrame, layout: Layout, calibration: Calibration, speaking: boolean): PresenceState {
      const t = frame.t;
      if (since === null) since = t;

      let raw: AttentionTarget;
      let immediate = false;
      if (!frame.quality.ok) {
        raw = { kind: "unknown" };
        immediate = true;
      } else if (!frame.facePresent) {
        if (lastFaceT !== null && t - lastFaceT >= ESTIMATOR.awayAfterMs) {
          raw = { kind: "away" };
          immediate = true;
        } else {
          raw = committed; // a blink or a turned head is not an absence yet
        }
      } else {
        lastFaceT = t;
        if (calibration === "none") {
          raw = { kind: "unknown" };
        } else if (calibration === "head_only") {
          const off =
            Math.abs(frame.headYawDeg) > ESTIMATOR.headOnlyYawDeg ||
            Math.abs(frame.headPitchDeg) > ESTIMATOR.headOnlyPitchDeg;
          raw = { kind: off ? "offscreen" : "onscreen" };
        } else {
          const p = options.map?.(frame) ?? null;
          raw = p ? classify(p, layout) : { kind: "unknown" };
        }
      }

      if (sameTarget(raw, committed)) {
        candidate = null;
      } else if (immediate) {
        committed = raw;
        since = raw.kind === "away" ? (lastFaceT ?? t) : t; // an absence began when the face was last seen
        candidate = null;
      } else {
        if (!candidate || !sameTarget(candidate.target, raw)) candidate = { target: raw, since: t };
        if (t - candidate.since >= ESTIMATOR.holdMs) {
          committed = raw;
          since = candidate.since;
          candidate = null;
        }
      }

      const held = t - (since ?? t);
      const confidence =
        committed.kind === "unknown" ? 0 : committed.kind === "away" ? 1 : calibration === "full" ? Math.min(1, 0.5 + held / 2000) : 0.5;
      return { target: committed, targetSinceMs: held, confidence, calibration, speaking };
    },
  };
}
