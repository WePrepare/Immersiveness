# M23 · Immersiveness (the Presence Layer)

Closes the loop from the student back to the interviewer faces: where the student looks changes where the panel looks. Everything runs in the browser, on device. There is no backend in v1.

Numbered M23 since 2026-12-03. It was drafted as M22, which is Follow Your Goal.

| | |
|---|---|
| Ports | Web 5223 (API 8123 reserved) |
| Spec | `plan_in_depth/M23_Immersiveness.md` |
| Status | `plan_in_depth/M23_Immersiveness_TODO.md`: started, logic only, 56% of the requirements (counted 2026-12-13); nothing in the live interview room uses it yet |

## Run

```bat
npm install
npm test
```

`npm run typecheck` checks types.

## Built

Head-coupled depth, placed voices, the presence questionnaire and study flag, data contracts and the cue whitelist, the attention estimator, the calibrator, the director (mutual gaze, staggered panel gaze, away handling), backchannel nods, opt-in pressure mode, the entry and exit ritual, focus mode, room tone, spoken backchannels and the degradation ladder.

In `@ai/core`, waiting to be used: the camera sensor and its worker (`src/presence/`), and the `TalkingHead` props `gaze`, `nod`, `attentive` and `depth`.

## Not built

The consent card, the room hook in M06, the stereo panner and the room-tone loop. It has been tested on scripted frames and a simulated person only.
