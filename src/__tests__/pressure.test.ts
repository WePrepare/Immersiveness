import { describe, expect, it } from "vitest";

import { createDirector } from "../director";
import { CLOSING_LINE, createPressure, hash01, PRESSURE, pressureAvailable } from "../pressure";
import type { EntryFacts, PressurePersona } from "../pressure";
import type { PresenceState, RoomSnapshot } from "../types";

const OPEN: EntryFacts = { sessionsCompleted: 3, keepItSimple: false, tenantAllows: true };
const COLD: PressurePersona = { coolness: 1, cues: ["long_silence", "quick_follow_up", "cut_in"] };
const personas = { a: COLD, b: COLD, c: undefined };          // c has no pressure block: standard even in pressure mode

function started(seed = "s1", p: Record<string, PressurePersona | undefined> = personas) {
  const pr = createPressure({ seed, personas: p });
  pr.start(true, OPEN);
  return pr;
}

describe("entry (spec 6.11)", () => {
  it("is never offered on a first session, with 'keep it simple', or when the tenant has it off", () => {
    expect(pressureAvailable(OPEN)).toEqual({ ok: true });
    expect(pressureAvailable({ ...OPEN, sessionsCompleted: 0 })).toEqual({ ok: false, reason: "first_session" });
    expect(pressureAvailable({ ...OPEN, keepItSimple: true })).toEqual({ ok: false, reason: "keep_it_simple" });
    expect(pressureAvailable({ ...OPEN, tenantAllows: false })).toEqual({ ok: false, reason: "tenant" });
  });

  it("AC-23.12: never starts without the student's explicit choice, and never when the door is closed", () => {
    const pr = createPressure({ seed: "x", personas });
    expect(pr.active()).toBe(false);                                   // not the default
    expect(pr.start(false, OPEN)).toBe(false);
    expect(pr.start(true, { ...OPEN, sessionsCompleted: 0 })).toBe(false);
    expect(pr.start(undefined as unknown as boolean, OPEN)).toBe(false);
    expect(pr.active()).toBe(false);
    expect(pr.start(true, OPEN)).toBe(true);
  });
});

describe("pressure is scripted, not earned (FR-23.24)", () => {
  it("the cue functions take no score: the same seed and turn always give the same cue", () => {
    const run = () => ["t1", "t2", "t3", "t4", "t5"].map((t) => started().afterAnswer(t));
    expect(run()).toEqual(run());
    expect(started().afterAnswer.length).toBe(1);                      // (turnId) only: nothing else can reach it
    expect(started().during.length).toBe(2);                           // (turnId, elapsedMs) only
  });

  it("the schedule does not depend on call order", () => {
    const a = started(), b = started();
    const forward = ["t1", "t2", "t3"].map((t) => a.afterAnswer(t));
    const backward = ["t3", "t2", "t1"].map((t) => b.afterAnswer(t)).reverse();
    expect(forward).toEqual(backward);
  });

  it("a different seed gives a different room", () => {
    const sig = (seed: string) => JSON.stringify(Array.from({ length: 12 }, (_, i) => started(seed).afterAnswer(`t${i}`)));
    expect(sig("one")).not.toEqual(sig("two"));
  });

  it("hash01 is stable and lands in [0, 1)", () => {
    expect(hash01("a", 1)).toBe(hash01("a", 1));
    for (let i = 0; i < 200; i++) expect(hash01("seed", i)).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 200; i++) expect(hash01("seed", i)).toBeLessThan(1);
  });
});

describe("the three M06 cues", () => {
  it("a cold panel leaves a long silence of 3 to 6 s, or follows up at once", () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const c = started("k").afterAnswer(`t${i}`);
      if (!c) continue;
      kinds.add(c.kind);
      if (c.kind === "long_silence") {
        expect(c.ms).toBeGreaterThanOrEqual(PRESSURE.longSilenceMs[0]);
        expect(c.ms).toBeLessThanOrEqual(PRESSURE.longSilenceMs[1]);
      }
    }
    expect(kinds.has("long_silence")).toBe(true);
  });

  it("only cues a persona lists can fire", () => {
    const only = started("o", { a: { coolness: 1, cues: ["quick_follow_up"] } });
    for (let i = 0; i < 30; i++) expect(only.afterAnswer(`t${i}`)?.kind ?? "quick_follow_up").toBe("quick_follow_up");
    expect(started("o", { a: { coolness: 1, cues: [] } }).afterAnswer("t1")).toBeNull();
  });

  it("a persona with no pressure block, or zero coolness, never produces a cue", () => {
    for (let i = 0; i < 30; i++) {
      expect(started("z", { a: undefined }).afterAnswer(`t${i}`)).toBeNull();
      expect(started("z", { a: { coolness: 0, cues: ["long_silence"] } }).afterAnswer(`t${i}`)).toBeNull();
    }
  });

  it("at most one cut-in per answer, and three per session", () => {
    const pr = started("cut");
    let perAnswer = 0, total = 0;
    for (let i = 0; i < 30; i++) {
      let n = 0;
      for (let ms = 0; ms <= 90_000; ms += 1000) if (pr.during(`t${i}`, ms)) n++;
      perAnswer = Math.max(perAnswer, n);
      total += n;
    }
    expect(perAnswer).toBeLessThanOrEqual(PRESSURE.maxCutInsPerAnswer);
    expect(total).toBe(PRESSURE.maxCutInsPerSession);
  });

  it("no cut-in before the answer has run a while", () => {
    const pr = started("cut");
    for (let i = 0; i < 30; i++) expect(pr.during(`t${i}`, 5000)).toBeNull();
  });

  it("nothing fires while pressure is off", () => {
    const pr = createPressure({ seed: "q", personas });
    expect(pr.afterAnswer("t1")).toBeNull();
    expect(pr.during("t1", 60_000)).toBeNull();
  });

  it("a cue is shown once, on the read that takes it", () => {
    const pr = started("once");
    let cue = null;
    for (let i = 0; i < 40 && !cue; i++) cue = pr.afterAnswer(`t${i}`);
    expect(cue).not.toBeNull();
    expect(pr.takeCue()).toEqual(cue);
    expect(pr.takeCue()).toBeNull();
  });
});

describe("getting out (FR-23.25)", () => {
  it("'Ease off' returns to the standard register at once, with no cue left behind", () => {
    const pr = started("e");
    for (let i = 0; i < 40; i++) pr.afterAnswer(`t${i}`);
    pr.easeOff();
    expect(pr.active()).toBe(false);
    expect(pr.takeCue()).toBeNull();
    expect(pr.coolness("a")).toBe(0);
    expect(pr.afterAnswer("t99")).toBeNull();
  });

  it("the closing line says the manner was scripted, and shows once pressure was used, even after easing off", () => {
    const pr = createPressure({ seed: "c", personas });
    expect(pr.closingLine()).toBeNull();                               // pressure never used: no line
    pr.start(true, OPEN);
    pr.easeOff();
    expect(pr.closingLine()).toBe(CLOSING_LINE);
    expect(CLOSING_LINE).toMatch(/not a response to your answers/);
  });

  it("EC-23.17: after 20 s of silence 'Ease off' is highlighted once, with no escalation", () => {
    const pr = started("h");
    expect(pr.highlightEaseOff(19_000)).toBe(false);
    expect(pr.highlightEaseOff(20_000)).toBe(true);
    expect(pr.highlightEaseOff(60_000)).toBe(false);
    expect(pr.active()).toBe(true);
  });
});

describe("in the director", () => {
  const room = (extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({ panelists: ["a", "b", "c"], speaker: "student", ...extra });
  const onA = (since: number): PresenceState => ({ target: { kind: "panelist", id: "a" }, targetSinceMs: since, confidence: 1, calibration: "full", speaking: false });
  const away = (ms: number): PresenceState => ({ target: { kind: "away" }, targetSinceMs: ms, confidence: 1, calibration: "full", speaking: false });

  function dir(pressure?: ReturnType<typeof createPressure>, randoms = [0.5]) {
    let t = 0, i = 0;
    const d = createDirector({ now: () => t, random: () => randoms[i++ % randoms.length], pressure });
    return { at: (ms: number) => { t = ms; }, cues: (r: RoomSnapshot, p: PresenceState | null) => d.cues(r, p) };
  }

  it("the register is 'pressure' only while it is on, and 'standard' again after easing off", () => {
    const pr = started();
    const d = dir(pr);
    expect(d.cues(room(), null).register).toBe("pressure");
    pr.easeOff();
    expect(d.cues(room(), null).register).toBe("standard");
    expect(dir().cues(room(), null).register).toBe("standard");
  });

  it("the cue from M06's events comes out of the room's cues, once", () => {
    const pr = started("once");
    const d = dir(pr);
    let cue = null;
    for (let i = 0; i < 40 && !cue; i++) cue = pr.afterAnswer(`t${i}`);
    expect(d.cues(room(), null).pressure).toEqual(cue);
    expect(d.cues(room(), null).pressure).toBeNull();
  });

  it("a cold panel stays quiet when the student steps away: no 'take your time'", () => {
    const std = dir();
    const cold = dir(started());
    const r = room({ speaker: null, phase: "idle" });
    std.at(0); cold.at(0);
    std.cues(r, away(0)); cold.cues(r, away(0));
    std.at(9000); cold.at(9000);
    expect(std.cues(r, away(9000)).awayLine).toBe("take_your_time");
    expect(cold.cues(r, away(9000)).awayLine).toBe("none");
  });

  it("a cold face listens stiller: less attentiveness than the standard room, a persona without a block unchanged", () => {
    const std = dir().cues(room(), null).heads;
    const cold = dir(started()).cues(room(), null).heads;
    expect(cold.a.attentive).toBeLessThan(std.a.attentive);
    expect(cold.c.attentive).toBe(std.c.attentive);
  });

  it("a cold head, asked to return the student's look, sometimes looks down at notes instead", () => {
    // random always 0: the mutual look is chosen, then the cold head prefers its notes
    const d = dir(started(), [0]);
    let sawDown = false;
    for (let t = 0; t <= 3000; t += 50) {
      d.at(t);
      const h = d.cues(room({ speaker: "b" }), onA(Math.max(t, 500))).heads.a;   // a listens to b, so "student" can only be a mutual look
      if (h.lookAt === "down") sawDown = true;
      expect(h.lookAt).not.toBe("student");
    }
    expect(sawDown).toBe(true);
  });

  it("while the student speaks, cold heads glance at notes or at a colleague, and a standard head never does", () => {
    const d = dir(started("g"));
    const looks = new Set<string>();
    for (let t = 0; t <= 120_000; t += 100) {
      d.at(t);
      const heads = d.cues(room(), null).heads;
      looks.add(JSON.stringify(heads.a.lookAt));
      expect(heads.c.lookAt).toBe("student");
    }
    expect(looks.has('"down"')).toBe(true);
    expect([...looks].some((l) => l.includes("panelist"))).toBe(true);
  });

  it("nods come 0.2 times as often from a cold head as from a standard one", () => {
    const nods = (pr?: ReturnType<typeof createPressure>) => {
      let n = 0;
      for (let k = 0; k < 400; k++) {
        let t = k * 20_000, i = 0, r = k * 7919 + 1;
        const rnd = () => { r = (r * 48271) % 2147483647; return r / 2147483647; };
        const d = createDirector({ now: () => t, random: () => { i++; return rnd(); }, pressure: pr });
        for (const end = t + 4000; t < end; t += 50) d.cues(room({ studentSpeaking: true, speaker: "student" }), null);
        for (const end = t + 1000; t < end; t += 50) {
          if (d.cues(room({ studentSpeaking: false, speaker: "student" }), null).heads.a.nod) { n++; break; }
        }
      }
      return n;
    };
    const standard = nods();
    const cold = nods(started("n", { a: { coolness: 0.0001, cues: [] } }));   // coolness barely above 0: attention is unchanged, only the 0.2 nod scale applies
    expect(standard).toBeGreaterThan(0);
    expect(cold).toBeGreaterThan(0);
    expect(cold).toBeLessThan(standard * 0.5);
  });
});
