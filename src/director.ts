import type { HeadCue, PresenceState, RoomCues, RoomSnapshot } from "./types";

/** Everything time or chance related is injected, so the director is a pure function of its inputs (FR-22.6). */
export interface DirectorDeps {
  now: () => number;
  random: () => number;
}

const MAX_ATTENTIVE = 1;

/**
 * Build-day-3 skeleton: panel gaze from room state alone, no sensor needed (spec 6.5, 14).
 * The speaker looks at the student while talking; listeners rest on the speaker. In standard
 * register nothing is held, no pressure cue is produced and no away line is said.
 */
export function createDirector(_deps: DirectorDeps) {
  return {
    cues(room: RoomSnapshot, _presence: PresenceState | null): RoomCues {
      const heads: Record<string, HeadCue> = {};
      for (const id of room.panelists) {
        const isSpeaker = room.speaker === id;
        heads[id] = {
          lookAt: isSpeaker || room.speaker === "student" || room.speaker === null
            ? "student"
            : room.speaker ? { panelist: room.speaker } : "student",
          attentive: isSpeaker ? 0 : Math.min(MAX_ATTENTIVE, room.speaker === "student" ? 0.8 : 0.4),
          nod: false,
        };
      }
      return { heads, holdLine: false, awayLine: "none", register: "standard", pressure: null,
        depth: { x: 0, y: 0 }, pan: {} };
    },
  };
}
