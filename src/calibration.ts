import type { Calibration, GazeMapper, GazePoint } from "./estimator";
import type { PresenceFrame, Rect } from "./types";

/**
 * Calibration without a calibration screen (spec 6.3, FR-23.4).
 *
 * During each panelist's greeting the speaking tile is the only thing moving, so the student is probably looking at it.
 * The middle of each greeting gives one (feature, screen point) pair; an affine map is fitted from those. Every number
 * is [chosen]: a starting value for the region-accuracy run on real people (build day 11), not a measurement.
 *
 * The feature is one gaze-angle estimate per axis: head pose plus iris offset scaled by `eyeGainDeg`. The affine fit
 * absorbs sign and scale, so only the head-to-eye ratio is assumed. That ratio is the first thing real data must tune.
 */
export const CALIBRATION = {
  eyeGainDeg: 30,
  middleFraction: 0.5,
  minFrames: 5,
  minPoints: 3,
  collinearArea: 0.02,
  minSpreadDeg: 1.5,
  maxResidual: 0.15,
  refineRate: 0.05,
  refineGrow: 0.15,
  cornerInset: 0.1,
} as const;

export type CalibrationSource = "greeting" | "self" | "question" | "corner";

export type CalibrationReason = "too_few_points" | "collinear_targets" | "degenerate_features" | "high_residual";

export interface CalibrationStatus {
  calibration: Calibration;
  reason?: CalibrationReason;
  points: number;
  /** Leave-one-out error as a fraction of window width. Only defined with four or more points: three fit exactly. */
  residual?: number;
}

type Feature = [number, number];
interface Sample {
  f: Feature;
  target: GazePoint;
  source: CalibrationSource;
}
/** screen = M * feature + c, one row per axis. */
interface Affine {
  x: [number, number, number];
  y: [number, number, number];
}

/** One gaze-angle estimate, or null when the frame cannot be trusted (no face, gated, or no iris reading). */
export function gazeFeature(f: PresenceFrame): Feature | null {
  if (!f.facePresent || !f.quality.ok || f.faceCount < 1 || !f.eyeDir) return null;
  return [f.headYawDeg + f.eyeDir.x * CALIBRATION.eyeGainDeg, f.headPitchDeg + f.eyeDir.y * CALIBRATION.eyeGainDeg];
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The median feature over the middle of a stretch of frames, so the glance toward the speaker and back is ignored. */
export function middleFeature(frames: PresenceFrame[]): Feature | null {
  if (frames.length === 0) return null;
  const t0 = frames[0].t;
  const t1 = frames[frames.length - 1].t;
  const pad = ((1 - CALIBRATION.middleFraction) / 2) * (t1 - t0);
  const kept = frames.filter((f) => f.t >= t0 + pad && f.t <= t1 - pad).map(gazeFeature).filter((x): x is Feature => !!x);
  if (kept.length < CALIBRATION.minFrames) return null;
  return [median(kept.map((k) => k[0])), median(kept.map((k) => k[1]))];
}

/** The four-corner "camera check" used when there is no panel greeting to learn from (spec 6.3). */
export function cornerTargets(window: Rect): GazePoint[] {
  const i = CALIBRATION.cornerInset;
  const left = window.x + window.w * i;
  const right = window.x + window.w * (1 - i);
  const top = window.y + window.h * i;
  const bottom = window.y + window.h * (1 - i);
  return [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
}

function solve3(a: number[][], b: number[]): [number, number, number] | null {
  const m = a.map((row, i) => [...row, b[i]]);
  const scale = Math.max(...m.flat().map(Math.abs), 1);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-9 * scale) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const k = m[r][c] / m[c][c];
      for (let j = c; j < 4; j++) m[r][j] -= k * m[c][j];
    }
  }
  return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]];
}

function fit(samples: Sample[]): Affine | null {
  const n = samples.length;
  let sxx = 0, sxy = 0, sx = 0, syy = 0, sy = 0;
  for (const { f } of samples) {
    sxx += f[0] * f[0]; sxy += f[0] * f[1]; sx += f[0]; syy += f[1] * f[1]; sy += f[1];
  }
  const normal = [[sxx, sxy, sx], [sxy, syy, sy], [sx, sy, n]];
  const axis = (pick: (t: GazePoint) => number) =>
    solve3(normal, [
      samples.reduce((s, p) => s + p.f[0] * pick(p.target), 0),
      samples.reduce((s, p) => s + p.f[1] * pick(p.target), 0),
      samples.reduce((s, p) => s + pick(p.target), 0),
    ]);
  const x = axis((t) => t.x);
  const y = axis((t) => t.y);
  return x && y ? { x, y } : null;
}

const apply = (m: Affine, f: Feature): GazePoint => ({
  x: m.x[0] * f[0] + m.x[1] * f[1] + m.x[2],
  y: m.y[0] * f[0] + m.y[1] * f[1] + m.y[2],
});

/** Largest triangle among the targets, as a fraction of the window: near zero means the targets sit in a line. */
function maxTriangleArea(points: GazePoint[], window: Rect): number {
  let best = 0;
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      for (let k = j + 1; k < points.length; k++) {
        const a = points[i], b = points[j], c = points[k];
        best = Math.max(best, Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2);
      }
  return best / (window.w * window.h);
}

const spread = (fs: Feature[]) => {
  let best = 0;
  for (let i = 0; i < fs.length; i++)
    for (let j = i + 1; j < fs.length; j++) best = Math.max(best, Math.hypot(fs[i][0] - fs[j][0], fs[i][1] - fs[j][1]));
  return best;
};

export function createCalibrator() {
  let samples: Sample[] = [];
  let model: Affine | null = null;
  let status: CalibrationStatus = { calibration: "none", points: 0 };

  return {
    /** Add the median over a stretch of frames as one point. Returns false when the frames were not usable. */
    addPoint(source: CalibrationSource, target: GazePoint, frames: PresenceFrame[]): boolean {
      const f = middleFeature(frames);
      if (!f) return false;
      samples.push({ f, target, source });
      return true;
    },

    /** Try the fit. Anything short of a clean one is `head_only`: per-panelist behaviour falls back to its defaults. */
    fit(window: Rect): CalibrationStatus {
      model = null;
      const points = samples.length;
      const fail = (reason: CalibrationReason, residual?: number): CalibrationStatus =>
        (status = { calibration: points === 0 ? "none" : "head_only", reason, points, residual });
      if (points < CALIBRATION.minPoints) return fail("too_few_points");
      if (maxTriangleArea(samples.map((s) => s.target), window) < CALIBRATION.collinearArea) return fail("collinear_targets");
      if (spread(samples.map((s) => s.f)) < CALIBRATION.minSpreadDeg) return fail("degenerate_features");
      const all = fit(samples);
      if (!all) return fail("degenerate_features");

      let residual: number | undefined;
      if (points >= 4) {
        const errs: number[] = [];
        for (let i = 0; i < points; i++) {
          const rest = samples.filter((_, j) => j !== i);
          const m = fit(rest);
          if (!m) continue;
          const p = apply(m, samples[i].f);
          errs.push(Math.hypot(p.x - samples[i].target.x, p.y - samples[i].target.y));
        }
        if (errs.length) {
          residual = Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length) / window.w;
          if (residual > CALIBRATION.maxResidual) return fail("high_residual", residual);
        }
      }
      model = all;
      return (status = { calibration: "full", points, residual });
    },

    status: () => status,

    /** The mapper the estimator takes. Null until a fit succeeds, so an uncalibrated head is never guessed at. */
    mapper(): GazeMapper {
      return (frame) => {
        const f = model ? gazeFeature(frame) : null;
        return model && f ? apply(model, f) : null;
      };
    },

    /**
     * Keep the map honest during the session (spec 6.3): when a panelist starts speaking and the gaze lands inside its
     * grown tile, nudge the offset toward the tile's centre. Translation only, and only with that strong prior, so a
     * wandering gaze cannot drag the map away.
     */
    refine(frame: PresenceFrame, tile: Rect): boolean {
      const f = model ? gazeFeature(frame) : null;
      if (!model || !f) return false;
      const p = apply(model, f);
      const g = CALIBRATION.refineGrow;
      const inside = p.x >= tile.x - tile.w * g && p.x <= tile.x + tile.w * (1 + g) &&
        p.y >= tile.y - tile.h * g && p.y <= tile.y + tile.h * (1 + g);
      if (!inside) return false;
      model.x[2] += CALIBRATION.refineRate * (tile.x + tile.w / 2 - p.x);
      model.y[2] += CALIBRATION.refineRate * (tile.y + tile.h / 2 - p.y);
      return true;
    },

    reset() {
      samples = [];
      model = null;
      status = { calibration: "none", points: 0 };
    },
  };
}
