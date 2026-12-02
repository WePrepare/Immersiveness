# M22 — Immersiveness (the Presence Layer)

Closes the loop from the student back to the interviewer faces: where the student looks changes where the panel looks.
Everything runs in the browser, on device. No backend in v1 (port 8122 reserved, web on 5222).

Spec: `plan_in_depth/M22_Immersiveness.md` · Status: `plan_in_depth/M22_Immersiveness_TODO.md`

```bash
npm install
npm test          # vitest
npm run typecheck
```

Status: started, logic only (about 40% of the requirements, counted 2026-12-03).

- **Built:** data contracts and the cue whitelist, the attention estimator, the calibrator, the director (mutual gaze, staggered panel gaze, away handling), backchannel nods, opt-in pressure mode and the degradation ladder.
- **Not built:** the camera sensor, the consent card, the room hook and the `TalkingHead` props. It has been tested on scripted frames and a simulated person only.
