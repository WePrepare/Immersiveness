/**
 * The presence questionnaire and the study flag (spec 12, FR-23.21). Pure: nothing here is sent or stored. Where the
 * answers go afterwards is M19's event log, and only the flag and these answers go there (spec 7).
 *
 * The items ask about the room's awareness and the sense of company, never about the student's own state, so the
 * forbidden-terms check (FR-23.12) holds for the copy as well as the code. The wording is a draft: the team and the
 * literature (social-presence scales) have not reviewed it. Only the first item is quoted from the spec.
 */
export const SCALE = { min: 1, max: 7 } as const;

export const ITEMS: readonly { id: string; text: string }[] = [
  { id: "aware", text: "It felt like the interviewers were aware of me." },
  { id: "together", text: "It felt like the interviewers were in the room with me." },
  { id: "attention", text: "The interviewers seemed to pay attention to what I said." },
  { id: "people", text: "It felt like talking with people, not watching a video." },
  { id: "real", text: "The panel behaved the way people in a real interview would." },
];

export const FREE_TEXT_PROMPT = "Is there anything about the panel's manner that stood out, good or bad?";

export type Condition = "layer_on" | "layer_off";

/** The design is within-subject with the order counterbalanced: even participants start with the layer on, odd with it off. */
export function conditionOrder(participantIndex: number): [Condition, Condition] {
  if (!Number.isInteger(participantIndex) || participantIndex < 0) throw new RangeError("participantIndex must be a whole number, 0 or more");
  return participantIndex % 2 === 0 ? ["layer_on", "layer_off"] : ["layer_off", "layer_on"];
}

/** The `killSwitch` input of `resolveFeatures` for a study condition: the "off" session is the room as it is without M23. */
export const killSwitchFor = (c: Condition): boolean => c === "layer_off";

export type Answers = Record<string, number>;

export interface Scored {
  /** Mean of the items, 1 to 7. */
  score: number;
  answered: number;
}

/**
 * The social-presence score for one session, or null when it cannot be scored: an item missing, an unknown item, or a
 * value off the scale. A partial questionnaire is not averaged, because a missing item would bias the paired difference.
 */
export function score(answers: Answers): Scored | null {
  const ids = new Set(ITEMS.map((i) => i.id));
  for (const k of Object.keys(answers)) if (!ids.has(k)) return null;
  let sum = 0;
  for (const item of ITEMS) {
    const v = answers[item.id];
    if (!Number.isInteger(v) || v < SCALE.min || v > SCALE.max) return null;
    sum += v;
  }
  return { score: sum / ITEMS.length, answered: ITEMS.length };
}

/** The paired difference for one student: layer on minus layer off. Null if either session cannot be scored. */
export function pairedDifference(on: Answers, off: Answers): number | null {
  const a = score(on);
  const b = score(off);
  return a && b ? a.score - b.score : null;
}
