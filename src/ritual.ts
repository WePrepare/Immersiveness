/**
 * Entry and exit (spec 6.9, FR-23.19): a lobby, a deliberate button to enter, the greeting round, and at the end a
 * goodbye from each panelist before the room clears. Pure and clock-injected: the caller passes the time.
 *
 * The greeting is also the calibration (spec 6.3). `calibrating` is true over the middle of each greeting, when the
 * speaking tile is the only thing moving and the student's gaze is on it with high probability, so the calibrator can
 * take its sample then. Each way is under ten seconds [chosen] and skippable from the second session on.
 *
 * Works with or without a camera: nothing here reads the student. In the pressure register the greeting is one
 * panelist (spec 6.11), so there is one calibration point and the explicit check is used instead.
 */
export const RITUAL = {
  /** Each way is capped at this, however many panelists there are. */
  maxMs: 10000,
  greetMs: 2500,
  goodbyeMs: 2000,
  /** The middle of each greeting, as a share of its length, is the calibration sample. */
  calibrationWindow: [0.25, 0.75],
} as const;

export type RitualPhase = "lobby" | "greeting" | "interview" | "closing" | "done";

export interface RitualState {
  phase: RitualPhase;
  /** The panelist greeting or saying goodbye, or null. */
  speaker: string | null;
  /** True over the middle of a greeting only: the calibrator's sample window. */
  calibrating: boolean;
}

export interface RitualOptions {
  panelists: string[];
  /** Pressure register: one panelist greets. */
  pressure?: boolean;
  /** Not the student's first session: the greeting and goodbye may be skipped. */
  returning?: boolean;
}

export function createRitual(opts: RitualOptions) {
  const greeters = opts.pressure ? opts.panelists.slice(0, 1) : opts.panelists;
  const per = (n: number, each: number) => (n === 0 ? 0 : Math.min(each, RITUAL.maxMs / n));
  const greetPer = per(greeters.length, RITUAL.greetMs);
  const byePer = per(opts.panelists.length, RITUAL.goodbyeMs);

  let enteredAt: number | null = null;
  let closedAt: number | null = null;
  let skipGreetAt: number | null = null;
  let skipByeAt: number | null = null;

  return {
    /** The deliberate button. Only the first press counts. */
    enter(t: number) {
      if (enteredAt === null) enteredAt = t;
    },
    /** The interview is over: start the goodbyes. Ignored before the student has entered. */
    close(t: number) {
      if (enteredAt !== null && closedAt === null) closedAt = t;
    },
    /** Skip the greeting or the goodbye in progress. Only a returning student can; for anyone else it does nothing. */
    skip(t: number) {
      if (!opts.returning) return;
      const s = this.state(t);
      if (s.phase === "greeting" && skipGreetAt === null) skipGreetAt = t;
      if (s.phase === "closing" && skipByeAt === null) skipByeAt = t;
    },
    state(t: number): RitualState {
      if (enteredAt === null || t < enteredAt) return { phase: "lobby", speaker: null, calibrating: false };

      const greetEnd = Math.min(enteredAt + greeters.length * greetPer, skipGreetAt ?? Infinity);
      if (t < greetEnd) {
        const idx = Math.min(greeters.length - 1, Math.floor((t - enteredAt) / greetPer));
        const frac = (t - enteredAt - idx * greetPer) / greetPer;
        const [lo, hi] = RITUAL.calibrationWindow;
        return { phase: "greeting", speaker: greeters[idx], calibrating: frac >= lo && frac < hi };
      }

      if (closedAt === null || t < closedAt) return { phase: "interview", speaker: null, calibrating: false };

      const byeEnd = Math.min(closedAt + opts.panelists.length * byePer, skipByeAt ?? Infinity);
      if (t < byeEnd) {
        const idx = Math.min(opts.panelists.length - 1, Math.floor((t - closedAt) / byePer));
        return { phase: "closing", speaker: opts.panelists[idx], calibrating: false };
      }
      return { phase: "done", speaker: null, calibrating: false };
    },
  };
}

export type Ritual = ReturnType<typeof createRitual>;
