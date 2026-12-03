import { describe, expect, it } from "vitest";

import { DEFAULT_SENSOR_FPS, FEATURES, nextConsent, REDUCED_MOTION_TURN_SCALE, resolveFeatures } from "../features";
import type { Feature, FeatureInputs } from "../features";
import { PLANS } from "../ladder";

const base: FeatureInputs = {
  killSwitch: false, consent: "respond", cameraAvailable: true, keepItSimple: false, reducedMotion: false,
  device: "desktop", tabHidden: false, calibration: "full",
};
const f = (over: Partial<FeatureInputs> = {}) => resolveFeatures({ ...base, ...over });

/** The things that need no camera: they must survive every reason the sensor can be off. */
const NO_CAMERA_NEEDED: Feature[] = ["nods", "placedVoices", "roomTone", "ritual"];

describe("everything on", () => {
  it("a consenting student on a desktop with a camera and a full calibration gets the whole room", () => {
    const r = f();
    expect(Object.values(r.on).every(Boolean)).toBe(true);
    expect(r.sensorOffReason).toBeNull();
    expect(r.sensorFps).toBe(DEFAULT_SENSOR_FPS);
    expect(r.headTurnScale).toBe(1);
  });
});

describe("the kill switch and flags (FR-23.14)", () => {
  it("the kill switch turns every feature off: the room is as it is without M23", () => {
    const r = f({ killSwitch: true });
    expect(FEATURES.every((x) => r.on[x] === false)).toBe(true);
    expect(r.sensorOffReason).toBe("kill_switch");
    expect(r.sensorFps).toBe(0);
  });

  it("a per-feature flag turns off that feature and nothing else", () => {
    const r = f({ flags: { depth: false } });
    expect(r.on.depth).toBe(false);
    expect(FEATURES.filter((x) => x !== "depth").every((x) => r.on[x])).toBe(true);
  });

  it("each flag is honoured on its own", () => {
    for (const feature of FEATURES) {
      const r = f({ flags: { [feature]: false } });
      expect(r.on[feature], feature).toBe(false);
    }
  });

  it("the sensor flag off stops the sensor and everything that hangs off it, but not the camera-free features", () => {
    const r = f({ flags: { sensor: false } });
    expect(r.on.sensor || r.on.mutualGaze || r.on.awayHandling || r.on.depth).toBe(false);
    expect(NO_CAMERA_NEEDED.every((x) => r.on[x])).toBe(true);
    expect(r.sensorOffReason).toBe("flag_off");
  });

  it("a feature missing from the flags map is on", () => {
    expect(f({ flags: {} }).on.nods).toBe(true);
  });
});

describe("consent (FR-23.2, EC-23.1)", () => {
  it("the camera stays off until the student has chosen: undecided is not a yes", () => {
    const r = f({ consent: "undecided" });
    expect(r.on.sensor).toBe(false);
    expect(r.sensorOffReason).toBe("no_consent");
  });

  it("'just the preview' leaves the room as it is today, with nods, voices, tone and ritual still working", () => {
    const r = f({ consent: "preview" });
    expect(r.on.sensor || r.on.mutualGaze || r.on.awayHandling || r.on.depth).toBe(false);
    expect(NO_CAMERA_NEEDED.every((x) => r.on[x])).toBe(true);
    expect(r.sensorOffReason).toBe("preview_only");
  });

  it("the two answers are equal weight and one click: either can follow the other, at any time", () => {
    expect(nextConsent("respond", "preview")).toBe("preview");
    expect(nextConsent("preview", "respond")).toBe("respond");
    expect(nextConsent("undecided", "preview")).toBe("preview");
  });

  it("a camera turned off mid-session stops the sensor at once, with no change to anything else", () => {
    const before = f();
    const after = f({ cameraAvailable: false });
    expect(after.on.sensor).toBe(false);
    expect(after.sensorOffReason).toBe("no_camera");
    expect(NO_CAMERA_NEEDED.every((x) => after.on[x] === before.on[x])).toBe(true);     // EC-23.15: no remark, no penalty
  });
});

describe("devices and tabs", () => {
  it("a phone: sensor and depth off by default, ritual and nods on (EC-23.10)", () => {
    const r = f({ device: "phone" });
    expect(r.on.sensor).toBe(false);
    expect(r.on.depth).toBe(false);
    expect(r.sensorOffReason).toBe("phone");
    expect(r.on.ritual && r.on.nods).toBe(true);
  });

  it("a hidden tab pauses the sensor and brings it back with the tab (EC-23.14)", () => {
    expect(f({ tabHidden: true }).sensorOffReason).toBe("tab_hidden");
    expect(f({ tabHidden: false }).on.sensor).toBe(true);
  });
});

describe("calibration (EC-23.2)", () => {
  it("head_only keeps panel gaze and away handling, and turns off per-panelist mutual gaze", () => {
    const r = f({ calibration: "head_only" });
    expect(r.on.mutualGaze).toBe(false);
    expect(r.on.awayHandling && r.on.sensor).toBe(true);
  });

  it("no calibration is the same as head_only for mutual gaze", () => {
    expect(f({ calibration: "none" }).on.mutualGaze).toBe(false);
  });
});

describe("reduced motion (EC-23.12)", () => {
  it("depth off, head turns shortened, nods kept", () => {
    const r = f({ reducedMotion: true });
    expect(r.on.depth).toBe(false);
    expect(r.headTurnScale).toBe(REDUCED_MOTION_TURN_SCALE);
    expect(r.headTurnScale).toBeLessThan(1);
    expect(r.on.nods).toBe(true);
    expect(r.on.mutualGaze).toBe(true);
  });
});

describe("'keep it simple' (EC-23.13)", () => {
  it("turns off everything that depends on the student's eyes or camera, and the camera itself", () => {
    const r = f({ keepItSimple: true });
    expect(r.on.sensor || r.on.mutualGaze || r.on.awayHandling || r.on.depth).toBe(false);
    expect(r.sensorOffReason).toBe("keep_it_simple");
    expect(r.sensorFps).toBe(0);
  });

  it("costs nothing but the camera-driven effects: nods, voices, tone and ritual all stay", () => {
    expect(NO_CAMERA_NEEDED.every((x) => f({ keepItSimple: true }).on[x])).toBe(true);
  });

  it("makes pressure mode unavailable (spec 6.11)", () => {
    expect(f({ keepItSimple: true }).on.pressure).toBe(false);
    expect(f().on.pressure).toBe(true);
  });

  it("wins over a 'respond' answer: a student who asked for simple is not watched", () => {
    expect(f({ keepItSimple: true, consent: "respond" }).on.sensor).toBe(false);
  });
});

describe("the degradation ladder (FR-23.13)", () => {
  it("step 1 slows the sensor and drops depth; step 2 drops mutual gaze; step 3 turns the sensor off", () => {
    expect(f({ plan: PLANS[1] })).toMatchObject({ sensorFps: 8, on: { depth: false, mutualGaze: true, sensor: true } });
    expect(f({ plan: PLANS[2] })).toMatchObject({ sensorFps: 5, on: { mutualGaze: false, awayHandling: true } });
    const off = f({ plan: PLANS[3] });
    expect(off.on.sensor).toBe(false);
    expect(off.sensorOffReason).toBe("ladder");
    expect(NO_CAMERA_NEEDED.every((x) => off.on[x])).toBe(true);        // "microphone-only features remain"
  });
});

describe("privacy", () => {
  it("every reason the sensor is off leaves the camera-free features exactly as they were", () => {
    const reasons: Partial<FeatureInputs>[] = [
      { consent: "preview" }, { consent: "undecided" }, { cameraAvailable: false }, { device: "phone" },
      { tabHidden: true }, { keepItSimple: true }, { plan: PLANS[3] },
    ];
    for (const over of reasons) {
      const r = f(over);
      expect(r.on.sensor, JSON.stringify(over)).toBe(false);
      expect(NO_CAMERA_NEEDED.every((x) => r.on[x]), JSON.stringify(over)).toBe(true);
    }
  });

  it("is a pure function of its inputs", () => {
    expect(f({ reducedMotion: true, calibration: "head_only" })).toEqual(f({ reducedMotion: true, calibration: "head_only" }));
  });
});
