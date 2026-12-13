import type { Rect } from "./types";

/**
 * Head-coupled depth (spec 6.8, FR-23.17). The view into the room shifts a little, opposite to the student's head, so
 * a head has parallax against the office behind it. Pure and clock-injected: the caller passes the time.
 *
 * It reads only where the head is, never what the student does with their eyes, and it is off whenever the sensor, the
 * ladder or reduced motion say so (`resolveFeatures().on.depth`). Off, the view eases back to centre rather than snapping.
 * All numbers are [chosen].
 */
export const DEPTH = {
  /** Largest shift of the heads' camera, in centimetres, on either axis. */
  maxCm: 3,
  /** Centimetres of shift per unit of normalised head offset, before the clamp. */
  gainCm: 10,
  /** Time constant of the smoothing. */
  tauMs: 150,
  /** The office backdrop moves less than the heads, which is what makes the parallax. */
  backdropScale: 0.4,
} as const;

export interface DepthOffset {
  x: number;
  y: number;
}

export interface Depth {
  /**
   * The smoothed, clamped shift in centimetres. `offset` is the sensor's `headOffset` (x, y), or null when there is no
   * trustworthy one (gated out, away, sensor off); `enabled` is the feature decision. Either one missing eases to centre.
   */
  update(t: number, offset: DepthOffset | null, enabled: boolean): DepthOffset;
  reset(): void;
}

const clamp = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));
const finite = (o: DepthOffset | null): o is DepthOffset => !!o && Number.isFinite(o.x) && Number.isFinite(o.y);

export function createDepth(): Depth {
  let x = 0;
  let y = 0;
  let last: number | null = null;

  return {
    update(t, offset, enabled) {
      // Opposite to the student's movement, so leaning right shows a little more of the room's left.
      const goalX = enabled && finite(offset) ? clamp(-offset.x * DEPTH.gainCm, DEPTH.maxCm) : 0;
      const goalY = enabled && finite(offset) ? clamp(-offset.y * DEPTH.gainCm, DEPTH.maxCm) : 0;
      // A repeated or backward timestamp moves nothing: smoothing never runs backwards.
      const dt = last === null ? 0 : Math.max(0, t - last);
      if (last === null || t > last) last = t;
      const a = 1 - Math.exp(-dt / DEPTH.tauMs);
      x += (goalX - x) * a;
      y += (goalY - y) * a;
      return { x: x + 0, y: y + 0 };
    },
    reset() {
      x = 0;
      y = 0;
      last = null;
    },
  };
}

/** The office backdrop's shift for a given heads shift: the same direction, less far. */
export function backdropOffset(d: DepthOffset): DepthOffset {
  return { x: d.x * DEPTH.backdropScale + 0, y: d.y * DEPTH.backdropScale + 0 };
}

/** Where a tile's horizontal centre sits across the window, -1 (left edge) to 1 (right edge). Used by placed voices. */
export function horizontalPosition(tile: Rect, window: Rect): number {
  if (window.w <= 0 || tile.w < 0) return 0;
  const centre = tile.x + tile.w / 2;
  return clamp(((centre - window.x) / window.w) * 2 - 1, 1) + 0;
}
