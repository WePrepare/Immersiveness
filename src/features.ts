import type { SensorPlan } from "./types";

/**
 * Which parts of the room are on right now (FR-23.2, FR-23.14; EC-23.1, 22.2, 22.10, 22.12 to 22.15). Pure.
 *
 * Everything that follows from the student's camera hangs off one decision, `sensor`, and everything else (nods, placed
 * voices, room tone, the entry and exit ritual) works without it. That is what lets the room be fully usable with the
 * camera off, with "just the preview", or on a phone, and it is why "keep it simple" costs a student only the mutual-gaze
 * effect and nothing else (EC-23.13: a room that rewards eye contact would quietly penalise students who cannot give it).
 *
 * Nothing here stores anything. The consent answer is "remembered per device" by the caller; this module only reads it.
 */
export type Feature =
  | "sensor" | "mutualGaze" | "awayHandling" | "depth" | "nods" | "placedVoices" | "roomTone" | "ritual" | "pressure";

export const FEATURES: readonly Feature[] = [
  "sensor", "mutualGaze", "awayHandling", "depth", "nods", "placedVoices", "roomTone", "ritual", "pressure",
];

/** Spec 6.1: the answer to the card with two equal buttons. "undecided" until the student has chosen. */
export type Consent = "respond" | "preview" | "undecided";

export type Calibration = "full" | "head_only" | "none";

export interface FeatureInputs {
  /** The remote kill switch: everything off, the room exactly as it is without M23. */
  killSwitch: boolean;
  /** Per-feature flags from the tenant or remote config. A feature absent from the map is on. */
  flags?: Partial<Record<Feature, boolean>>;
  consent: Consent;
  /** A camera is present and permitted right now. Turning it off mid-session sets this false with no remark (EC-23.15). */
  cameraAvailable: boolean;
  /** The student's own setting: turns off every behaviour that depends on where they look or whether they are in frame. */
  keepItSimple: boolean;
  reducedMotion: boolean;
  device: "desktop" | "phone";
  tabHidden: boolean;
  /** The degradation ladder's current plan, if the ladder is running. */
  plan?: SensorPlan | null;
  calibration: Calibration;
}

export type SensorOffReason =
  | "kill_switch" | "flag_off" | "no_consent" | "preview_only" | "keep_it_simple" | "no_camera" | "phone" | "tab_hidden"
  | "ladder";

export interface Features {
  on: Record<Feature, boolean>;
  /** Why the sensor is not running, for the student-facing note and for tests. `null` when it is. */
  sensorOffReason: SensorOffReason | null;
  /** 1 normally; shorter head turns under reduced motion (EC-23.12). */
  headTurnScale: number;
  /** The sensor's frame rate right now: 0 when it is off. */
  sensorFps: number;
}

/** [chosen] Reduced motion keeps nods and shortens head turns to this fraction of their length. */
export const REDUCED_MOTION_TURN_SCALE = 0.5;
export const DEFAULT_SENSOR_FPS = 15;

export function resolveFeatures(i: FeatureInputs): Features {
  const flag = (f: Feature) => i.flags?.[f] !== false;
  const allowed = (f: Feature) => !i.killSwitch && flag(f);

  let reason: SensorOffReason | null = null;
  if (i.killSwitch) reason = "kill_switch";
  else if (!flag("sensor")) reason = "flag_off";
  else if (i.keepItSimple) reason = "keep_it_simple";
  else if (i.consent === "preview") reason = "preview_only";
  else if (i.consent === "undecided") reason = "no_consent";
  else if (!i.cameraAvailable) reason = "no_camera";
  else if (i.device === "phone") reason = "phone";            // tiles are too small for regions to mean anything (EC-23.10)
  else if (i.tabHidden) reason = "tab_hidden";                // paused, not stopped: back with the tab (EC-23.14)
  else if (i.plan && !i.plan.sensorOn) reason = "ladder";
  const sensor = reason === null;

  const planFps = i.plan ? i.plan.sensorFps : DEFAULT_SENSOR_FPS;
  const gazeLevel = sensor && (i.plan ? i.plan.gaze : true);
  // Per-panelist mutual gaze needs a full calibration. With head_only it is off while panel gaze and away handling stay
  // on (EC-23.2); panel gaze is the director's default and does not depend on the camera at all.
  const mutualGaze = allowed("mutualGaze") && gazeLevel && i.calibration === "full";
  const awayHandling = allowed("awayHandling") && sensor;
  const depth = allowed("depth") && sensor && !i.reducedMotion && (i.plan ? i.plan.depth : true);

  const on: Record<Feature, boolean> = {
    sensor,
    mutualGaze,
    awayHandling,
    depth,
    nods: allowed("nods"),                                   // microphone only: camera, phone and preview do not matter
    placedVoices: allowed("placedVoices"),
    roomTone: allowed("roomTone"),
    ritual: allowed("ritual"),
    pressure: allowed("pressure") && !i.keepItSimple,        // pressure is unavailable under "keep it simple" (spec 6.11)
  };
  return {
    on,
    sensorOffReason: reason,
    headTurnScale: i.reducedMotion ? REDUCED_MOTION_TURN_SCALE : 1,
    sensorFps: sensor ? planFps : 0,
  };
}

/** The student's own choice on the consent card, or the one-click off from the tile. Never inferred from anything. */
export function nextConsent(prev: Consent, choice: "respond" | "preview"): Consent {
  return choice === "respond" || choice === "preview" ? choice : prev;
}
