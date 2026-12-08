import { describe, expect, it } from "vitest";

import { createPanelGaze } from "../panelGaze";
import type { Rect, RoomSnapshot } from "../types";

/** Three tiles in a row, as a wide screen draws them, and one on a second row. */
const tiles: Record<string, Rect> = {
  a: { x: 0, y: 0, w: 400, h: 225 },
  b: { x: 412, y: 0, w: 400, h: 225 },
  c: { x: 824, y: 0, w: 400, h: 225 },
  d: { x: 0, y: 237, w: 400, h: 225 },
};

function rig(panelists = ["a", "b", "c"]) {
  let t = 0;
  const gaze = createPanelGaze({ now: () => t, random: () => 0.5 });
  const room = (speaker: RoomSnapshot["speaker"], extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
    panelists,
    speaker,
    ...extra,
  });
  /** The look of `id` once the director's delays have passed. */
  const settled = (snapshot: RoomSnapshot, id: string) => {
    gaze.toward(snapshot, tiles, id);
    t += 1000;
    return gaze.toward(snapshot, tiles, id);
  };
  return { gaze, room, settled, at: (ms: number) => { t = ms; } };
}

describe("panel gaze, from the room alone", () => {
  it("the others turn toward whoever is speaking, each from their own side", () => {
    const r = rig();
    r.settled(r.room(null), "a");
    expect(r.settled(r.room("b"), "a")).toEqual({ x: 1, y: 0 });
    expect(r.settled(r.room("b"), "c")).toEqual({ x: -1, y: 0 });
  });

  it("the one speaking, and everyone while the student answers, face the student", () => {
    const r = rig();
    expect(r.settled(r.room("b"), "b")).toBeNull();
    expect(r.settled(r.room("student"), "a")).toBeNull();
    expect(r.settled(r.room(null), "c")).toBeNull();
  });

  it("a colleague on the row below is looked down at", () => {
    const r = rig(["a", "d"]);
    expect(r.settled(r.room("d"), "a")).toEqual({ x: 0, y: 1 });
    expect(r.settled(r.room("a"), "d")).toEqual({ x: 0, y: -1 });
  });

  it("the heads do not all turn on the same frame", () => {
    const r = rig();
    r.gaze.toward(r.room(null), tiles, "a");
    const turned: Record<string, number> = {};
    for (let t = 0; t <= 900; t += 10) {
      r.at(t);
      for (const id of ["a", "c"]) {
        if (turned[id] === undefined && r.gaze.toward(r.room("b"), tiles, id)) turned[id] = t;
      }
    }
    expect(turned.a).toBeGreaterThanOrEqual(150);
    expect(turned.c).toBeGreaterThan(turned.a!);
  });

  it("a tile that has not been measured yet is not guessed at", () => {
    const r = rig();
    r.settled(r.room(null), "a");
    expect(r.gaze.toward(r.room("b"), { a: tiles.a! }, "a")).toBeNull();
  });
});
