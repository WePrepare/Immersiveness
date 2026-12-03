import type { PressureCue } from "./types";

/**
 * Pressure mode (spec 6.11, FR-23.23 to 22.25): a second register for the same room, entered by explicit choice.
 *
 * **Pressure is scripted, not earned.** Which cue fires and when comes only from the persona's `pressure` block and a
 * schedule seeded per session. Nothing here takes a score, an ability estimate or anything about the student's face,
 * so a strong answer and a weak one get the same cold room (FR-23.24, AC-23.12). That is a property of the function
 * signatures below, and the tests check it.
 */
export const PRESSURE = {
  /** Spec: nods are offered at 0.2 x the standard chance. */
  nodScale: 0.2,
  /** A cold head holds a mutual look up to this long. */
  mutualUpToMs: 5000,
  /** A cold head, about to return a look, looks down at notes instead this often (x coolness). */
  notesInsteadOfLook: 0.5,
  glanceSlotMs: 5000,
  glanceLengthMs: 1200,
  /** Of the slots a head glances in, this share is a look down at notes; the rest a look at a colleague. */
  notesShare: 0.6,
  glanceChance: 0.6,
  longSilenceMs: [3000, 6000],
  /** A cut-in is only considered once an answer has run this long, then at a seeded point within the window. */
  cutInAfterMs: [30_000, 60_000],
  maxCutInsPerAnswer: 1,
  maxCutInsPerSession: 3,
  /** EC-23.17: after this long in silence the "Ease off" control is highlighted, once. */
  highlightEaseOffAfterMs: 20_000,
} as const;

export const CLOSING_LINE =
  "In this session the panel was asked to be tough. Their manner was set before you began and was not a response to your answers.";

/** One persona's `pressure` block. A persona without one behaves in the standard register even in pressure mode. */
export interface PressurePersona {
  coolness: number;                              // 0..1; scales the table in spec 6.11
  cues: PressureCue["kind"][];                   // which of M06's three cues this persona uses
}

export interface EntryFacts {
  /** Sessions the student has already completed. Not offered on the first (spec 6.11). */
  sessionsCompleted: number;
  keepItSimple: boolean;
  tenantAllows: boolean;
}

export type Availability = { ok: true } | { ok: false; reason: "first_session" | "keep_it_simple" | "tenant" };

/** Whether pressure mode may even be offered. Never the default, never remembered. */
export function pressureAvailable(f: EntryFacts): Availability {
  if (!f.tenantAllows) return { ok: false, reason: "tenant" };
  if (f.keepItSimple) return { ok: false, reason: "keep_it_simple" };
  if (f.sessionsCompleted < 1) return { ok: false, reason: "first_session" };
  return { ok: true };
}

/** A fixed hash of its parts to [0, 1): the same seed and parts always give the same number, in any call order. */
export function hash01(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  for (const ch of parts.join("␟")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const lerp = (r: readonly [number, number] | readonly number[], u: number) => r[0] + (r[1] - r[0]) * u;

export interface PressureDeps {
  /** Fixed per session; the whole schedule is a function of it. */
  seed: string;
  personas: Record<string, PressurePersona | undefined>;
}

export type Glance = "notes" | { panelist: string } | null;

export function createPressure(deps: PressureDeps) {
  let active = false;
  let used = false;
  let cutIns = 0;
  const cutInTurns = new Set<string>();
  let pending: PressureCue | null = null;
  let easeHighlighted = false;

  const coolest = (cue: PressureCue["kind"]) =>
    Object.values(deps.personas).reduce((m, p) => (p && p.cues.includes(cue) ? Math.max(m, clamp(p.coolness)) : m), 0);

  const coolnessOf = (id: string): number => {
    const p = deps.personas[id];
    return active && p ? clamp(p.coolness) : 0;
  };

  return {
    active: () => active,
    /**
     * Begins pressure mode. Needs the student's own explicit choice AND an open door: a click is never inferred.
     * Returns whether it began.
     */
    start(chosen: boolean, facts: EntryFacts): boolean {
      if (chosen !== true || !pressureAvailable(facts).ok) return false;
      active = true;
      used = true;
      return true;
    },
    /** "Ease off": the standard register from the next frame, no remark, no mark (FR-23.25). */
    easeOff() {
      active = false;
      pending = null;
    },
    /** 0 means this head is standard even while the room is in pressure mode. */
    coolness: coolnessOf,
    /** The closing line, once pressure was used at all this session, even if the student eased off. */
    closingLine: (): string | null => (used ? CLOSING_LINE : null),

    /** After an answer ends: a long silence, a quick follow-up, or nothing. Takes no score, by design. */
    afterAnswer(turnId: string): PressureCue | null {
      if (!active) return null;
      const long = coolest("long_silence");
      const quick = coolest("quick_follow_up");
      const u = hash01(deps.seed, turnId, "after");
      let cue: PressureCue | null = null;
      if (u < long) cue = { kind: "long_silence", ms: Math.round(lerp(PRESSURE.longSilenceMs, hash01(deps.seed, turnId, "ms"))) };
      else if (u < long + quick * (1 - long)) cue = { kind: "quick_follow_up" };
      pending = cue;
      return cue;
    },

    /** While an answer runs: at most one cut-in per answer and three per session, at a seeded moment. */
    during(turnId: string, elapsedMs: number): PressureCue | null {
      if (!active || cutInTurns.has(turnId) || cutIns >= PRESSURE.maxCutInsPerSession) return null;
      const c = coolest("cut_in");
      if (c <= 0 || hash01(deps.seed, turnId, "cut") >= c) return null;
      const at = lerp(PRESSURE.cutInAfterMs, hash01(deps.seed, turnId, "cut_at")) * (1 - 0.3 * c);
      if (elapsedMs < at) return null;
      cutInTurns.add(turnId);
      cutIns += 1;
      pending = { kind: "cut_in" };
      return pending;
    },

    /** The cue the room should show on this read, once (like the away line). */
    takeCue(): PressureCue | null {
      const c = pending;
      pending = null;
      return c;
    },

    /** A cold head's note-taking glance or look at a colleague while the student speaks (spec 6.11). */
    glance(id: string, t: number, panelists: string[]): Glance {
      const c = coolnessOf(id);
      if (c <= 0) return null;
      const slot = Math.floor(t / PRESSURE.glanceSlotMs);
      if (t - slot * PRESSURE.glanceSlotMs >= PRESSURE.glanceLengthMs) return null;
      if (hash01(deps.seed, id, slot, "glance") >= c * PRESSURE.glanceChance) return null;
      const others = panelists.filter((p) => p !== id);
      if (hash01(deps.seed, id, slot, "kind") < PRESSURE.notesShare || others.length === 0) return "notes";
      return { panelist: others[Math.floor(hash01(deps.seed, id, slot, "who") * others.length)] };
    },

    /** EC-23.17: true once, after a long silence, so the UI can highlight "Ease off". No escalation, no remark. */
    highlightEaseOff(silentMs: number): boolean {
      if (!active || easeHighlighted || silentMs < PRESSURE.highlightEaseOffAfterMs) return false;
      easeHighlighted = true;
      return true;
    },
  };
}

export type PressureControl = ReturnType<typeof createPressure>;

function clamp(x: number): number {
  return Math.min(1, Math.max(0, x));
}
