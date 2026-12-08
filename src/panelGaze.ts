/**
 * Panel gaze from room state alone (spec 6.5): no camera, no consent. The director says whom each head looks at; this
 * turns that into a direction on screen, from the live tile rectangles, for Core's `TalkingHead` `gaze` prop.
 */
import { createDirector } from "./director";
import type { DirectorDeps } from "./director";
import type { Rect, RoomSnapshot } from "./types";

/** -1 to 1: `x` toward the screen's right, `y` downward. The same shape as Core's `Gaze`. */
export interface GazeDirection {
  x: number;
  y: number;
}

const unit = (v: number) => Math.max(-1, Math.min(1, v));

export function createPanelGaze(deps: Pick<DirectorDeps, "now" | "random">) {
  const director = createDirector(deps);
  return {
    /**
     * Where `id` looks right now, or null to face the student. Called per head per frame. Looking down or aside is
     * left to the head's own thinking motion; only a colleague is a direction.
     */
    toward(room: RoomSnapshot, tiles: Record<string, Rect>, id: string): GazeDirection | null {
      const look = director.cues(room, null).heads[id]?.lookAt;
      if (!look || typeof look === "string") return null;
      const from = tiles[id];
      const to = tiles[look.panelist];
      if (!from || !to || from.w <= 0 || from.h <= 0) return null;
      // A neighbouring tile is a full turn that way; "+ 0" keeps a level look from reading -0.
      return {
        x: unit((to.x + to.w / 2 - from.x - from.w / 2) / from.w) + 0,
        y: unit((to.y + to.h / 2 - from.y - from.h / 2) / from.h) + 0,
      };
    },
  };
}
