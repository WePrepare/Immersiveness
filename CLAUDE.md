# M22 Immersiveness — build guide

Read `plan_in_depth/M22_Immersiveness.md` first in every session, then `plan_in_depth/M22_Immersiveness_TODO.md`.
The spec is a one-pass draft the team has not reviewed: settle section 15 before building past the director skeleton.

Rules that are tests, not comments:
1. **Whitelist only** (FR-22.11): the director can produce the cues in `src/types.ts` and no others. None mentions the student's gaze.
2. **No inference of feeling, personality or honesty** (FR-22.12). Forbidden-terms check runs over `src/`.
3. **Pure, clock-injected director** (FR-22.6): no `Date.now()`, no `Math.random()` without an injected source.
4. **Presence data never leaves the page** and is never fed to M18.
5. No backend in v1. Port 8122 is reserved, only 5222 is used.

Sensor, estimator and bus belong in `@ai/core` (`presence/`); this repo holds the director and room components.
Do not edit other repositories: write asks into the TODO.
