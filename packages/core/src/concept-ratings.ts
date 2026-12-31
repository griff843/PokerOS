import type { CoachConceptKey } from "./coach-concepts";
import { COACH_CONCEPTS } from "./coach-concepts";

export type RepVerdict = "clean" | "lucky" | "slip" | "miss";

export interface RepScore {
  verdict: RepVerdict;
  score: number;
  /** Sure and wrong, or right and guessing. */
  miscalibrated: boolean;
}

/**
 * The action and the reason are scored together. A right action for the wrong
 * reason stays below the pass line on purpose: it is luck until it repeats.
 */
export function scoreRep(input: {
  actionCorrect: boolean;
  reasonCorrect: boolean;
  confidence: "not_sure" | "pretty_sure" | "certain";
}): RepScore {
  const { actionCorrect, reasonCorrect, confidence } = input;
  const verdict: RepVerdict = actionCorrect
    ? reasonCorrect ? "clean" : "lucky"
    : reasonCorrect ? "slip" : "miss";
  const score = { clean: 1, lucky: 0.5, slip: 0.35, miss: 0 }[verdict];
  return {
    verdict,
    score,
    miscalibrated: (!actionCorrect && confidence === "certain") || (verdict === "clean" && confidence === "not_sure"),
  };
}

export type RatingLevel = "unrated" | "leak" | "shaky" | "solid" | "edge";

export interface ConceptRating {
  concept: CoachConceptKey;
  reps: number;
  spots: number;
  /** Position on a 0-1 scale from leak to edge. Null until there is enough evidence. */
  position: number | null;
  /** Plausible range around position. Wide early, narrower with evidence. */
  low: number;
  high: number;
  level: RatingLevel;
  repsUntilRated: number;
  /** Most recent first. */
  recent: number[];
}

export interface RatedRep {
  drillId: string;
  concept: CoachConceptKey;
  difficulty: number;
  score: number;
  ts: string;
}

const START = 1200;
const FLOOR = 900;
const CEILING = 1700;
const MIN_REPS = 8;
const MIN_SPOTS = 5;
/** Seeing the same spot again proves less than solving a new one. */
const REPEAT_WEIGHT = 0.35;
const DAY_MS = 86_400_000;

function toPosition(rating: number): number {
  return Math.min(1, Math.max(0, (rating - FLOOR) / (CEILING - FLOOR)));
}

function levelFor(position: number): Exclude<RatingLevel, "unrated"> {
  if (position < 0.3) return "leak";
  if (position < 0.5) return "shaky";
  if (position < 0.75) return "solid";
  return "edge";
}

export function rateConcepts(reps: RatedRep[]): ConceptRating[] {
  const ordered = [...reps].sort((a, b) => a.ts.localeCompare(b.ts));

  return COACH_CONCEPTS.map(({ key }) => {
    const mine = ordered.filter((rep) => rep.concept === key);
    const lastSeen = new Map<string, number>();
    let rating = START;
    let evidence = 0;

    for (const rep of mine) {
      const at = new Date(rep.ts).getTime();
      const previous = lastSeen.get(rep.drillId);
      lastSeen.set(rep.drillId, at);
      // A same-day repeat measures short-term memory, not skill.
      if (previous !== undefined && at - previous < DAY_MS) continue;
      const weight = previous === undefined ? 1 : REPEAT_WEIGHT;
      const difficulty = 1000 + (rep.difficulty - 1) * 150;
      const expected = 1 / (1 + 10 ** ((difficulty - rating) / 400));
      const step = Math.max(28, 110 / (1 + evidence / 4));
      rating += step * weight * (rep.score - expected);
      evidence += weight;
    }

    const spread = 0.42 / Math.sqrt(1 + evidence / 3);
    const position = toPosition(rating);
    const rated = evidence >= MIN_REPS && lastSeen.size >= MIN_SPOTS;
    return {
      concept: key,
      reps: mine.length,
      spots: lastSeen.size,
      position: rated ? position : null,
      low: Math.max(0, position - spread),
      high: Math.min(1, position + spread),
      level: rated ? levelFor(position) : "unrated",
      repsUntilRated: rated ? 0 : Math.max(1, Math.ceil(MIN_REPS - evidence), MIN_SPOTS - lastSeen.size),
      recent: mine.slice(-8).map((rep) => rep.score).reverse(),
    };
  });
}
