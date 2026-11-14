/** M22 data contracts (spec section 5). Presence data never leaves the page. */

export interface PresenceFrame {
  t: number;
  facePresent: boolean;
  faceCount: number;
  headYawDeg: number;
  headPitchDeg: number;
  headRollDeg: number;
  headOffset: { x: number; y: number; z: number };
  eyeDir: { x: number; y: number } | null;
  quality: { ok: boolean; reason?: "lighting" | "framing" | "fps" };
}

export type AttentionTarget =
  | { kind: "panelist"; id: string }
  | { kind: "self" }
  | { kind: "workspace" }
  | { kind: "offscreen" }
  | { kind: "away" }
  | { kind: "unknown" };

export interface PresenceState {
  target: AttentionTarget;
  targetSinceMs: number;
  confidence: number;
  calibration: "full" | "head_only" | "none";
  speaking: boolean;
}

/** The whitelist (FR-22.11): look at the student, at a colleague, down, aside; nod; attentiveness. Nothing else. */
export const LOOK_AT_KINDS = ["student", "panelist", "down", "aside"] as const;

export type LookAt = "student" | { panelist: string } | "down" | "aside";

export interface HeadCue {
  lookAt: LookAt;
  attentive: number; // 0..1
  nod: boolean;
}

export type PressureCue =
  | { kind: "long_silence"; ms: number }
  | { kind: "cut_in" }
  | { kind: "quick_follow_up" };

export interface RoomCues {
  heads: Record<string, HeadCue>;
  holdLine: boolean;
  awayLine: "none" | "take_your_time";
  register: "standard" | "pressure";
  pressure: PressureCue | null;
  depth: { x: number; y: number };
  pan: Record<string, number>;
}

/** What M06 already knows about the room. */
export interface RoomSnapshot {
  panelists: string[];
  speaker: string | "student" | null;
}
