/**
 * A teach-back is checked for structure, never for poker correctness. Three
 * questions separate a thought process from a remembered answer. Whether the
 * content is right is settled by comparing it with the coach's line.
 */
export type TeachBackPoint = "their_range" | "my_hand" | "what_flips_it";

export const TEACH_BACK_POINTS: Array<{ key: TeachBackPoint; ask: string; missing: string }> = [
  { key: "their_range", ask: "What do they have?", missing: "You never said what they hold." },
  { key: "my_hand", ask: "What does your hand do against it?", missing: "You never said what your hand does against that." },
  { key: "what_flips_it", ask: "What would change your answer?", missing: "You never said what would flip it." },
];

const MIN_WORDS = 15;

const SIGNALS: Record<TeachBackPoint, RegExp> = {
  their_range: /\b(he|she|they|villain|his|her|their|opponent|utg|btn|button|bb|sb|range)\b.*\b(has|have|holds?|range|value|bluff\w*|sets?|pairs?|nuts|air|draws?|combos?|tight|wide|strong|weak|capped|open\w*|calls?|folds?|shows? up|repping|represent\w*)\b/is,
  my_hand: /\b(i|my|me|mine|i'm|im|we|hero)\b.*\b(beat|block\w*|equity|dominat\w*|ahead|behind|price|odds|need|value|bluff\w*|fold|call|raise|bet|kicker|showdown|3-?bet|unblock\w*|realiz\w*)\b/is,
  what_flips_it: /\b(if|unless|versus|vs|against a|when|would change|flips?|different|instead|only|otherwise|but not)\b/i,
};

export interface TeachBackCheck {
  covered: TeachBackPoint[];
  missing: TeachBackPoint[];
  tooShort: boolean;
  complete: boolean;
}

export function checkTeachBack(text: string): TeachBackCheck {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const covered = TEACH_BACK_POINTS.map((point) => point.key).filter((key) => SIGNALS[key].test(text));
  const missing = TEACH_BACK_POINTS.map((point) => point.key).filter((key) => !covered.includes(key));
  const tooShort = words < MIN_WORDS;
  return { covered, missing, tooShort, complete: !tooShort && missing.length === 0 };
}
