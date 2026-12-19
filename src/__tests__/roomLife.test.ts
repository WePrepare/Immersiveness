import { describe, expect, it } from "vitest";

import { focusReduce, focusView, FOCUS_OFF } from "../focus";
import { createRitual, RITUAL } from "../ritual";
import { createToneFader, ROOM_TONE, roomToneDefault, toneGain } from "../roomTone";
import { createNoteGlance, createSpoken, NOTE_GLANCE, SPOKEN } from "../spoken";

const P = ["a", "b", "c"];

describe("entry and exit ritual (FR-23.19)", () => {
  it("waits in the lobby until the student presses enter, and only the first press counts", () => {
    const r = createRitual({ panelists: P });
    expect(r.state(5000).phase).toBe("lobby");
    r.enter(1000);
    r.enter(9000);
    expect(r.state(1000).phase).toBe("greeting");
    expect(r.state(500).phase).toBe("lobby");
  });

  it("each panelist greets in turn, then the interview starts, inside the ten-second cap", () => {
    const r = createRitual({ panelists: P });
    r.enter(0);
    expect(r.state(100).speaker).toBe("a");
    expect(r.state(RITUAL.greetMs + 100).speaker).toBe("b");
    expect(r.state(2 * RITUAL.greetMs + 100).speaker).toBe("c");
    expect(r.state(3 * RITUAL.greetMs + 1).phase).toBe("interview");
    const many = createRitual({ panelists: ["1", "2", "3", "4", "5", "6"] });
    many.enter(0);
    expect(many.state(RITUAL.maxMs - 1).phase).toBe("greeting");
    expect(many.state(RITUAL.maxMs).phase).toBe("interview");
  });

  it("the calibration window is the middle of each greeting only", () => {
    const r = createRitual({ panelists: P });
    r.enter(0);
    expect(r.state(RITUAL.greetMs * 0.1).calibrating).toBe(false);
    expect(r.state(RITUAL.greetMs * 0.5).calibrating).toBe(true);
    expect(r.state(RITUAL.greetMs * 0.9).calibrating).toBe(false);
    expect(r.state(RITUAL.greetMs * 1.5).calibrating).toBe(true);
    expect(r.state(10 * RITUAL.greetMs).calibrating).toBe(false);
  });

  it("pressure register: one panelist greets", () => {
    const r = createRitual({ panelists: P, pressure: true });
    r.enter(0);
    expect(r.state(100).speaker).toBe("a");
    expect(r.state(RITUAL.greetMs + 1).phase).toBe("interview");
  });

  it("goodbyes follow close(), then the room is done; close before enter is ignored", () => {
    const r = createRitual({ panelists: P });
    r.close(10);
    r.enter(0);
    expect(r.state(60000).phase).toBe("interview");
    r.close(60000);
    expect(r.state(60100)).toMatchObject({ phase: "closing", speaker: "a", calibrating: false });
    expect(r.state(60000 + RITUAL.goodbyeMs + 1).speaker).toBe("b");
    expect(r.state(60000 + 3 * RITUAL.goodbyeMs + 1).phase).toBe("done");
  });

  it("only a returning student can skip", () => {
    const first = createRitual({ panelists: P });
    first.enter(0);
    first.skip(500);
    expect(first.state(600).phase).toBe("greeting");
    const back = createRitual({ panelists: P, returning: true });
    back.enter(0);
    back.skip(500);
    expect(back.state(600).phase).toBe("interview");
    back.close(1000);
    back.skip(1100);
    expect(back.state(1200).phase).toBe("done");
  });

  it("no panelists: straight to the interview, no crash", () => {
    const r = createRitual({ panelists: [] });
    r.enter(0);
    expect(r.state(0).phase).toBe("interview");
    r.close(5);
    expect(r.state(6).phase).toBe("done");
  });
});

describe("focus mode (FR-23.20)", () => {
  it("enters, leaves, and Escape only ever leaves", () => {
    expect(focusReduce(FOCUS_OFF, "enter").on).toBe(true);
    expect(focusReduce({ on: true }, "toggle").on).toBe(false);
    expect(focusReduce({ on: true }, "escape").on).toBe(false);
    expect(focusReduce(FOCUS_OFF, "escape").on).toBe(false);
  });

  it("never hides the way out or covers the work; ease-off stays visible in pressure", () => {
    const v = focusView({ on: true }, "pressure");
    expect(v).toEqual({ pageChromeHidden: true, exitVisible: true, easeOffVisible: true, coversWork: false });
    expect(focusView({ on: true }, "standard").easeOffVisible).toBe(false);
    expect(focusView(FOCUS_OFF, "standard").pageChromeHidden).toBe(false);
  });
});

describe("room tone (FR-23.19)", () => {
  it("sits 30 dB under the voices, follows their gain, and is silent when off or ducked", () => {
    expect(toneGain({ enabled: true, micOpen: false, duckWhileMic: true })).toBeCloseTo(Math.pow(10, -1.5), 10);
    expect(toneGain({ enabled: true, micOpen: false, duckWhileMic: true, voiceGain: 0.5 })).toBeCloseTo(0.5 * Math.pow(10, -1.5), 10);
    expect(toneGain({ enabled: false, micOpen: false, duckWhileMic: true })).toBe(0);
    expect(toneGain({ enabled: true, micOpen: true, duckWhileMic: true })).toBe(0);
    expect(toneGain({ enabled: true, micOpen: true, duckWhileMic: false })).toBeGreaterThan(0);
    expect(toneGain({ enabled: true, micOpen: false, duckWhileMic: true, voiceGain: NaN })).toBeCloseTo(Math.pow(10, -1.5), 10);
  });

  it("is off by default on phones only", () => {
    expect(roomToneDefault("phone")).toBe(false);
    expect(roomToneDefault("desktop")).toBe(true);
  });

  it("fades in over fadeMs, never clicks, and never runs backwards", () => {
    const f = createToneFader();
    const target = toneGain({ enabled: true, micOpen: false, duckWhileMic: true });
    f.update(0, target);
    expect(f.update(ROOM_TONE.fadeMs / 2, target)).toBeCloseTo(target / 2, 10);
    expect(f.update(ROOM_TONE.fadeMs, target)).toBeCloseTo(target, 10);
    expect(f.update(ROOM_TONE.fadeMs, 0)).toBeCloseTo(target, 10);          // time did not advance
    expect(f.update(ROOM_TONE.fadeMs * 3, 0)).toBe(0);                      // faded out, not below zero
  });
});

describe("spoken backchannels (FR-23.22)", () => {
  const listeners = [{ id: "a", attentive: 0.4 }, { id: "b", attentive: 0.9 }];
  const base = { enabled: true, interviewerSpeaking: false, listeners };
  /** The student speaks for `speakMs`, then pauses; returns what was said during the pause. */
  function answer(s: ReturnType<typeof createSpoken>, t0: number, speakMs: number, over: Partial<Parameters<typeof s.step>[1]> = {}) {
    for (let t = t0; t < t0 + speakMs; t += 100) s.step(t, { ...base, ...over, speaking: true });
    const said: { t: number; id: string; line: string }[] = [];
    for (let t = t0 + speakMs; t < t0 + speakMs + 1500; t += 50) {
      const o = s.step(t, { ...base, ...over, speaking: false });
      if (o) said.push({ t, ...o });
    }
    return said;
  }

  it("the most attentive head says a line from the closed list inside the pause window", () => {
    const s = createSpoken({ random: () => 0 });
    const said = answer(s, 0, 5000);
    expect(said).toHaveLength(1);
    expect(said[0].id).toBe("b");
    expect(SPOKEN.lines).toContain(said[0].line);
    expect(said[0].t - 5000).toBeGreaterThanOrEqual(SPOKEN.pauseMs[0]);
    expect(said[0].t - 5000).toBeLessThanOrEqual(SPOKEN.pauseMs[1] + 50);
  });

  it("says nothing after a short utterance, when off, or with a random roll above the chance", () => {
    expect(answer(createSpoken({ random: () => 0 }), 0, 1500)).toHaveLength(0);
    expect(answer(createSpoken({ random: () => 0 }), 0, 5000, { enabled: false })).toHaveLength(0);
    expect(answer(createSpoken({ random: () => 0.9 }), 0, 5000)).toHaveLength(0);
  });

  it("rests between lines, and is capped per answer", () => {
    const s = createSpoken({ random: () => 0 });
    expect(answer(s, 0, 5000)).toHaveLength(1);
    expect(answer(s, 8000, 5000)).toHaveLength(0);                         // inside the 15 s rest
    expect(answer(s, 30000, 5000)).toHaveLength(1);
    expect(answer(s, 60000, 5000)).toHaveLength(0);                        // a third in one answer: capped at two
    expect(answer(s, 90000, 5000)).toHaveLength(0);
    s.step(100000, { ...base, speaking: false, interviewerSpeaking: true }); // the interviewer speaks: new answer
    expect(answer(s, 120000, 5000)).toHaveLength(1);
  });

  it("never talks over an interviewer", () => {
    const s = createSpoken({ random: () => 0 });
    expect(answer(s, 0, 5000, { interviewerSpeaking: true })).toHaveLength(0);
  });
});

describe("note-taking glance, standard register (FR-23.22)", () => {
  it("only while the student speaks and enabled; holds for holdMs; one head at a time", () => {
    const g = createNoteGlance({ random: () => 0 });
    const heads = ["a", "b"];
    expect(g.step(0, true, true, heads)).toBeNull();
    expect(g.step(NOTE_GLANCE.slotMs, true, true, heads)).toBe("a");
    expect(g.step(NOTE_GLANCE.slotMs + NOTE_GLANCE.holdMs - 1, true, true, heads)).toBe("a");
    expect(g.step(NOTE_GLANCE.slotMs + NOTE_GLANCE.holdMs, true, true, heads)).toBeNull();
    expect(g.step(NOTE_GLANCE.slotMs + 100, false, true, heads)).toBeNull();
    expect(g.step(NOTE_GLANCE.slotMs * 3, true, false, heads)).toBeNull();
    expect(g.step(NOTE_GLANCE.slotMs * 3, true, true, [])).toBeNull();
  });

  it("is occasional: a high roll means no glance", () => {
    const g = createNoteGlance({ random: () => 0.9 });
    g.step(0, true, true, ["a"]);
    expect(g.step(NOTE_GLANCE.slotMs, true, true, ["a"])).toBeNull();
  });
});
