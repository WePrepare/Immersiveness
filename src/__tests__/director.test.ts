import { describe, expect, it } from "vitest";

import { createDirector, DIRECTOR } from "../director";
import type { AttentionTarget, PresenceState, RoomCues, RoomSnapshot } from "../types";

/** A clock and a source of chance the test controls. */
function rig(randoms: number[] = [0.5]) {
  let t = 0;
  let i = 0;
  const director = createDirector({ now: () => t, random: () => randoms[i++ % randoms.length] });
  return {
    at: (ms: number) => { t = ms; },
    cues: (room: RoomSnapshot, presence: PresenceState | null) => director.cues(room, presence),
  };
}

const state = (target: AttentionTarget, since: number, extra: Partial<PresenceState> = {}): PresenceState => ({
  target, targetSinceMs: since, confidence: 1, calibration: "full", speaking: false, ...extra,
});

const room: RoomSnapshot = { panelists: ["a", "b", "c"], speaker: "a" };
const onB = (t: number, from: number) => state({ kind: "panelist", id: "b" }, t - from);

/** Step the clock and collect b's look at each step. */
function runGaze(randoms: number[], gazeFrom: number, gazeUntil: number, end: number, step = 50) {
  const r = rig(randoms);
  const log: { t: number; look: unknown; attentive: number }[] = [];
  for (let t = 0; t <= end; t += step) {
    r.at(t);
    const presence = t >= gazeFrom && t < gazeUntil ? onB(t, gazeFrom) : state({ kind: "workspace" }, 0);
    const b = r.cues(room, presence).heads.b;
    log.push({ t, look: b.lookAt, attentive: b.attentive });
  }
  return log;
}

describe("mutual gaze (spec 6.4)", () => {
  it("does not begin before the student has held 400 ms, plus a 200 to 500 ms delay", () => {
    const log = runGaze([0.5], 1000, 99999, 6000);
    const first = log.find((s) => s.t >= 1000 && s.look === "student")!;
    expect(first.t).toBeGreaterThanOrEqual(1000 + 400 + 200);
    expect(first.t).toBeLessThanOrEqual(1000 + 400 + 500 + 50);
    expect(log.filter((s) => s.t < first.t).every((s) => typeof s.look === "object")).toBe(true);   // colleague's tile until then
  });

  it("holds 2 to 4 s, then averts for 0.5 to 1.5 s, then may return", () => {
    const log = runGaze([0.5], 0, 99999, 12000);
    const mutual = log.filter((s) => s.look === "student");
    const start = mutual[0].t;
    const mutualRuns: number[][] = [];
    for (const s of mutual) {
      const run = mutualRuns.at(-1);
      if (run && s.t - run.at(-1)! === 50) run.push(s.t);
      else mutualRuns.push([s.t]);
    }
    const hold = mutualRuns[0].at(-1)! - start + 50;
    expect(hold).toBeGreaterThanOrEqual(2000);
    expect(hold).toBeLessThanOrEqual(4050);
    const afterHold = mutualRuns[0].at(-1)! + 50;
    expect(["down", "aside"]).toContain(log.find((s) => s.t === afterHold)!.look);   // averts, then...
    expect(mutualRuns.length).toBeGreaterThan(1);                                    // ...returns while still watched
  });

  it("is probabilistic: a roll above 0.8 means this head never meets the student's eyes", () => {
    const log = runGaze([0.99], 0, 99999, 6000);
    expect(log.some((s) => s.look === "student")).toBe(false);
  });

  it("relaxes to its default 600 ms after the student looks away, not before", () => {
    const log = runGaze([0.5], 0, 3000, 5000);
    const relaxedAt = log.find((s) => s.t >= 3000 && typeof s.look === "object")!.t;
    expect(relaxedAt).toBeGreaterThanOrEqual(3000 + DIRECTOR.relaxAfterMs);
    expect(relaxedAt).toBeLessThanOrEqual(3000 + DIRECTOR.relaxAfterMs + 50);
  });

  it("raises attentiveness while meeting the student's eyes", () => {
    const log = runGaze([0.5], 0, 99999, 2000);
    const m = log.find((s) => s.look === "student")!;
    expect(m.attentive).toBeGreaterThanOrEqual(DIRECTOR.mutualAttentive);
  });

  it("does nothing without a sensor, or when the target is not a panelist", () => {
    const r = rig();
    for (let t = 0; t < 5000; t += 100) {
      r.at(t);
      expect(r.cues(room, null).heads.b.lookAt).toEqual({ panelist: "a" });
      expect(r.cues(room, state({ kind: "onscreen" }, 4000, { calibration: "head_only" })).heads.b.lookAt).toEqual({ panelist: "a" });
    }
  });

  it("a gated sensor (confidence 0) never triggers it", () => {
    const r = rig();
    for (let t = 0; t < 5000; t += 100) {
      r.at(t);
      const s = state({ kind: "panelist", id: "b" }, t, { confidence: 0 });
      expect(r.cues(room, s).heads.b.lookAt).toEqual({ panelist: "a" });
    }
  });
});

describe("panel gaze (spec 6.5)", () => {
  it("on a change of speaker each head turns after its own 150 to 600 ms delay, never all on one frame", () => {
    for (const seed of [0, 0.5, 0.99]) {
      const r = rig([seed]);
      r.at(0);
      r.cues({ panelists: ["a", "b", "c"], speaker: "a" }, null);
      const turned = new Map<string, number>();
      for (let t = 100; t <= 1200; t += 10) {
        r.at(t);
        const cues: RoomCues = r.cues({ panelists: ["a", "b", "c"], speaker: "c" }, null);
        for (const id of ["a", "b"]) {
          const look = cues.heads[id].lookAt;
          if (typeof look === "object" && look.panelist === "c" && !turned.has(id)) turned.set(id, t);
        }
      }
      expect(turned.size).toBe(2);
      const times = [...turned.values()];
      expect(new Set(times).size).toBe(2);                                       // not the same frame
      times.forEach((x) => { expect(x - 100).toBeGreaterThanOrEqual(DIRECTOR.staggerMs[0]); expect(x - 100).toBeLessThanOrEqual(DIRECTOR.staggerMs[1] + 10); });
    }
  });

  it("while the student answers every head defaults to the student", () => {
    const r = rig();
    const { heads } = r.cues({ panelists: ["a", "b", "c"], speaker: "student", phase: "student_answering" }, null);
    expect(Object.values(heads).every((h) => h.lookAt === "student")).toBe(true);
  });

  it("the head working out its reply looks down", () => {
    const r = rig();
    const { heads } = r.cues({ panelists: ["a", "b"], speaker: "a", phase: "working_out_reply" }, null);
    expect(heads.a.lookAt).toBe("down");
  });
});

describe("away handling (spec 6.7)", () => {
  const away = (since: number) => state({ kind: "away" }, since);
  const pre: RoomSnapshot = { panelists: ["a"], speaker: "a", phase: "interviewer_about_to_speak" };

  it("holds the next line after 2 s away, and only then", () => {
    const r = rig();
    r.at(1000);
    expect(r.cues(pre, away(1000)).holdLine).toBe(false);
    r.at(2000);
    expect(r.cues(pre, away(2000)).holdLine).toBe(true);
  });

  it("says 'take your time' once per absence, at 8 s, and never twice", () => {
    const r = rig();
    const said: number[] = [];
    for (let t = 0; t <= 15000; t += 100) {
      r.at(t);
      if (r.cues(pre, away(t)).awayLine === "take_your_time") said.push(t);
    }
    expect(said).toEqual([8000]);
  });

  it("does nothing while the student's own answer is open, or while the interviewer is mid-line", () => {
    for (const phase of ["student_answering", "interviewer_speaking"] as const) {
      const r = rig();
      for (let t = 0; t <= 30000; t += 500) {
        r.at(t);
        const c = r.cues({ panelists: ["a"], speaker: "a", phase }, away(t));
        expect(c.holdLine).toBe(false);
        expect(c.awayLine).toBe("none");
      }
    }
  });

  it("releases the hold once the face has been back for 700 ms", () => {
    const r = rig();
    r.at(2000);
    r.cues(pre, away(2000));
    r.at(3000);
    expect(r.cues(pre, state({ kind: "workspace" }, 300)).holdLine).toBe(true);     // back, but only 300 ms
    r.at(3500);
    expect(r.cues(pre, state({ kind: "workspace" }, 700)).holdLine).toBe(false);
  });

  it("caps the hold at 20 s: after that the room proceeds as it would today", () => {
    const r = rig();
    let last = true;
    for (let t = 2000; t <= 30000; t += 500) {
      r.at(t);
      last = r.cues(pre, away(t)).holdLine;
      if (t < 2000 + DIRECTOR.holdCapMs) expect(last).toBe(true);
    }
    expect(last).toBe(false);
  });

  it("with the sensor off or gated out (unknown) nothing is ever held", () => {
    const r = rig();
    for (let t = 0; t <= 30000; t += 500) {
      r.at(t);
      const c = r.cues(pre, state({ kind: "unknown" }, t, { confidence: 0 }));
      expect(c.holdLine).toBe(false);
      expect(c.awayLine).toBe("none");
    }
    r.at(31000);
    expect(r.cues(pre, null).holdLine).toBe(false);
  });

  it("a second absence gets its own line", () => {
    const r = rig();
    const said: number[] = [];
    const step = (t: number, presence: PresenceState) => { r.at(t); if (r.cues(pre, presence).awayLine !== "none") said.push(t); };
    for (let t = 0; t <= 9000; t += 100) step(t, away(t));
    step(9500, state({ kind: "workspace" }, 1000));                                  // back, long enough to reset
    for (let t = 20000; t <= 29000; t += 100) step(t, away(t - 20000));
    expect(said).toEqual([8000, 28000]);
  });
});
