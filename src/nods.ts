/**
 * Backchannel nods (spec 6.6, FR-23.16). Microphone only, so it works with the camera off. Pure and clock-injected.
 *
 * A listening head may nod when the student has spoken for a while and then pauses briefly, the places where people
 * give such feedback. Chance is scaled by how attentive the head is, each head has a refractory period, and the heads
 * never all nod on one beat. What the student said, or how well, is never an input: only whether they were speaking.
 * "Speaking" is M11's decision (`useTurnTaking`), so the room's own voice never triggers a nod.
 */
export interface NodDeps {
  random: () => number;
  /** Per-head multiplier on the chance of a nod (pressure mode makes it 0.2 for a cold head). Default 1. */
  scale?: (id: string) => number;
}

export const NODS = {
  minSpeechMs: 2000,
  pauseMs: [200, 700],
  refractoryMs: 4000,
  /** Chance of nodding at a pause = attentive x this. */
  chanceScale: 0.6,
  /** How long a nod stays on the cue, so a renderer that polls sees it. */
  showMs: 600,
} as const;

export interface Listener {
  id: string;
  attentive: number;
}

interface PauseState {
  startedAt: number;
  plan: Map<string, number | null>;   // per head: when into the pause to nod, or null for "not this time"
}

export function createNodder(deps: NodDeps) {
  let speechStart: number | null = null;
  let silentSince: number | null = null;
  let pause: PauseState | null = null;
  const lastNod = new Map<string, number>();

  return {
    /** The ids of heads nodding at time `t`. Call every frame; `speaking` is the student's voice activity. */
    step(t: number, speaking: boolean, listeners: Listener[]): Set<string> {
      if (speaking) {
        // A silence longer than the pause window ended the last utterance; this is a new one.
        if (silentSince !== null && t - silentSince > NODS.pauseMs[1]) speechStart = t;
        if (speechStart === null) speechStart = t;
        silentSince = null;
        pause = null;                                    // speaking again: any plan for this pause is void
      } else if (silentSince === null) {
        silentSince = t;
        if (speechStart !== null && t - speechStart >= NODS.minSpeechMs) pause = plan(t, listeners);
      }

      const out = new Set<string>();
      for (const [id, at] of lastNod) if (t - at < NODS.showMs) out.add(id);
      if (pause) {
        for (const [id, offset] of pause.plan) {
          if (offset === null || t - pause.startedAt < offset) continue;
          pause.plan.set(id, null);                      // once per pause
          out.add(id);
          lastNod.set(id, t);
        }
      }
      return out;
    },
  };

  function plan(t: number, listeners: Listener[]): PauseState {
    const p = new Map<string, number | null>();
    for (const l of listeners) {
      const last = lastNod.get(l.id);
      const rested = last === undefined || t - last >= NODS.refractoryMs;
      const wants = deps.random() < l.attentive * NODS.chanceScale * (deps.scale?.(l.id) ?? 1);
      const delay = NODS.pauseMs[0] + (NODS.pauseMs[1] - NODS.pauseMs[0]) * deps.random();
      p.set(l.id, rested && wants ? delay : null);
    }
    return { startedAt: t, plan: p };
  }
}
