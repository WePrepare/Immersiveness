import { describe, expect, it } from "vitest";

import { createLadder, LADDER, PLANS } from "../ladder";

/** Feed `fps` every 100 ms from t0 for `ms`; returns the last plan. */
function run(l: ReturnType<typeof createLadder>, fps: number | null, t0: number, ms: number) {
  let p = l.plan();
  for (let t = t0; t <= t0 + ms; t += 100) p = l.observe(t, fps);
  return p;
}

describe("degradation ladder (spec 6.10, FR-23.13)", () => {
  it("starts with everything on", () => {
    expect(createLadder().plan()).toEqual(PLANS[0]);
    expect(PLANS[0]).toMatchObject({ sensorFps: 15, depth: true, gaze: true, sensorOn: true });
  });

  it("a head at its target rate never steps down", () => {
    expect(run(createLadder(), 30, 0, 60_000).step).toBe(0);
  });

  it("under the rate for less than 3 s does nothing", () => {
    expect(run(createLadder(), 20, 0, LADDER.underForMs - 200).step).toBe(0);
  });

  it("3 s under: sensor to 8 fps and depth off", () => {
    expect(run(createLadder(), 20, 0, LADDER.underForMs)).toMatchObject({ step: 1, sensorFps: 8, depth: false, gaze: true });
  });

  it("a dip that recovers resets the clock", () => {
    const l = createLadder();
    run(l, 20, 0, 2500);
    run(l, 30, 2600, 100);
    expect(run(l, 20, 2800, 2500).step).toBe(0);
  });

  it("still under goes on down to head pose only at 5 fps, then off", () => {
    const l = createLadder();
    expect(run(l, 15, 0, 3000).step).toBe(1);
    expect(run(l, 15, 3100, 3000)).toMatchObject({ step: 2, sensorFps: 5, gaze: false, sensorOn: true });
    expect(run(l, 15, 6200, 3000)).toMatchObject({ step: 3, sensorOn: false, sensorFps: 0 });
    expect(run(l, 15, 9300, 30_000).step).toBe(3);               // nothing below off
  });

  it("each step needs its own 3 s: one long dip is not three steps at once", () => {
    const l = createLadder();
    expect(run(l, 10, 0, 3000).step).toBe(1);
    expect(run(l, 10, 3100, 2000).step).toBe(1);
  });

  it("steps only go down: a recovered head never brings features back", () => {
    const l = createLadder();
    run(l, 15, 0, 3000);
    expect(run(l, 30, 3100, 60_000).step).toBe(1);
  });

  it("a head that is not speaking teaches nothing, neither a step down nor a reset", () => {
    const l = createLadder();
    run(l, 15, 0, 2000);
    expect(run(l, null, 2100, 10_000).step).toBe(0);
    expect(l.observe(12_200, 15).step).toBe(1);                  // the earlier under-time still counts
  });

  it("is deterministic", () => {
    const go = () => run(createLadder(), 18, 0, 7000);
    expect(go()).toEqual(go());
  });
});
