/** M23 data contracts (spec section 5). Presence data never leaves the page. */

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
  // Added by the build (spec 6.2 says head_only yields "a single merged 'on screen'" but 5 has no kind for it).
  | { kind: "onscreen" }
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

/** The whitelist (FR-23.11): look at the student, at a colleague, down, aside; nod; attentiveness. Nothing else. */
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

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Live tile rectangles, in the same pixel space as the gaze point. Recomputed by the room, never cached here. */
export interface Layout {
  window: Rect;
  self: Rect;
  workspace: Rect;
  panelists: Record<string, Rect>;
}

/** Where the interview is, as M06 knows it. Away handling depends on it (spec 6.7). */
export type Phase =
  | "idle"
  | "interviewer_about_to_speak"
  | "interviewer_speaking"
  | "student_answering"
  | "working_out_reply";

/** What M06 already knows about the room. */
export interface RoomSnapshot {
  panelists: string[];
  speaker: string | "student" | null;
  phase?: Phase;
  /**
   * The student's voice activity from the microphone (M11's `useTurnTaking`), not the turn state: it is what lets the
   * panel nod at a pause. Left out, no head ever nods. Nothing about the content of what was said comes in here.
   */
  studentSpeaking?: boolean;
}

/** What the sensor is allowed to do right now (the degradation ladder, FR-23.13). */
export interface SensorPlan {
  step: 0 | 1 | 2 | 3;
  sensorFps: number;
  depth: boolean;
  /** false from step 2: head pose only, so the attention target falls back to the head-only path. */
  gaze: boolean;
  sensorOn: boolean;
}
