/**
 * Focus mode (spec 2.4, FR-23.20): the room full-screen, the page's own chrome hidden. A pure reducer, so the room only
 * has to draw what it is told.
 *
 * Two rules from the UI spec (section 8) are enforced here and not left to the component: nothing M23 adds may cover
 * the question or the answer box, and there is always a way out that does not turn off anything else. The "Ease off"
 * control of pressure mode stays visible in focus mode too (spec 6.11), because a hidden way out is not one.
 */
export interface FocusState {
  on: boolean;
}

export type FocusAction = "enter" | "exit" | "toggle" | "escape";

export const FOCUS_OFF: FocusState = { on: false };

export function focusReduce(s: FocusState, a: FocusAction): FocusState {
  switch (a) {
    case "enter": return { on: true };
    case "exit":
    case "escape": return { on: false };   // Escape only ever leaves, never enters
    case "toggle": return { on: !s.on };
  }
}

export interface FocusView {
  pageChromeHidden: boolean;
  /** Always true: the way out is never hidden. */
  exitVisible: true;
  /** Pressure register: the ease-off control is visible whatever else is hidden. */
  easeOffVisible: boolean;
  /** Always false: focus mode never covers the question or the answer box. */
  coversWork: false;
}

export function focusView(s: FocusState, register: "standard" | "pressure"): FocusView {
  return { pageChromeHidden: s.on, exitVisible: true, easeOffVisible: register === "pressure", coversWork: false };
}
