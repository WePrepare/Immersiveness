/**
 * Room tone (spec 6.8, FR-23.19): a quiet looped office ambience under the session, about 30 dB below the voices
 * [chosen], ducked to silence while the microphone is open if it affects recognition (to measure). Off by default on
 * phones. This decides the gain; the loop and the audio graph belong to `@ai/core`'s voice path.
 *
 * Needs no camera and no consent. A failure to build the audio graph means no room tone and nothing else (spec 10).
 */
export const ROOM_TONE = {
  /** How far below the voices the tone sits. */
  belowVoicesDb: 30,
  /** Length of the fade in or out, so the tone never switches on or off with a click. */
  fadeMs: 800,
} as const;

/** Off on phones unless the student turns it on, on everywhere else. */
export const roomToneDefault = (device: "desktop" | "phone"): boolean => device !== "phone";

export interface ToneInputs {
  enabled: boolean;
  micOpen: boolean;
  /** The "duck while the microphone is open" setting: on by default until recognition has been measured with the tone. */
  duckWhileMic: boolean;
  /** The voices' own gain, linear. The tone follows it down. Default 1. */
  voiceGain?: number;
}

/** The target gain, linear, 0 when silent. */
export function toneGain(i: ToneInputs): number {
  if (!i.enabled || (i.micOpen && i.duckWhileMic)) return 0;
  const v = i.voiceGain === undefined || !Number.isFinite(i.voiceGain) ? 1 : Math.max(0, i.voiceGain);
  return v * Math.pow(10, -ROOM_TONE.belowVoicesDb / 20);
}

/** The tone's level at unit voice gain: the most it ever reaches, so a full fade takes `fadeMs` whatever the voice gain. */
const FULL = Math.pow(10, -ROOM_TONE.belowVoicesDb / 20);

/** A linear fade toward the target, taking `fadeMs` to cover the full range. Clock-injected; time that does not advance moves nothing. */
export function createToneFader() {
  let level = 0;
  let last: number | null = null;
  return {
    update(t: number, target: number): number {
      const dt = last === null ? 0 : Math.max(0, t - last);
      if (last === null || t > last) last = t;
      const step = (FULL * dt) / ROOM_TONE.fadeMs;
      level = target > level ? Math.min(target, level + step) : Math.max(target, level - step);
      return level;
    },
  };
}
