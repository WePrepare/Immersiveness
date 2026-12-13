/**
 * Spoken backchannels and the note-taking glance (spec 6.4 and 6.6, FR-23.22, P2). Both are standard-register cues:
 * in pressure mode the panel is silent while the student speaks and has its own note glances (`pressure.ts`).
 *
 * The spoken line is a short, fixed acknowledgement at a pause in the student's speech, rarer than a nod. It is chosen
 * from a closed list, never generated, never about what was said, and never about where the student is looking
 * (spec 2.2). "Speaking" is M11's decision, so the room's own voice never triggers one. Pure and seeded: the caller
 * injects `random`. Nothing here reads the camera.
 */
export const SPOKEN = {
  /** The closed list. Adding a line is a spec change. */
  lines: ["mm-hm", "I see"],
  minSpeechMs: 4000,
  pauseMs: [300, 800],
  /** Between any two spoken lines, whichever head says them. */
  refractoryMs: 15000,
  maxPerAnswer: 2,
  /** Chance of a line at a qualifying pause. */
  chance: 0.25,
} as const;

export type SpokenLine = (typeof SPOKEN.lines)[number];

export interface SpokenInputs {
  /** The feature flag, and in particular false under "keep it simple" and in pressure mode. */
  enabled: boolean;
  speaking: boolean;
  /** An interviewer is mid-line: the answer is over, the count starts again, and nobody talks over them. */
  interviewerSpeaking: boolean;
  listeners: { id: string; attentive: number }[];
}

export function createSpoken(deps: { random: () => number }) {
  let speechStart: number | null = null;
  let silentSince: number | null = null;
  let planned: { id: string; line: SpokenLine; at: number } | null = null;
  let lastSaid = -Infinity;
  let thisAnswer = 0;

  return {
    /** Who says what at time `t`, or null. Call every frame. */
    step(t: number, i: SpokenInputs): { id: string; line: SpokenLine } | null {
      if (i.interviewerSpeaking) {
        thisAnswer = 0;
        speechStart = silentSince = null;
        planned = null;
        return null;
      }
      if (i.speaking) {
        if (silentSince !== null && t - silentSince > SPOKEN.pauseMs[1]) speechStart = t;
        if (speechStart === null) speechStart = t;
        silentSince = null;
        planned = null;
        return null;
      }
      if (silentSince === null) {
        silentSince = t;
        const long = speechStart !== null && t - speechStart >= SPOKEN.minSpeechMs;
        if (i.enabled && long && thisAnswer < SPOKEN.maxPerAnswer && t - lastSaid >= SPOKEN.refractoryMs && i.listeners.length > 0) {
          // The most attentive head speaks: it is the one the student is addressing (spec 6.5).
          const head = i.listeners.reduce((a, b) => (b.attentive > a.attentive ? b : a));
          if (deps.random() < SPOKEN.chance) {
            const delay = SPOKEN.pauseMs[0] + (SPOKEN.pauseMs[1] - SPOKEN.pauseMs[0]) * deps.random();
            const line = SPOKEN.lines[Math.min(SPOKEN.lines.length - 1, Math.floor(deps.random() * SPOKEN.lines.length))];
            planned = { id: head.id, line, at: t + delay };
          }
        }
      }
      if (planned && i.enabled && t >= planned.at) {
        const out = { id: planned.id, line: planned.line };
        planned = null;
        lastSaid = t;
        thisAnswer += 1;
        return out;
      }
      return null;
    },
  };
}

/** The standard-register note-taking glance: now and then a head looks down at its notes while the student speaks. */
export const NOTE_GLANCE = {
  /** Once per slot a head may glance. */
  slotMs: 8000,
  chance: 0.3,
  holdMs: 1200,
} as const;

export function createNoteGlance(deps: { random: () => number }) {
  let slotStart: number | null = null;
  let glance: { id: string; until: number } | null = null;
  return {
    /** The id of the head looking down at notes at time `t`, or null. `heads` are the listeners; none glance in pressure mode (it has its own). */
    step(t: number, speaking: boolean, enabled: boolean, heads: string[]): string | null {
      if (!speaking || !enabled || heads.length === 0) {
        slotStart = null;
        glance = null;
        return null;
      }
      if (slotStart === null) slotStart = t;
      if (t - slotStart >= NOTE_GLANCE.slotMs) {
        slotStart = t;
        if (deps.random() < NOTE_GLANCE.chance) {
          const id = heads[Math.min(heads.length - 1, Math.floor(deps.random() * heads.length))];
          glance = { id, until: t + NOTE_GLANCE.holdMs };
        }
      }
      return glance && t < glance.until ? glance.id : null;
    },
  };
}
