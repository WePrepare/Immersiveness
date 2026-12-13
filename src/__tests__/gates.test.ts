import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { createDirector } from "../director";
import type { RoomSnapshot } from "../types";

const SRC = join(__dirname, "..");
const files = readdirSync(SRC).filter((f) => f.endsWith(".ts"));

const deps = { now: () => 0, random: () => 0.5 };
const room: RoomSnapshot = { panelists: ["a", "b", "c"], speaker: "a" };

describe("director (build day 3 skeleton)", () => {
  it("is pure: same inputs, same cues", () => {
    const d = createDirector(deps);
    expect(d.cues(room, null)).toEqual(d.cues(room, null));
  });

  it("the speaker looks at the student and listeners rest on the speaker", () => {
    const { heads } = createDirector(deps).cues(room, null);
    expect(heads.a.lookAt).toBe("student");
    expect(heads.b.lookAt).toEqual({ panelist: "a" });
  });

  it("standard register holds nothing, says nothing and applies no pressure (FR-23.23)", () => {
    const c = createDirector(deps).cues(room, null);
    expect(c.register).toBe("standard");
    expect(c.holdLine).toBe(false);
    expect(c.awayLine).toBe("none");
    expect(c.pressure).toBeNull();
  });

  it("no head ever receives a cue outside the whitelist (FR-23.11)", () => {
    const { heads } = createDirector(deps).cues(room, null);
    for (const h of Object.values(heads)) {
      const k = typeof h.lookAt === "string" ? h.lookAt : "panelist";
      expect(["student", "panelist", "down", "aside"]).toContain(k);
      expect(h.attentive).toBeGreaterThanOrEqual(0);
      expect(h.attentive).toBeLessThanOrEqual(1);
    }
  });
});

describe("gates", () => {
  it("director is clock-injected: no Date.now, no Math.random, no performance.now (FR-23.6)", () => {
    const src = readFileSync(join(SRC, "director.ts"), "utf8");
    expect(src).not.toMatch(/Date\.now|Math\.random|performance\.now/);
  });

  it("presence data is never sent or stored: no fetch, XHR, beacon, storage or WebSocket in src (AC-22 privacy)", () => {
    for (const f of files) {
      const src = readFileSync(join(SRC, f), "utf8");
      expect(src, f).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|WebSocket/);
    }
  });

  it("nothing flows to M18: src imports only its own files and names no proctoring module (AC-23.3)", () => {
    for (const f of files) {
      const src = readFileSync(join(SRC, f), "utf8");
      for (const m of src.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) expect(m[1], f).toMatch(/^\.\//);
      const code = src.split("\n").filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).join("\n");
      expect(code, f).not.toMatch(/\bM18\b|proctor|integrity/i);
    }
  });

  it("no inference of feeling, personality or honesty (FR-23.12 forbidden terms)", () => {
    const forbidden = /\b(nervous|anxious|confident|honest|lying|deceptive|stress(ed)?|emotion)\b/i;
    for (const f of files) {
      const src = readFileSync(join(SRC, f), "utf8")
        .split("\n")
        .filter((l) => !l.trim().startsWith("*") && !l.trim().startsWith("//") && !l.trim().startsWith("/*"))
        .join("\n");
      expect(src, f).not.toMatch(forbidden);
    }
  });
});
