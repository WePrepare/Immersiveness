import { horizontalPosition } from "./depth";
import type { Rect } from "./types";

/**
 * Placed voices (spec 6.8, FR-23.18): each interviewer's voice comes from the side of the screen their tile is on. This
 * computes the stereo pan for each panelist, -1 (left) to 1 (right), for a panner node in `@ai/core`'s voice path.
 *
 * It needs no camera and no consent, only the live tile rectangles, which the room re-reads every frame so a swap of
 * tiles moves the voices with them (EC-23.9). Limited to +/-0.4 [chosen] so it reads on laptop speakers and is not
 * lopsided on headphones.
 */
export const PLACED_VOICES = {
  maxPan: 0.4,
} as const;

export function panFor(tiles: Record<string, Rect>, window: Rect, enabled = true): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, tile] of Object.entries(tiles)) {
    if (!enabled) {
      out[id] = 0;
      continue;
    }
    const p = horizontalPosition(tile, window) * PLACED_VOICES.maxPan;
    out[id] = Math.max(-PLACED_VOICES.maxPan, Math.min(PLACED_VOICES.maxPan, p)) + 0;
  }
  return out;
}
