import type { SensorPlan } from "./types";

/**
 * The degradation ladder (spec 6.10, FR-23.13). The talking heads' frame rate has priority over the sensor: when the
 * speaking head cannot hold its rate, the sensor gives up work in steps. Pure and clock-injected: the caller passes
 * the time and the measured rate, and the same samples always give the same steps.
 *
 * Steps only go down within a session, never back up, so the room cannot oscillate. All numbers are [chosen].
 */
export const LADDER = {
  /** The speaking head is "under" below this rate. */
  targetFps: 24,
  /** It has to stay under this long before a step is taken, and again before each following step. */
  underForMs: 3000,
} as const;

/** What the sensor may do at each step. Step 0 is everything; step 3 leaves the microphone-only features. */
export const PLANS: readonly SensorPlan[] = [
  { step: 0, sensorFps: 15, depth: true, gaze: true, sensorOn: true },
  { step: 1, sensorFps: 8, depth: false, gaze: true, sensorOn: true },
  { step: 2, sensorFps: 5, depth: false, gaze: false, sensorOn: true },      // head pose only
  { step: 3, sensorFps: 0, depth: false, gaze: false, sensorOn: false },     // microphone-only features remain
];

export interface Ladder {
  /**
   * `headFps` is the speaking head's measured rate, or null when no head is speaking (nothing is learned then:
   * an idle head runs at 15 on purpose, so it says nothing about contention).
   */
  observe(t: number, headFps: number | null): SensorPlan;
  plan(): SensorPlan;
}

export function createLadder(): Ladder {
  let step = 0;
  let underSince: number | null = null;

  return {
    plan: () => PLANS[step],
    observe(t, headFps) {
      if (headFps === null) return PLANS[step];
      if (headFps >= LADDER.targetFps) {
        underSince = null;
        return PLANS[step];
      }
      if (underSince === null) underSince = t;
      if (t - underSince >= LADDER.underForMs && step < PLANS.length - 1) {
        step += 1;
        underSince = t;                    // "still under" is judged again from here, at the new, lighter load
      }
      return PLANS[step];
    },
  };
}
