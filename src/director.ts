import { createNodder } from "./nods";
import { PRESSURE } from "./pressure";
import type { PressureControl } from "./pressure";
import type { HeadCue, LookAt, PresenceState, RoomCues, RoomSnapshot } from "./types";

/** Time and chance are injected, so the director is a function of its inputs and every rule is a unit test (FR-23.6). */
export interface DirectorDeps {
  now: () => number;
  random: () => number;
  /** Present when the room can be in pressure mode (spec 6.11). Absent, the room is only ever standard. */
  pressure?: PressureControl;
}

/** Spec 6.4, 6.5, 6.7. Every number is [chosen] except where the spec marks a [literature] figure. */
export const DIRECTOR = {
  mutualHoldMs: 400,
  mutualDelayMs: [200, 500],
  mutualProbability: 0.8,
  mutualDurationMs: [2000, 4000],
  averMs: [500, 1500],
  relaxAfterMs: 600,
  staggerMs: [150, 600],
  mutualAttentive: 0.9,
  awayHoldAfterMs: 2000,
  awayLineAfterMs: 8000,
  returnAfterMs: 700,
  holdCapMs: 20000,
} as const;

type Mode = "default" | "waiting" | "mutual" | "averting";

interface HeadState {
  shown: LookAt | null;
  wantKey: string;
  pending: { look: LookAt; at: number } | null;
  mode: Mode;
  startAt: number;
  endAt: number;
  avert: "down" | "aside";
  episode: number | null;
  lostAt: number | null;
}

const lerp = (range: readonly [number, number] | readonly number[], r: number) => range[0] + (range[1] - range[0]) * r;
const lookKey = (l: LookAt) => (typeof l === "string" ? l : `p:${l.panelist}`);

/** Where a head looks before the student's gaze is considered (spec 6.4's table). */
function defaultLook(id: string, room: RoomSnapshot): LookAt {
  if (room.phase === "working_out_reply" && room.speaker === id) return "down";
  if (room.speaker === id) return "student";
  if (room.speaker && room.speaker !== "student" && room.panelists.includes(room.speaker)) {
    return { panelist: room.speaker };
  }
  return "student";
}

function baseAttentive(id: string, room: RoomSnapshot): number {
  if (room.speaker === id) return 0;
  return room.speaker === "student" ? 0.8 : 0.4;
}

export function createDirector(deps: DirectorDeps) {
  const heads = new Map<string, HeadState>();
  const nodder = createNodder({
    random: deps.random,
    scale: (id) => (deps.pressure && deps.pressure.coolness(id) > 0 ? PRESSURE.nodScale : 1),
  });
  let started = false;
  let lastSpeaker: RoomSnapshot["speaker"] = null;
  const away = { since: null as number | null, holdStart: null as number | null, capped: false, lineSaid: false };

  function headState(id: string): HeadState {
    let h = heads.get(id);
    if (!h) {
      h = { shown: null, wantKey: "", pending: null, mode: "default", startAt: 0, endAt: 0, avert: "down", episode: null, lostAt: null };
      heads.set(id, h);
    }
    return h;
  }

  return {
    cues(room: RoomSnapshot, presence: PresenceState | null): RoomCues {
      const t = deps.now();
      const first = !started;
      started = true;
      const speakerChanged = !first && room.speaker !== lastSpeaker;
      lastSpeaker = room.speaker;

      // Panel gaze: each head turns after its own delay, never all on one frame (spec 6.5).
      const n = Math.max(room.panelists.length, 1);
      const spacing = Math.min(60, Math.floor(450 / n));
      const base = speakerChanged ? deps.random() : 0;

      const out: Record<string, HeadCue> = {};
      room.panelists.forEach((id, i) => {
        const h = headState(id);
        const want = defaultLook(id, room);
        const key = lookKey(want);
        if (h.shown === null) {
          h.shown = want;
          h.wantKey = key;
        } else if (key !== h.wantKey) {
          h.wantKey = key;
          if (speakerChanged) {
            const delay = DIRECTOR.staggerMs[0] + Math.floor(base * (450 - spacing * (n - 1))) + spacing * i;
            h.pending = { look: want, at: t + delay };
          } else {
            h.pending = null;
            h.shown = want;
          }
        }
        if (h.pending && t >= h.pending.at) {
          h.shown = h.pending.look;
          h.pending = null;
        }

        // Mutual gaze, for the head the student is looking at (spec 6.4). Only a full calibration names a panelist.
        const p =
          presence && presence.confidence > 0 && presence.target.kind === "panelist" && presence.target.id === id
            ? presence
            : null;
        if (p) h.lostAt = null;
        else if (h.lostAt === null) h.lostAt = t;
        const relax = !p && h.lostAt !== null && t - h.lostAt >= DIRECTOR.relaxAfterMs;

        switch (h.mode) {
          case "default":
            if (p && p.targetSinceMs >= DIRECTOR.mutualHoldMs) {
              const episode = Math.round(t - p.targetSinceMs);
              if (h.episode !== episode) {
                h.episode = episode;
                if (deps.random() < DIRECTOR.mutualProbability) {
                  h.mode = "waiting";
                  h.startAt = t + lerp(DIRECTOR.mutualDelayMs, deps.random());
                }
              }
            }
            break;
          case "waiting":
            if (relax) h.mode = "default";
            else if (t >= h.startAt) {
              const cold = deps.pressure?.coolness(id) ?? 0;
              if (cold > 0 && deps.random() < cold * PRESSURE.notesInsteadOfLook) {
                // A cold interviewer sometimes looks down at their notes instead of returning the student's look.
                h.mode = "averting";
                h.avert = "down";
                h.endAt = t + lerp(DIRECTOR.averMs, deps.random());
                break;
              }
              h.mode = "mutual";
              const longest = cold > 0 ? PRESSURE.mutualUpToMs : DIRECTOR.mutualDurationMs[1];
              h.endAt = t + lerp([DIRECTOR.mutualDurationMs[0], longest], deps.random());
            }
            break;
          case "mutual":
            if (relax) h.mode = "default";
            else if (t >= h.endAt) {
              h.mode = "averting";
              h.endAt = t + lerp(DIRECTOR.averMs, deps.random());
              h.avert = deps.random() < 0.5 ? "down" : "aside";
            }
            break;
          case "averting":
            if (t >= h.endAt) {
              h.mode = "default";
              h.episode = null; // the student may still be looking: the head may return
            }
            break;
        }

        const cold = deps.pressure?.coolness(id) ?? 0;
        // A cold face stays still while listening: attention shows less, in step with how cold this interviewer is.
        const attentive = baseAttentive(id, room) * (1 - cold);
        const glance = cold > 0 && room.speaker === "student" && h.mode === "default"
          ? deps.pressure!.glance(id, t, room.panelists) : null;
        if (glance) {
          out[id] = { lookAt: glance === "notes" ? "down" : { panelist: glance.panelist }, attentive, nod: false };
        } else if (h.mode === "mutual") {
          out[id] = { lookAt: "student", attentive: Math.max(attentive, DIRECTOR.mutualAttentive), nod: false };
        } else if (h.mode === "averting") {
          out[id] = { lookAt: h.avert, attentive, nod: false };
        } else {
          out[id] = { lookAt: h.shown, attentive, nod: false };
        }
      });

      // Backchannel nods (spec 6.6): microphone only, so the camera being off changes nothing. Nobody nods at an empty chair.
      if (room.studentSpeaking !== undefined) {
        const listeners = Object.entries(out).filter(([id]) => room.speaker !== id).map(([id, h]) => ({ id, attentive: h.attentive }));
        const nodding = nodder.step(t, room.studentSpeaking, presence?.target.kind === "away" ? [] : listeners);
        for (const id of nodding) if (out[id]) out[id] = { ...out[id], nod: true };
      }

      // Away handling (spec 6.7). `unknown` never holds anything.
      let holdLine = false;
      let awayLine: RoomCues["awayLine"] = "none";
      const phase = room.phase ?? "idle";
      if (presence?.target.kind === "away") {
        if (away.since === null) {
          away.since = t - presence.targetSinceMs;
          away.holdStart = null;
          away.capped = false;
          away.lineSaid = false;
        }
        const awayMs = presence.targetSinceMs;
        if (away.holdStart === null && !away.capped && awayMs >= DIRECTOR.awayHoldAfterMs && phase === "interviewer_about_to_speak") {
          away.holdStart = t;
        }
        if (away.holdStart !== null && t - away.holdStart >= DIRECTOR.holdCapMs) {
          away.holdStart = null;
          away.capped = true; // the room proceeds as it would today
        }
        holdLine = away.holdStart !== null;
        if (!away.lineSaid && awayMs >= DIRECTOR.awayLineAfterMs && phase !== "student_answering" && phase !== "interviewer_speaking") {
          away.lineSaid = true;
          awayLine = "take_your_time"; // once per absence; read per frame, so this is the one frame it shows
        }
      } else if (away.since !== null) {
        const back = presence && presence.target.kind !== "unknown" && presence.targetSinceMs >= DIRECTOR.returnAfterMs;
        if (!presence || presence.target.kind === "unknown" || back) {
          away.since = null;
          away.holdStart = null;
        } else {
          holdLine = away.holdStart !== null; // returning, but not for 700 ms yet
        }
      }

      const cold = deps.pressure?.active() ?? false;
      if (cold) awayLine = "none";                      // in pressure mode the panel waits and says nothing (spec 6.11)
      return {
        heads: out, holdLine, awayLine, register: cold ? "pressure" : "standard",
        pressure: deps.pressure?.takeCue() ?? null, depth: { x: 0, y: 0 }, pan: {},
      };
    },
  };
}
