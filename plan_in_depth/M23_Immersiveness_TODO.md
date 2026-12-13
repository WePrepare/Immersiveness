# M23 — TODO · Immersiveness (the Presence Layer)

> **Completion: 56%** — 3 of 25 requirements are done (FR-23.6, 23.11, 23.12), 22 are partly done and none is not started. Logic only: nothing real feeds it yet (see §1).
>
> _Method: `(met + ½ × partial) ÷ total`, counted from the requirement rows in §2, 2026-12-13 (now 56%) — the same measure the other modules use. The 2026-12-03 header said 14 partly and 8 not started; the rows in §2 were 15 and 7 (also 3 done), which is 42%, not 40%. Corrected here._

Task list for taking **M23 — Immersiveness** to 100% of [M23_Immersiveness.md](M23_Immersiveness.md).

> **This is the branch that holds the plan.** The `todo` branch carries the
> spec and this list and nothing else, so the module's own history stays
> about its code. Sync it here when something lands.

> **Read this first when starting a session on M23.** It is the running state of
> the module: what is done, what is next, and what is deliberately deferred.
> Update it as things land — a stale list is worse than no list, because the
> next session trusts it.

- **Repo:** `Immersiveness`

Legend: ✅ done · 🟡 partly done · ⬜ not started

---

### 2026-11-13 — the spec was drafted, not agreed

The spec was written in one pass from a two-line brief ("observing eyes, where
the student is looking, and much more to give a real feel"). The team has not
reviewed it. Before any code:

- ⬜ Team reads §2.2 (what must never happen) and §15 (open decisions) and
  answers the open decisions. §15.1 was answered the same day: pressure is
  allowed, as an opt-in mode (spec §6.11, FR-23.23 to 25).
- ⬜ M06's owner agrees to carry out the three pressure cues (`long_silence`,
  `quick_follow_up`, `cut_in`) — the mode is half M06's work.
- ⬜ Guide is told the module exists and that §12's presence study needs real
  students.
- ✅ M23 is in the port table (8123 / 5223, every `PORTS.txt` copy, 2026-12-03). It called
  itself M22 until then: M22 is Follow Your Goal. The other two entries are not needed:
  the master plan (`Phase1`) is the June plan and stops at M19 (M20 to M22 are not in it
  either), and the shell's `module.json` lists the services start.bat runs and checks,
  of which M23 has none in v1. M23 reaches the shell through `@ai/core` and M06's
  `InterviewStage.tsx` (see "Needs from others" below).

---

## 0. Ideas and scouting

Things worth building that did not come from the spec. **New ideas go at the
top of this section.**

- **What already exists, found while drafting (2026-11-13).** The room is
  further along than the brief implies: `@ai/core`'s `TalkingHead` already
  listens (nods now and then) and thinks (glances down and aside), M06's
  `PanelView` already lays the panel out as a call, and the student's tile
  already opens the camera as a private preview. `Avatar_Lab/demo/src/liveliness.ts`
  is the pattern for the director: pure, clock-injected, tested. M23 adds the
  loop from the student back to the faces; it does not rebuild the faces.
- **Not yet scouted:** published work on gaze-contingent virtual interviewers
  and on social-presence questionnaires. The literature figures in the spec
  are from memory and marked **[literature]**; each needs its source before it
  is quoted in the report.

---

## 1. Where the module stands

| | |
|---|---|
| Status | **Started, logic only** (2026-11-14). In this repo: data contracts, the attention estimator, the calibrator (implicit fit, four-corner fallback, refinement), pressure mode (`pressure.ts`: entry gate, seeded cues, persona coolness, ease off, closing line; the director's cold register: stiller face, notes glances, longer holds, 0.2x nods, silent away handling), backchannel nods (mic-only, at pauses; `RoomSnapshot.studentSpeaking` must come from M11 `useTurnTaking`), the degradation ladder (steps down on the speaking head's frame rate, never back up), and the director (mutual gaze, staggered panel gaze, away handling). 155 tests pass; typecheck clean. 2026-12-13 on `feat/room-outputs`: head-coupled depth (`depth.ts`: clamp, smoothing, ease to centre), placed voices (`placedVoices.ts`: pan from live tiles, capped at 0.4), and the presence questionnaire with the counterbalanced study flag (`study.ts`; the item wording is a draft), the entry and exit ritual as a state machine with the greeting as the calibration window (`ritual.ts`), focus mode (`focus.ts`), room-tone gain and fade (`roomTone.ts`), spoken backchannels and the standard-register note glance (`spoken.ts`; they are not on `RoomCues` yet, since adding a cue is a spec change the team has to agree), plus a gate that `src` imports nothing outside itself and never names M18 (AC-23.3). Panel gaze is wired to real heads on branches (2026-12-09, see section 3), not merged. **Tested on scripted frames and a simulated person only: no real camera, no sensor, no consent card; of the `TalkingHead` props only `gaze` exists.** On the simulated person the region accuracy stays above 85% up to about 3 degrees of per-frame gaze noise and drops to 74% at 4 and 48% at 6; real webcam noise is unmeasured. 🟡 below = logic built, nothing real feeds it. |
| Spec | Drafted 2026-11-13; unreviewed. |
| Scope | 25 functional requirements (15 P0, 9 P1, 1 P2), 13 acceptance metrics (6 release-blocking), 18 edge cases. |
| Backend | None planned. |
| Needs from others | `@ai/core`: a `presence/` package and four new `TalkingHead` props. M06: one hook wired into `InterviewStage.tsx`, and `holdLine` honoured. |

---

## 2. Functional requirements

| ID | Requirement | P | State |
|---|---|---|---|
| FR-23.1 | Sensor in a Web Worker, on device, ≤ 15 fps | P0 | 🟡 |
| FR-23.2 | Opt-in with an equal "just the preview" choice | P0 | 🟡 |
| FR-23.3 | Coarse attention target per frame | P0 | 🟡 |
| FR-23.4 | Implicit calibration, explicit fallback, head-only path | P0 | 🟡 |
| FR-23.5 | Quality gating to `unknown` | P0 | 🟡 |
| FR-23.6 | Pure, clock-injected director | P0 | ✅ |
| FR-23.7 | Directed gaze on `TalkingHead` | P0 | 🟡 |
| FR-23.8 | Mutual gaze with human timing | P0 | 🟡 |
| FR-23.9 | Panel gaze | P0 | 🟡 |
| FR-23.10 | Away handling | P0 | 🟡 |
| FR-23.11 | Reaction whitelist | P0 | ✅ |
| FR-23.12 | No feeling inference; shared forbidden-terms check | P0 | ✅ |
| FR-23.13 | Degradation ladder; heads have priority | P0 | 🟡 |
| FR-23.14 | Kill switch, flags, reduced motion, "keep it simple" | P0 | 🟡 |
| FR-23.15 | In-memory bus; nothing stored in practice; nothing to M18 | P0 | 🟡 |
| FR-23.16 | Backchannel nods | P1 | 🟡 |
| FR-23.17 | Head-coupled depth | P1 | 🟡 |
| FR-23.18 | Placed voices | P1 | 🟡 |
| FR-23.19 | Room tone; entry and exit ritual | P1 | 🟡 |
| FR-23.20 | Focus mode | P1 | 🟡 |
| FR-23.21 | Presence questionnaire and study flag | P1 | 🟡 |
| FR-23.22 | Spoken backchannels; note-taking glance | P2 | 🟡 |
| FR-23.23 | Pressure mode, opt-in per session | P1 | 🟡 |
| FR-23.24 | Pressure cues scripted, never from scores or the face | P1 | 🟡 |
| FR-23.25 | "Ease off" control and the closing line | P1 | 🟡 |

---

## 3. Next up, in order

The spec's §14 is the full fourteen-day order (pressure mode is the last two
days, after the standard room works). The first three steps, and why
they come first:

1. 🟡 **Panel gaze from room state alone** (spec day 2–3). Needs no camera and
   no consent. Built 2026-12-09 on `feat/panel-gaze` in four repos and checked
   on real heads in a test page; not yet seen in a live interview. To release,
   in order: Core (`gaze` prop, v0.44.0, tag it); this repo (`panelGaze.ts`);
   M06 (`usePanelGaze`, then pin both in `package.json`; its CI token must be
   able to read this repo); Platform_Shell (alias and stand-in).
2. ⬜ **Sensor worker and debug overlay** (day 1). Everything else waits on
   seeing real `PresenceFrame`s on the lab laptops, including the cost to the
   heads' frame rate.
3. ⬜ **Implicit calibration** (day 5). The riskiest idea in the spec (§15.3);
   find out early whether it fits.

---

### Asks of other repositories (this repo does not edit them)

- **FR-23.1 is partly done:** the sensor's pure half (frame building, gate, throttle, bus) is merged in `@ai/core` ([Platform_Core#16](https://github.com/WePrepare/Platform_Core/pull/16)); the MediaPipe Face Landmarker worker, the client and the browser wiring are in the open [Platform_Core#18](https://github.com/WePrepare/Platform_Core/pull/18). Checked in a browser on a video with a face (loads in about 4.5 s, detects, 8-32 ms a frame), **not on a live webcam**. Still open: a webcam run on the lab laptops (yaw and pitch signs, mirroring, landmark indices, translation units, the cost to the speaking head's frame rate); **the worker must be a classic worker** (an ES-module worker fails: MediaPipe needs `importScripts`), so M06 has to serve it as one, which Vite's dev server does not do by default; and M12's gate thresholds, which are in neither repo, so the gate's numbers are provisional.

- **`@ai/core`:** the `presence/` package (sensor worker, estimator, bus); `TalkingHead` props `nod`, `attentive` and `depth` are built in the open [Platform_Core#17](https://github.com/WePrepare/Platform_Core/pull/17) (v0.45.0) and not yet seen on live heads; the backdrop's smaller shift (`backdropOffset(...)`) is not wired there; a per-speaker stereo panner fed from `panFor(tiles, window)`; a room-tone loop.
- **M06:** host the consent card and the questionnaire (`PRESENCE_ITEMS`, `scorePresence`); log only the study condition and the scores to M19.

---

## 4. Acceptance gates

| ID | Gate | State |
|---|---|---|
| AC-23.1 | Nothing leaves the browser in practice mode | ⬜ |
| AC-23.2 | No cue outside the whitelist; no line mentions gaze | ⬜ |
| AC-23.3 | Nothing flows to M18 | ⬜ |
| AC-23.4 | Sensor off = at least today's room | ⬜ |
| AC-23.5 | Forbidden-terms grep = 0 | ⬜ |
| AC-23.12 | Pressure cues independent of scores; mode never starts unasked | ⬜ |

The seven measured targets (AC-23.6 to AC-23.11, and AC-23.13) need the accuracy run and the
presence study; none can be claimed before then.

---

## 5. Deliberately deferred

- Pressure assigned by anyone other than the student (§15.1).
- Showing the student their own attention data (§15.5) — M12's, if anyone's.
- GD Arena integration — after the interview room works.
- Phones: the sensor stays off there (EC-23.10).
