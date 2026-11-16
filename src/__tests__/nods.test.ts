import { describe, expect, it } from "vitest";

import { createDirector } from "../director";
import { createNodder, NODS } from "../nods";
import type { PresenceState, RoomSnapshot } from "../types";

const L = [{ id: "b", attentive: 0.8 }, { id: "c", attentive: 0.8 }];

/** Speak for `speakMs`, then fall silent for `silenceMs`, stepping every 50 ms. Returns who nodded and when. */
function scene(random: () => number, speakMs: number, silenceMs: number, listeners = L, t0 = 0) {
  const n = createNodder({ random });
  const nods: { t: number; id: string }[] = [];
  const seen = new Set<string>();                      // the first moment each head shows a nod
  for (let t = t0; t <= t0 + speakMs + silenceMs; t += 50) {
    const speaking = t < t0 + speakMs;
    for (const id of n.step(t, speaking, listeners)) {
      if (seen.has(id)) continue;
      seen.add(id);
      nods.push({ t: t - t0 - speakMs, id });
    }
  }
  return nods;
}

const always = () => 0;          // every chance succeeds, shortest delay

describe("backchannel nods (spec 6.6)", () => {
  it("nods in the pause after at least 2 s of speech, 200 to 700 ms in", () => {
    const nods = scene(always, 3000, 1500);
    expect(nods.length).toBe(2);
    for (const n of nods) expect(n.t).toBeGreaterThanOrEqual(NODS.pauseMs[0]);
    expect(Math.max(...nods.map((n) => n.t))).toBeLessThanOrEqual(NODS.pauseMs[1] + 50);
  });

  it("does not nod after speech shorter than 2 s", () => {
    expect(scene(always, 1500, 1500)).toEqual([]);
  });

  it("does not nod while the student is still speaking, or if they resume before the pause is long enough", () => {
    const n = createNodder({ random: always });
    let any = false;
    for (let t = 0; t <= 5000; t += 50) any ||= n.step(t, true, L).size > 0;
    expect(any).toBe(false);
    for (let t = 5050; t < 5150; t += 50) n.step(t, false, L);       // a 100 ms gap
    for (let t = 5150; t <= 6000; t += 50) any ||= n.step(t, true, L).size > 0;
    expect(any).toBe(false);
  });

  it("chance is scaled by attentiveness: an inattentive head nods less often", () => {
    const rate = (attentive: number) => {
      let r = 12345, hits = 0;
      const rnd = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
      for (let i = 0; i < 400; i++) hits += scene(rnd, 2500, 1000, [{ id: "b", attentive }], i * 10000).length;
      return hits / 400;
    };
    expect(rate(0.9)).toBeGreaterThan(rate(0.3));
    expect(rate(0)).toBe(0);
  });

  it("each head rests for 4 s after a nod", () => {
    const n = createNodder({ random: always });
    const at: number[] = [];
    let prev = false;
    let t = 0;
    for (const [speak, rest] of [[2500, 900], [2500, 900]]) {                   // two utterances 3.4 s apart
      for (const end = t + speak; t < end; t += 50) n.step(t, true, [L[0]]);
      for (const end = t + rest; t < end; t += 50) {
        const now = n.step(t, false, [L[0]]).has("b");
        if (now && !prev) at.push(t);
        prev = now;
      }
    }
    expect(at.length).toBe(1);                                                  // the second pause is inside the refractory
  });

  it("the heads do not all nod on the same beat", () => {
    let i = 0;
    const seq = [0, 0.1, 0, 0.9];                                               // different delay draws per head
    const nods = scene(() => seq[i++ % seq.length], 3000, 1500);
    expect(new Set(nods.map((n) => n.t)).size).toBe(2);
  });

  it("is deterministic", () => {
    const r = () => { let a = 7; return () => (a = (a * 48271) % 2147483647) / 2147483647; };
    expect(scene(r(), 3000, 1500)).toEqual(scene(r(), 3000, 1500));
  });
});

describe("nods in the director", () => {
  const room = (extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({ panelists: ["a", "b", "c"], speaker: "student", ...extra });
  function run(extra: (t: number) => Partial<RoomSnapshot>, presence: PresenceState | null = null) {
    let t = 0;
    const d = createDirector({ now: () => t, random: () => 0 });
    const nodded = new Set<string>();
    for (; t <= 5000; t += 50) {
      const cues = d.cues(room(extra(t)), presence);
      for (const [id, h] of Object.entries(cues.heads)) if (h.nod) nodded.add(id);
    }
    return nodded;
  }
  const speakThenPause = (t: number) => ({ studentSpeaking: t < 3000 });

  it("panelists nod at a pause in the student's speech", () => {
    expect(run(speakThenPause).size).toBeGreaterThan(0);
  });

  it("with no microphone signal, nobody nods", () => {
    expect(run(() => ({})).size).toBe(0);
  });

  it("the head that is speaking never nods", () => {
    const nodded = run((t) => ({ studentSpeaking: t < 3000, speaker: "a" }));
    expect(nodded.has("a")).toBe(false);
  });

  it("nobody nods at an empty chair", () => {
    const away: PresenceState = { target: { kind: "away" }, targetSinceMs: 5000, confidence: 1, calibration: "full", speaking: false };
    expect(run(speakThenPause, away).size).toBe(0);
  });

  it("works with the camera off: no presence is needed", () => {
    expect(run(speakThenPause, null).size).toBeGreaterThan(0);
  });
});
