# M23 — Immersiveness (the Presence Layer)

> **Master plan reference:** none yet — proposed 2026-11-13, to be added · **Phase:** 3 · **Owner:** to assign · **Depends on:** M06 (the room), M11 (voices, faces, turn-taking), `@ai/core` (`TalkingHead`) · **Shares a sensor with:** M12 · **Feeds:** M06, M12, GD Arena · **Never feeds:** M18
> *"Observing eyes — where the student is looking — and much more, to give a real feel."* This is that module.

**Status of this document.** Drafted in one pass from the team's two-line brief and a read of M06, M11, M12, M18 and `@ai/core`. Every design choice below that the team did not state is this draft's call, and the ones worth arguing about are collected in §15. **2026-11-13, decided by the team:** the room may show pressure, as an opt-in mode (§6.11). The module number M23 is the next free one: M20 is Course Viva and M21 is Rovix.

**Numbers.** Following `docs/ALGORITHMS.md`, every number carries a label: **[chosen]** is a starting value to tune, **[literature]** is a published figure quoted from memory and must be checked against the source before it is cited anywhere, **[measured]** is ours. Nothing here is measured yet.

---

## 1. In one paragraph

A real interview is two-way: the panel sees you, and behaves as if it does. Today the room has faces that talk, listen and think (M06 + M11), but they would behave identically if the student left the chair. M23 closes that loop. A small sensor in the browser turns the camera and microphone into a handful of plain facts — *is the student there, which interviewer are they looking at, are they speaking* — and a director turns those facts into the things a courteous panel does: the person you look at looks back, the others watch whoever is speaking, a nod lands in your pause, the interviewer waits when you step away. Around that sit the things that make a room a room: depth, voices that come from where the faces are, a way in and a way out. It measures behaviour only, runs on the student's device, stores nothing in practice mode, and never tells a student where to look.

---

## 2. Reverse-thinking: the user

### 2.1 What "real" is made of

A student does not say "the gaze model was good". They say one of these, and each maps to a feature:

| What they'd say | What produces it | Section |
|---|---|---|
| *"She looked at me when I looked at her."* | Mutual gaze with human timing | §6.4 |
| *"The other two were actually listening."* | Panel gaze: non-speakers watch the speaker | §6.5 |
| *"He nodded when I made my point."* | Backchannel nods timed to speech pauses | §6.6 |
| *"It waited for me."* | Away handling | §6.7 |
| *"It felt like they were sitting there."* | Head-coupled depth, voices placed in space, room tone | §6.8 |
| *"I was nervous walking in."* | Entry and exit ritual | §6.9 |
| *"It was as tough as the real one."* | Pressure mode, by choice | §6.11 |

The first four need the sensor. The last two do not, and are shipped to everyone, camera or not.

### 2.2 What must never happen

1. **The room comments on the student's eyes.** No "please look at the camera", no interviewer line that mentions looking, ever. A real panel does not say it, and a machine saying it turns practice into surveillance. Where the student looked is M12's to report afterwards, as an observation.
2. **A face stares.** Unbroken eye contact reads as threat within seconds. Every gaze has a maximum hold and an aversion.
3. **A reaction leaks a judgement.** In the standard room there is no frown, no sigh, no glance at a colleague. In pressure mode (§6.11) the panel is cooler and harder, but its behaviour is scripted by the persona and a seeded schedule and is never a response to how good the answer was, because M23 has no basis to judge and M06's design is that no score leaks into the room.
4. **The room gets worse to feel real.** If the sensor costs the faces their frame rate, immersion went down, not up.

### 2.3 The consent moment

The camera tile in M06 today promises "a preview for you alone". M23 changes what the camera does, so it changes the promise, once, at the moment the student turns the camera on:

```
┌──────────────────────────────────────────────────────────────┐
│  Let the panel respond to you?                               │
│                                                              │
│  With this on, the interviewers behave as if they can see    │
│  you: they look back when you look at them, and wait if you  │
│  step away.                                                  │
│                                                              │
│  How:        your camera is read on this device only         │
│  Never:      recorded, uploaded, scored, or used to guess    │
│              how you feel                                    │
│                                                              │
│  [ Yes, respond to me ]        [ Just the preview ]          │
└──────────────────────────────────────────────────────────────┘
```

Both buttons carry equal weight. The answer is remembered per device and changeable from the tile at any time. "Just the preview" leaves the room exactly as it is today.

### 2.4 The room, as the student meets it

```
 lobby            greeting                 interview                    close
┌─────────┐   ┌───────────────┐   ┌──────────────────────────┐   ┌───────────────┐
│ "The    │ → │ each panelist │ → │ speaker large, others    │ → │ thanks, each  │
│ panel   │   │ says hello —  │   │ small, you beside them.  │   │ says goodbye, │
│ is ready│   │ student looks │   │ they look back, watch,   │   │ room empties  │
│ for you"│   │ at each one   │   │ nod, wait                │   │               │
└─────────┘   └───────────────┘   └──────────────────────────┘   └───────────────┘
                 ↑ this is also the gaze calibration (§6.3)
```

---

## 3. Reverse-thinking: the developer

### 3.1 The seven traps

**Trap 1 — Believing webcam gaze is precise.** Appearance-based gaze from a laptop camera is good to a few degrees at best, which is 100–200 px on a laptop screen **[literature]**, and worse with glasses or bad light. *Counter: M23 never uses a gaze point. It classifies gaze into a few large regions (§6.2), each a whole interviewer tile, with hysteresis. Anything finer is refused by design.*

**Trap 2 — Confusing "looking at the interviewer" with "looking at the camera".** On a call these are different directions. M12's eye-contact figure is about the camera, because that is what a remote panel perceives. M23's is about the tile, because that is what the student experiences. *Counter: two named quantities, never merged, and the difference is stated in both specs.*

**Trap 3 — A calibration step that kills the mood.** Chasing five dots before an interview is the opposite of immersion. *Counter: the panel's greeting is the calibration (§6.3). The student looks at each interviewer as they say hello, which is what they would do anyway.*

**Trap 4 — Reactions that are too fast, too exact, or too frequent.** A face that snaps to you the frame you look at it is a security camera. *Counter: every reaction has a human delay, a probability below one, and a refractory period (§6.4).*

**Trap 5 — Putting behaviour in React effects.** Timing logic scattered across components cannot be tested and drifts. *Counter: one pure, clock-injected director (§6.4), in the style of `Avatar_Lab/demo/src/liveliness.ts`, tested without a browser.*

**Trap 6 — Two modules, two MediaPipe instances.** M12 plans the same Face Landmarker. Running it twice halves the frame budget. *Counter: one sensor, built here, living in `@ai/core`, with M12 as a second subscriber (§5, §15.2).*

**Trap 7 — The layer becoming a proctor.** The same signals could be read as integrity evidence. The moment they are, students stop turning the camera on in practice. *Counter: M23 emits nothing to M18, stores nothing in practice mode, and that is an architectural test (AC-23.3).*

### 3.2 The non-obvious hard parts

1. **CPU contention with the heads.** Each `TalkingHead` is a Gaussian-splat render at 30 fps while speaking (15 idle). The sensor shares the same GPU. The heads always win; the sensor degrades first (§6.10).
2. **Tile geometry moves.** The speaker tile is large and the others small, and they swap. Region boundaries must be read from the live layout each frame, in screen coordinates, not baked at calibration.
3. **Gaze has to be turned into a head, not just eyes.** Eyes-only gaze on a 3D head looks wrong beyond about 15° **[chosen]**; the head has to follow, later and slower, as a person's does.
4. **Nods are timed to speech, and the room hears itself.** M11 already separates the student's voice from echo of the interviewer's. Backchannels must use that same decision, not a second voice detector.
5. **Proving it worked.** "Feels real" needs a measure. §12 defines one, and it needs real students.

---

## 4. Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-23.1 | Presence sensor runs in a Web Worker on the student's device, at most 15 fps; no frame or landmark leaves the browser | P0 |
| FR-23.2 | Opt-in per device with an equal-weight "just the preview" choice; one-click off; the room is fully usable without it | P0 |
| FR-23.3 | Classify attention per frame into a coarse target: a panelist, self, workspace, off-screen, away, or unknown | P0 |
| FR-23.4 | Calibrate implicitly during the panel greeting; explicit fallback; without calibration fall back to head-pose-only targets | P0 |
| FR-23.5 | Quality gating: poor light, framing or frame rate yields `unknown`, never a guess | P0 |
| FR-23.6 | One pure, clock-injected director maps room state and presence to cues | P0 |
| FR-23.7 | `TalkingHead` accepts a directed gaze; eyes lead, head follows | P0 |
| FR-23.8 | Mutual gaze with a human delay, a bounded hold and an aversion | P0 |
| FR-23.9 | Panel gaze: non-speaking panelists watch the speaker, and watch the student while the student answers | P0 |
| FR-23.10 | Away handling: the next interviewer line is held while the student is away, with at most one neutral spoken line | P0 |
| FR-23.11 | Reaction whitelist: only cues in §6.4 exist; none references the student's gaze, and none expresses a judgement | P0 |
| FR-23.12 | No inference of feeling, personality or honesty; shares M12's forbidden-terms check | P0 |
| FR-23.13 | Degradation ladder driven by measured frame time; the heads' frame rate has priority over the sensor | P0 |
| FR-23.14 | Kill switch and per-feature flags; honours `prefers-reduced-motion` and a student "keep it simple" setting | P0 |
| FR-23.15 | Presence states offered on one typed, in-memory bus; nothing stored or sent in practice mode; nothing to M18 ever | P0 |
| FR-23.16 | Backchannel nods timed to the student's speech pauses (microphone only; works without a camera) | P1 |
| FR-23.17 | Head-coupled depth: the view into the room shifts slightly with the student's head | P1 |
| FR-23.18 | Placed voices: each interviewer's voice comes from the side of the screen their tile is on | P1 |
| FR-23.19 | Room tone, and an entry and exit ritual | P1 |
| FR-23.20 | Focus mode: the room full-screen, page chrome hidden | P1 |
| FR-23.21 | Presence questionnaire and an on/off study flag, for the evaluation in §12 | P1 |
| FR-23.22 | Spoken backchannels ("mm-hm") and a note-taking glance | P2 |
| FR-23.23 | Pressure mode: an opt-in room register with a cooler, harder panel, chosen per session and never the default | P1 |
| FR-23.24 | Pressure cues come from the persona and a seeded schedule only; never from the answer's evaluation, and never from the student's face | P1 |
| FR-23.25 | "Ease off" control in the room returns to the standard register at once; a closing line says the pressure was scripted | P1 |

25 requirements: 15 P0, 9 P1, 1 P2.

---

## 5. Architecture and data contracts

Everything runs in the browser. M23 has **no backend** in v1 (§15.4).

```
 camera ─► PresenceSensor (Web Worker, MediaPipe Face Landmarker)
              │  PresenceFrame, ≤15 fps
              ▼
           PresenceEstimator ◄── live tile rectangles (from the room's layout)
              │  PresenceState (smoothed, with hysteresis)
              ▼
 room state ─► Director (pure, clock-injected) ◄── speech activity (M11's own decision)
 (M06: who     │  RoomCues, per frame
  speaks,      ├─► TalkingHead  lookAt / nod / attentive      (@ai/core)
  whose turn)  ├─► room audio   pan, room tone                 (@ai/core voice)
               ├─► room view    depth offset, focus mode       (M23 components)
               └─► M06          hold_line / release_line
           PresenceState ─► in-memory bus ─► M12 (second subscriber, when built)
```

**Where the code lives.**

| Piece | Home | Why |
|---|---|---|
| Sensor, estimator, bus | `@ai/core` (`presence/`) | M12 and GD Arena need the same sensor; one instance per page |
| `TalkingHead` gaze, nod and depth props | `@ai/core` | The component already lives there |
| Director, room components, consent card, study flag | this repo, `@ai/m20-immersiveness` | The behaviour is the module |
| Wiring into the interview screen | M06 (`InterviewStage.tsx`) | M06 owns the room; it imports one hook |

```ts
/** What the sensor emits per frame. Never leaves the page. */
interface PresenceFrame {
  t: number;                       // ms since session_t0 (M12 §6.6's clock)
  facePresent: boolean;
  faceCount: number;
  headYawDeg: number; headPitchDeg: number; headRollDeg: number;
  headOffset: { x: number; y: number; z: number };   // from the camera, normalised; drives depth
  eyeDir: { x: number; y: number } | null;           // iris-in-eye offset, uncalibrated
  quality: { ok: boolean; reason?: "lighting" | "framing" | "fps" };
}

type AttentionTarget =
  | { kind: "panelist"; id: string }   // looking at this interviewer's tile
  | { kind: "self" }                   // their own tile
  | { kind: "workspace" }              // question, notes, code box
  | { kind: "offscreen" }              // present, looking elsewhere
  | { kind: "away" }                   // no face
  | { kind: "unknown" };               // gated out, uncalibrated, or sensor off

interface PresenceState {
  target: AttentionTarget;
  targetSinceMs: number;               // how long the current target has held
  confidence: number;                  // 0..1
  calibration: "full" | "head_only" | "none";
  speaking: boolean;                   // from M11's turn-taking, not recomputed
}

/** What the director tells one head, per frame. */
interface HeadCue {
  lookAt: "student" | { panelist: string } | "down" | "aside";
  attentive: number;                   // 0..1, scales nod likelihood and brow lift
  nod: boolean;                        // true on the frame a nod starts
}

interface RoomCues {
  heads: Record<string, HeadCue>;      // by panelist id
  holdLine: boolean;                   // M06 should not start the next line yet
  awayLine: "none" | "take_your_time"; // at most once per absence
  register: "standard" | "pressure";   // §6.11; echoed so M06 and the UI agree
  pressure: PressureCue | null;        // pressure mode only; M06 decides whether to act
  depth: { x: number; y: number };     // view offset, already clamped and smoothed
  pan: Record<string, number>;         // -1..1 per panelist
}

/** Things only M06 can carry out (it owns the lines and the clock). */
type PressureCue =
  | { kind: "long_silence"; ms: number }     // let the pause after an answer hang
  | { kind: "cut_in" }                       // the interviewer may interject (M11 barge-in)
  | { kind: "quick_follow_up" };             // no beat before the next question

/** The one thing M06 imports. */
function useRoomPresence(room: RoomSnapshot, options?: PresenceOptions): {
  cues: () => RoomCues;                // read per frame, no re-render
  state: () => PresenceState;
  consent: "unset" | "respond" | "preview";
  setConsent(next: "respond" | "preview"): void;
};
```

`RoomSnapshot` is what M06 already knows: the panel, who is speaking, whose turn it is, whether the reply is being worked out, and each tile's rectangle.

---

## 6. The behaviour in detail

### 6.1 The sensor

MediaPipe Tasks Face Landmarker (with blendshapes and the facial transformation matrix) via WASM and WebGL, in a Web Worker, fed frames from the camera stream the student's tile already opens. Target 15 fps, floor 8 **[chosen, matching M12 §6.5]**. Head pose comes from the transformation matrix; eye direction from the iris landmarks relative to the eye corners. The model is fetched and cached on first use, and only after consent.

### 6.2 Attention regions

Gaze is mapped to a screen point only as an intermediate, then immediately classified:

```
point inside a panelist tile, grown by 15% [chosen]   → panelist(id)
point inside the student's own tile                   → self
point inside the question / notes / code area         → workspace
point outside the window by more than 10° [chosen]    → offscreen
no face for 1.0 s [chosen]                            → away
quality gate failed, or sensor off                    → unknown
```

A target changes only after the new one has held for 250 ms **[chosen]**, so a saccade across a tile is not an event. With `head_only` calibration only `offscreen`, `away`, `unknown` and a single merged "on screen" are produced, and the per-panelist behaviours in §6.4 fall back to their non-sensor defaults.

### 6.3 Calibration without a calibration screen

M06's opening already has every panelist say hello in turn, each in their own tile. During each greeting the speaking tile is the only thing moving on screen, so the student's gaze is on it with high probability. The estimator records the median eye and head vector over the middle of each greeting and fits a per-session affine map from that vector to screen position.

- Three panelists give three points, which is enough for an affine fit only if they are not collinear; the column layout often is. So the student's own tile and the question appearing are used as a fourth and fifth point **[to validate — §15.3]**.
- Fit residual above threshold, or fewer than three usable points → `head_only`.
- A one-interviewer session has no panel greeting: it uses the explicit fallback, a four-corner "glance at each corner" framed as a camera check, skippable.
- The map is refined during the session whenever a strong prior exists (a panelist starts speaking and the gaze lands within its grown tile).

### 6.4 The director, and mutual gaze

A pure function of `(room, presence, now)` plus a small state, with an injected clock and seeded randomness, so every rule below is a unit test.

Default look target per head, before the student's gaze is considered:

| Head's role right now | Looks at |
|---|---|
| Speaking | The student, with brief aversions |
| Listening, student is answering | The student |
| Listening, a colleague is speaking | That colleague's tile, glancing to the student |
| Working out the reply | Down and aside (existing `thinking`) |

Then mutual gaze, for the head the student is looking at:

```
student's target becomes panelist P and holds 400 ms [chosen]
  → after a further 200–500 ms [chosen], with probability 0.8 [chosen]:
      P looks at the student, attentive rises
  → P holds for 2–4 s (mutual gaze is comfortable for about 3 s [literature]),
      then averts for 0.5–1.5 s [chosen], then may return
  → the student looks away: P relaxes to its default after 600 ms [chosen]
```

Baseline proportions when no sensor is present: a listener looks at the speaker most of the time, a speaker at the listener rather less **[literature — Argyle; check the figures before quoting]**. These set the default aversion rates.

The existing random saccades in the faces stay, as small noise added on top of the directed target, so eyes are never perfectly still.

**The whitelist.** In the standard register the director can produce exactly these cues and no others: look at the student, look at a colleague, look down, look aside, nod, raise attentiveness, hold the next line, say the one away line. Pressure mode adds the short list in §6.11 and nothing else. In neither register is there a free-text channel from an LLM into the face, or any cue chosen from the answer's score. Adding a cue is a spec change.

### 6.5 Panel gaze

When the speaker changes, each other head turns to the new speaker's tile after its own delay of 150–600 ms **[chosen]**, never all on the same frame. Direction is computed from the live tile rectangles, so it stays right when the tiles swap size. While the student answers, all heads default to the student; the one the student is addressing (their attention target) gets the higher `attentive` value and so most of the nods.

### 6.6 Backchannel nods

Microphone only, so it works with the camera off. A nod is offered when the student has spoken for at least 2 s and then pauses for 200–700 ms **[chosen; backchannels cluster at such pauses — literature]**, with probability scaled by `attentive`, and a refractory period of 4 s per head **[chosen]**. The "student is speaking" decision is M11's (`useTurnTaking`), so the room's own voice never triggers a nod.

### 6.7 Away handling

```
away for 2 s [chosen] while the interviewer is about to speak
   → holdLine = true; the head waits, looking at the student's place
away for 8 s [chosen]
   → one spoken line, once per absence: "Take your time."
student returns (face present 700 ms [chosen])
   → holdLine = false; the line begins after a 500 ms beat
away while the student's own answer is open, or while the interviewer is mid-line
   → nothing. The line finishes; the student's turn is theirs to use.
```

M06 decides whether to honour `holdLine` (it owns the session clock and its pause budget). The hold is capped at 20 s **[chosen]**, after which the room proceeds as it would today. With `unknown` (sensor off or gated out) nothing is ever held.

### 6.8 Depth, placed voices, room tone

- **Depth.** `headOffset` shifts each `TalkingHead` camera by a few centimetres, opposite to the student's movement, and shifts the office backdrop less, so the head has parallax against the room. Clamped to ±3 cm **[chosen]**, smoothed with a 150 ms time constant **[chosen]**, off under `prefers-reduced-motion`.
- **Placed voices.** Each interviewer's audio passes through a stereo panner set from their tile's horizontal position, limited to ±0.4 **[chosen]** so it reads on laptop speakers and is not lopsided on headphones.
- **Room tone.** A quiet looped office ambience under the session, about 30 dB below the voices **[chosen]**, ducked to silence while the microphone is open if it affects recognition (to measure). Off by default on phones.

### 6.9 Entry and exit

A short lobby ("The panel is ready for you") with the camera and microphone check already in it, a deliberate button to enter, the greeting round (§6.3), and at the end a goodbye from each panelist before the room clears. Under ten seconds each way **[chosen]**, and skippable from the second session on.

### 6.10 Quality gating and the degradation ladder

Gating reuses M12 §6.5's thresholds (face too small, too dark, backlit, under 8 fps) so the two modules agree on what "can't see you" means. A gate failure yields `unknown`; the room falls back to its non-sensor behaviour without any visible change, and a small note on the student's tile says why after 20 s.

The ladder, driven by the heads' measured frame time:

| Step | Trigger | Action |
|---|---|---|
| 0 | Heads at target frame rate | Sensor at 15 fps, all features |
| 1 | Speaking head under 24 fps for 3 s **[chosen]** | Sensor to 8 fps; depth off |
| 2 | Still under | Sensor to head-pose only, 5 fps |
| 3 | Still under | Sensor off for the session; microphone-only features remain |

Steps only go down within a session, never back up, to avoid oscillation.

### 6.11 Pressure mode

Real panels are not always warm. Some interviews are run cold on purpose, and a student who has only practised with a kind panel meets that for the first time when it counts. Pressure mode is a second **register** for the same room: the same sensor, the same director, a different table of defaults.

**How it is entered.** Chosen by the student on the session's start screen, per session, with a plain description of what will be different. Never the default, never remembered as the default, not offered on a student's first session **[chosen]**, and unavailable when "keep it simple" is on. A tenant can disable it.

**What changes.** Every row is something an interviewer does, not something an interviewer feels:

| Behaviour | Standard | Pressure | Carried out by |
|---|---|---|---|
| Nods while the student speaks | Offered at pauses | Rare: probability × 0.2 **[chosen]** | M23 |
| Face while listening | Slight brow lift with attention | Still; no brow lift | M23 |
| Mutual gaze | Returns your look, then averts | Holds longer (up to 5 s **[chosen]**), or looks down at notes instead | M23 |
| Note-taking glance | Occasional | Frequent, including mid-answer | M23 |
| Panel gaze | Watches the speaker | Sometimes looks at a colleague while the student speaks | M23 |
| Silence after an answer | A beat | Left to hang, 3–6 s **[chosen]** | M06, on a `long_silence` cue |
| Follow-ups | After a beat | Immediate | M06, on `quick_follow_up` |
| Interjection | None | The interviewer may cut in on a long answer | M06 + M11 barge-in, on `cut_in` |
| Away handling | Waits, "Take your time" | Waits, says nothing | M23 |
| Clock | Hidden or quiet | A wall clock in the room | M23 component |
| Entry | Greeting round | Shorter; one panelist speaks | M06 |

**The rule that makes it safe to build: pressure is scripted, not earned.** Which cue fires and when comes from the persona file (how cold this interviewer is) and a schedule seeded per session. It does not read M13's scores, M05's ability estimate, or anything about the student's face beyond the attention target the standard room already uses. A strong answer and a weak one get the same cold room. This keeps M06's no-leak rule intact, means M23 still judges nothing, and is honest: a real stress interview is also a script.

**Limits that hold in pressure mode too.**
- No interviewer line mentions where the student is looking (§2.2, item 1).
- No inference of how the student feels, and so no "backing off because they look upset" either: the student controls the level, not the camera.
- No mockery, raised voices, or personal remarks. The pressure is in pace, silence and coolness. What the interviewers *say* stays M06's, under its own guards.
- At most one `cut_in` per answer and three per session **[chosen]**.

**Getting out.** An "Ease off" control stays visible in the room. One click returns to the standard register from the next frame, with no remark from the panel and no mark on the session. The session's close always includes one line from M23, outside the interviewers' voices: the panel was asked to be tough in this session, and its manner was not a response to the answers.

**Persona files.** Each interviewer gains a `pressure` block: a coolness level (0–1) scaling the table above, and which of the three M06 cues that persona uses. A persona without the block behaves in the standard register even in pressure mode, so the panel can mix.

**A shorter calibration.** The pressure entry has one panelist speaking, so the greeting gives one calibration point, not three. Pressure sessions therefore use the explicit four-corner check (§6.3), or run `head_only`.

---

## 7. Interfaces with other modules

| Module | Direction | What |
|---|---|---|
| `@ai/core` | changes needed | `presence/` (sensor, estimator, bus); `TalkingHead` gains `lookAt`, `nod`, `attentive`, `depth`; voice gains a per-speaker panner |
| M06 | M06 imports M23 | `useRoomPresence`; passes cues to `PanelView`; honours `holdLine`; hosts the consent card on the student's tile; lobby and close |
| M11 | M23 reads | Who is speaking; the student-is-speaking decision; face frames (untouched — gaze is layered on, as `Liveliness` does) |
| M12 | M12 subscribes later | The same `PresenceFrame` stream, for its own features. M12's eye-contact figure stays camera-based and needs its own explicit calibration |
| M18 | none | By rule. If proctored mode ever wants presence signals, it takes them from M12 under its own consent, not from here |
| GD Arena | later | Same sensor and director; "who is the student addressing" matters even more among peers |
| M19 | via M06's event log | Only the study flag and the questionnaire answers |

---

## 8. UI specification

**Components:** `PresenceConsentCard` · `Lobby` · `RoomFocusMode` · `PresenceNote` (the "I can't see you clearly" line on the student's tile) · `PresenceSettings` (respond / preview, keep it simple, room tone) · `PresenceQuestionnaire` · `PresenceDebugOverlay` (development only: the fitted regions, the current target, the cue stream).

**Rules:**
1. Nothing M23 adds may cover the question or the answer box.
2. No indicator shows the student where the system thinks they are looking, outside the debug overlay. Seeing it would make them perform for it.
3. The student's tile says, in words, which mode is on: "The panel can respond to you" or "Only you see this".
4. Every feature has a way off that does not turn off the others.
5. No feeling-words anywhere in copy, cue names or code, as in M12.

---

## 9. Edge cases

| ID | Case | Behaviour |
|---|---|---|
| EC-23.1 | No camera, or "just the preview" | Non-sensor defaults; nods, placed voices, room tone, ritual still work |
| EC-23.2 | Calibration fails | `head_only`; per-panelist mutual gaze off, panel gaze and away handling on |
| EC-23.3 | Backlit or dark | `unknown`; note on the tile after 20 s |
| EC-23.4 | Glasses with glare | Eye direction unreliable → `head_only` for the session |
| EC-23.5 | Second monitor; the student reads the JD there | `offscreen`, which triggers nothing. Only `away` holds a line |
| EC-23.6 | Student looks down to write notes or code | `workspace` or `offscreen`; heads keep their defaults; no reaction |
| EC-23.7 | Two faces in frame | Nearest and largest face is the student; no cue changes; nothing is recorded |
| EC-23.8 | Student leaves mid-answer | Nothing from M23; M06's existing silence handling applies |
| EC-23.9 | Window resized or tiles swap | Regions re-read from layout on the next frame |
| EC-23.10 | Phone | Sensor off by default (small tiles make regions meaningless); depth off; ritual and nods on |
| EC-23.11 | Low-end laptop | The ladder (§6.10) |
| EC-23.12 | `prefers-reduced-motion` | Depth off, head turns shortened, nods kept |
| EC-23.13 | Student has a visual impairment, strabismus or nystagmus, or does not make eye contact | "Keep it simple" turns off all gaze-contingent behaviour; heads then use the fixed defaults, which never depend on the student's eyes |
| EC-23.14 | Tab hidden | Sensor paused; `unknown`; nothing held |
| EC-23.15 | Camera turned off mid-session | Immediate `unknown`; worker stopped; no penalty and no remark |
| EC-23.16 | Pressure mode with no camera | Works: everything in §6.11 except the gaze rows is driven by room state and the schedule |
| EC-23.17 | Student goes silent for long in pressure mode | No escalation. After 20 s **[chosen]** of silence the "Ease off" control is highlighted once; M06's own silence handling applies |
| EC-23.18 | M11 barge-in unavailable | `cut_in` is dropped; the rest of the mode runs |

**EC-23.13 is not optional.** A room that rewards eye contact with warmth quietly penalises students who cannot or do not give it. The fixed defaults must be good enough that turning the sensor off costs nothing but the mutual-gaze effect.

---

## 10. Failure modes and fallbacks

| Failure | Fallback | Student sees |
|---|---|---|
| MediaPipe fails to load | Sensor off for the session | "The panel can't respond to you on this device" on the tile |
| Worker crashes mid-session | `unknown`; one restart attempt, then off | Nothing, or the same note |
| Estimator produces a flapping target | Hysteresis; if still flapping, `head_only` | Nothing |
| Director throws | Cues frozen to defaults; error logged | Faces behave as they do today |
| Audio graph fails to build | Voices play unpanned, no room tone | Nothing |
| `@ai/core` older than the gaze props | Feature-detect; M23 no-ops | Today's room |

The rule across all of them: **the worst case is today's room.**

---

## 11. Performance budget

| Operation | Budget | Where |
|---|---|---|
| Sensor inference | ≤ 15 ms per frame at 15 fps **[chosen; to measure on the lab laptops]** | Worker |
| Estimator + director | ≤ 0.3 ms per frame **[chosen]** | Main thread |
| Gaze-to-reaction latency | 200–900 ms by design; never under 200 **[chosen]** | — |
| Cost to the speaking head | No more than 2 fps lost **[chosen]** | — |
| Model download | One-time, cached; only after consent | — |
| Server cost | None | — |

---

## 12. Test plan

**Unit (no browser).** The director against scripted timelines: mutual gaze begins inside its delay window and never before; no hold exceeds its maximum; heads never all turn on one frame; no nod during the interviewer's own speech; `holdLine` is never set under `unknown`; the away line is said at most once per absence. The estimator against recorded `PresenceFrame` traces: hysteresis, region classification, calibration fit and its failure path.

**Region accuracy.** Ten people, three lighting conditions, looking at named tiles on cue: fraction of frames classified to the right region. Target ≥ 85% for panelist-versus-panelist with full calibration **[chosen]**; below that the feature ships as `head_only`.

**Whitelist and privacy [GATES].** An architectural test that no module under `presence/` or this repo performs a network request or a storage write of presence data in practice mode. The M12 forbidden-terms grep, extended to this repo. A test that the cue type has no member outside §6.4.

**Pressure mode.** Scripted-timeline tests that the cue schedule is identical for two sessions with the same seed and opposite evaluation results (the no-leak proof); that the caps on `cut_in` hold; that "Ease off" takes effect within one frame; that the mode cannot start without the explicit choice. In the presence study, an optional third session for volunteers, with two extra items: how close it felt to a tough real interview, and whether they would use it again.

**Robustness.** The ladder under CPU throttling: the speaking head stays at or above 24 fps.

**The presence study [the acceptance criterion that matters].** Within-subject, each student does two short sessions, one with M23 on and one off, order counterbalanced. After each: a short presence questionnaire (social-presence items such as "It felt like the interviewers were aware of me", 1–7) plus one free-text question. Primary outcome: the paired difference in the social-presence score. Secondary: whether students say they would practise again, and M12's camera eye-contact figure with the layer on versus off (does a responsive panel change where students look?). Sample size to be set with `docs/sample_size_sim.py`, as for the M13 pilot. **No such study has been run; nothing in this document is evidence that the layer works.**

**Manual QA (10 min).** Enter through the lobby; look at each panelist during the greeting; in the interview, look at a listening panelist and confirm they look back and then look away; look at a second one; step out of frame before a question and confirm the wait and the single line; cover the camera and confirm the room carries on; switch to "just the preview" and confirm nothing reacts.

---

## 13. Metrics and acceptance gates

| ID | Metric | Target |
|---|---|---|
| AC-23.1 **[GATE]** | No frame, landmark or presence state leaves the browser in practice mode | architectural test |
| AC-23.2 **[GATE]** | No cue outside the whitelist; no interviewer line mentions the student's gaze | type test + grep |
| AC-23.3 **[GATE]** | Nothing flows from M23 to M18 | architectural test |
| AC-23.4 **[GATE]** | With the sensor off, the room is at least today's room | regression test against M06 |
| AC-23.5 **[GATE]** | No feeling-inference terms in code or copy | CI grep = 0 |
| AC-23.6 | Region accuracy, panelist vs panelist, full calibration | ≥ 85% |
| AC-23.7 | Implicit calibration succeeds (reaches `full`) | ≥ 70% of panel sessions **[chosen]** |
| AC-23.8 | Speaking-head frame rate with the layer on | ≥ 24 fps on the reference laptop |
| AC-23.9 | Social-presence score, layer on vs off | higher, paired, pre-registered test |
| AC-23.10 | Students who leave "respond to me" on after trying it | ≥ 70% **[chosen]** |
| AC-23.11 | Reports of the panel feeling "creepy" or "staring" in free text, standard register | < 10% **[chosen]** |
| AC-23.12 **[GATE]** | Pressure cues are independent of evaluation results, and the mode never starts without the student's explicit choice | seeded-schedule test + UI test |
| AC-23.13 | Students who tried pressure mode and would use it again | ≥ 60% **[chosen]** |

---

## 14. Build order

| Day | Task |
|---|---|
| 1 | Sensor worker in `@ai/core`: Face Landmarker, `PresenceFrame`, quality gate, debug overlay |
| 2 | `TalkingHead` `lookAt` (eyes lead, head follows) and `nod`; unit-tested pose maths |
| 3 | Director skeleton: role defaults and panel gaze (§6.4 table, §6.5) — no sensor needed yet |
| 4 | Estimator: regions from live tile rectangles, hysteresis, `head_only` path |
| 5 | Implicit calibration during the greeting; explicit fallback; accuracy harness |
| 6 | Mutual gaze with timing and aversion; whitelist type; scripted-timeline tests |
| 7 | Away handling with M06 (`holdLine`); consent card; settings |
| 8 | Degradation ladder; failure fallbacks; the privacy and whitelist gates in CI |
| 9 | Backchannel nods; placed voices; room tone |
| 10 | Depth; lobby and close; focus mode |
| 11 | Region-accuracy run on real people; tune the [chosen] numbers |
| 12 | Questionnaire, study flag, and the presence study protocol for the guide |
| 13 | Pressure register in the director: the §6.11 table, seeded schedule, persona `pressure` block, the no-leak test |
| 14 | Pressure mode with M06: start-screen choice, `long_silence` / `quick_follow_up` / `cut_in`, "Ease off", the closing line, wall clock |

Day 3 is deliberately before the sensor is useful: panel gaze from room state alone already makes the room feel more alive, and it is the demo if the sensor slips.

---

## 15. Open decisions

1. **Is "real" allowed to include pressure?** *Decided 2026-11-13: yes, as an opt-in mode (§6.11).* Still open inside it: whether a placement officer may assign a pressure session (this draft says only the student chooses), and whether M06 accepts the three cues it would have to carry out.
2. **Who owns the sensor?** Proposal: built under this module, shipped in `@ai/core`, M12 subscribes. The alternative is M12 owns it and M23 waits, which stalls this module on one with no code.
3. **Does implicit calibration actually fit?** The collinear-tiles problem (§6.3) is real. Day 5 answers it; if the fit is poor, the fallback is the four-corner check for everyone, at some cost to the entry.
4. **Any backend at all?** Proposal: none. Ports 8123 (backend) and 5223 (standalone demo) should be reserved in `PORTS.txt` regardless, with only 5223 used.
5. **Does the student ever see their own presence data?** This draft says no: M23 shows nothing and stores nothing, and M12 is the place for after-session observations. Showing "you looked at Meghna 60% of the time" is M12's call, under M12's validity rules.
6. **Module number and master-plan entry.** Settled 2026-12-03: **M23**. M22 is Follow Your Goal (2026-11-13), which took the number first; this module called itself M22 until then. Ports 8123 / 5223 are in every `PORTS.txt`; the master plan (`Phase1`) and the platform shell's module list still need the entry.
7. **The 3D heads' licence and the `emotion` prop.** The upstream avatar library exposes an `emotion` prop (happy / sad / thinking). M23 does not use it, by FR-23.11; confirm nobody else wires it to a model's output.
