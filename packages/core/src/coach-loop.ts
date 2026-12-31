import { BLOCK_ONE, conceptForDrill, getCoachConcept, type CoachConceptKey } from "./coach-concepts";
import type { ConceptRating } from "./concept-ratings";
import { assessDrillTruth } from "./drill-truth";
import { needsTeachBack, PROVEN_STAGE, type Mistake } from "./mistake-memory";
import { stableHash } from "./reason-check";
import type { CanonicalDrill } from "./schemas";
import { shiftSuits, SUIT_SHIFT_COUNT } from "./suit-variants";

export type RepSource = "repair" | "review" | "block" | "mix";

export interface PlannedRep {
  drill: CanonicalDrill;
  concept: CoachConceptKey;
  source: RepSource;
  /** One line, shown before the hand. Never hints at the answer. */
  why: string;
  suitShift: number;
  mistakeId: string | null;
  stage: number | null;
  teachBack: boolean;
}

export interface LoopHistory {
  drillId: string;
  ts: string;
}

export interface DailyLoopInput {
  drills: CanonicalDrill[];
  history: LoopHistory[];
  mistakes: Mistake[];
  srs: Array<{ drill_id: string; due_at: string }>;
  ratings: ConceptRating[];
  now: Date;
  /** Local calendar day, used so a reload deals the same hands. */
  dayKey: string;
  /** Today's concept, when already chosen. */
  focus?: CoachConceptKey;
  target?: number;
  /** Reps already finished today. */
  done?: number;
}

export const DAILY_REPS = 12;
const REPAIR_SHARE = 0.5;
const MIX_EVERY = 4;
const DAY_MS = 86_400_000;

/**
 * A trusted answer is not enough. Many older drills reach the right action with
 * a long or partly wrong explanation, and the explanation is the lesson.
 */
export function servableDrills(drills: CanonicalDrill[]): CanonicalDrill[] {
  return drills.filter((drill) => drill.metadata?.loop_ready === true && assessDrillTruth(drill).servable);
}

/**
 * Pick the next test for a repair: the same idea in a hand the player has not
 * used to fix it yet. The original spot only returns when nothing else is left,
 * and then with different suits.
 */
export function pickVariant(
  mistake: Mistake,
  drills: CanonicalDrill[],
  history: LoopHistory[],
  exclude: Set<string> = new Set()
): CanonicalDrill | null {
  const origin = drills.find((drill) => drill.drill_id === mistake.drillId);
  const used = new Set([mistake.drillId, ...mistake.usedDrillIds]);
  const lastSeen = latestByDrill(history);
  const rank = (drill: CanonicalDrill) =>
    (used.has(drill.drill_id) ? 1000 : 0)
    + (drill.drill_id === mistake.drillId ? 500 : 0)
    + (lastSeen.has(drill.drill_id) ? 40 : 0)
    + (origin && drill.decision_point.street !== origin.decision_point.street ? 20 : 0)
    + (origin ? Math.abs(drill.difficulty - origin.difficulty) * 3 : 0)
    + (stableHash(`${mistake.mistakeId}:${mistake.stage}:${drill.drill_id}`) % 100) / 100;

  return drills
    .filter((drill) => conceptForDrill(drill) === mistake.concept && !exclude.has(drill.drill_id))
    .sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

function latestByDrill(history: LoopHistory[]): Map<string, string> {
  const latest = new Map<string, string>();
  for (const entry of history) {
    const current = latest.get(entry.drillId);
    if (!current || entry.ts > current) latest.set(entry.drillId, entry.ts);
  }
  return latest;
}

/** Block concepts first, weakest and least-tested leading. */
export function chooseFocus(ratings: ConceptRating[]): CoachConceptKey {
  const byKey = new Map(ratings.map((rating) => [rating.concept, rating]));
  const unfinished = BLOCK_ONE.filter((key) => {
    const level = byKey.get(key)?.level;
    return level !== "solid" && level !== "edge";
  });
  const pool = unfinished.length ? unfinished : ratings.map((rating) => rating.concept);
  const need = (key: CoachConceptKey) => {
    const rating = byKey.get(key);
    if (!rating || rating.level === "unrated") return 1 + (rating?.reps ?? 0) / 100;
    return rating.position ?? 1;
  };
  return [...pool].sort((a, b) => need(a) - need(b))[0];
}

export function buildDailyLoop(input: DailyLoopInput): { focus: CoachConceptKey; reps: PlannedRep[] } {
  const target = input.target ?? DAILY_REPS;
  const remaining = Math.max(0, target - (input.done ?? 0));
  const focus = input.focus ?? chooseFocus(input.ratings);
  const drills = servableDrills(input.drills);
  const lastSeen = latestByDrill(input.history);
  const now = input.now.getTime();
  // Nothing seen in the last day comes back by accident.
  const taken = new Set(
    [...lastSeen].filter(([, ts]) => now - new Date(ts).getTime() < DAY_MS).map(([drillId]) => drillId)
  );
  if (remaining === 0) return { focus, reps: [] };

  const make = (drill: CanonicalDrill, rest: Omit<PlannedRep, "drill" | "concept" | "suitShift">): PlannedRep => {
    taken.add(drill.drill_id);
    const seen = input.history.filter((entry) => entry.drillId === drill.drill_id).length;
    const suitShift = seen === 0 ? 0 : 1 + ((seen - 1) % (SUIT_SHIFT_COUNT - 1));
    return { drill: shiftSuits(drill, suitShift), concept: conceptForDrill(drill), suitShift, ...rest };
  };

  const repairs: PlannedRep[] = [];
  const dueMistakes = input.mistakes
    .filter((mistake) => mistake.status === "open" && new Date(mistake.dueAt).getTime() <= now)
    .sort((a, b) => b.lapses - a.lapses || a.dueAt.localeCompare(b.dueAt));
  for (const mistake of dueMistakes) {
    if (repairs.length >= Math.ceil(remaining * REPAIR_SHARE)) break;
    const drill = pickVariant(mistake, drills, input.history, taken);
    if (!drill) continue;
    repairs.push(make(drill, {
      source: "repair",
      why: `Repair ${mistake.stage + 1} of ${PROVEN_STAGE}. You missed this idea before, in a different hand.`,
      mistakeId: mistake.mistakeId,
      stage: mistake.stage,
      teachBack: needsTeachBack(mistake.stage),
    }));
  }

  const reviews: PlannedRep[] = [];
  const byId = new Map(drills.map((drill) => [drill.drill_id, drill]));
  for (const row of [...input.srs].sort((a, b) => a.due_at.localeCompare(b.due_at))) {
    if (repairs.length + reviews.length >= Math.ceil(remaining * REPAIR_SHARE)) break;
    const drill = byId.get(row.drill_id);
    if (!drill || taken.has(row.drill_id) || new Date(row.due_at).getTime() > now) continue;
    reviews.push(make(drill, {
      source: "review",
      why: "You have seen this one. New suits, same question.",
      mistakeId: null,
      stage: null,
      teachBack: false,
    }));
  }

  const fresh = (concepts: CoachConceptKey[]) =>
    drills
      .filter((drill) => !taken.has(drill.drill_id) && concepts.includes(conceptForDrill(drill)))
      .sort((a, b) =>
        Number(lastSeen.has(a.drill_id)) - Number(lastSeen.has(b.drill_id))
        || a.difficulty - b.difficulty
        || stableHash(input.dayKey + a.drill_id) - stableHash(input.dayKey + b.drill_id)
      );

  const planned: PlannedRep[] = [];
  const queue = [...repairs, ...reviews];
  const others = input.ratings.map((rating) => rating.concept).filter((key) => key !== focus);
  while (planned.length < remaining) {
    // Alternate so the player never knows which idea the next hand is testing.
    const wantsQueued = queue.length > 0 && (planned.length % 2 === 0 || queue.length >= remaining - planned.length);
    if (wantsQueued) {
      planned.push(queue.shift()!);
      continue;
    }
    const wantsMix = planned.length % MIX_EVERY === MIX_EVERY - 1;
    const block = BLOCK_ONE.filter((key) => key !== focus);
    const next = (wantsMix ? fresh(others.filter((key) => !BLOCK_ONE.includes(key)))[0] : fresh([focus])[0])
      ?? fresh(block)[0]
      ?? fresh(others)[0];
    if (!next) {
      if (queue.length === 0) break;
      planned.push(queue.shift()!);
      continue;
    }
    const concept = conceptForDrill(next);
    planned.push(make(next, {
      source: concept === focus ? "block" : "mix",
      why: concept === focus ? `Today's focus: ${getCoachConcept(focus).name.toLowerCase()}.` : "Mixed in, so you have to read the spot.",
      mistakeId: null,
      stage: null,
      teachBack: false,
    }));
  }

  // Every day ends with one explained hand, whatever the schedule says.
  if (planned.length && !planned.some((rep) => rep.teachBack)) {
    planned[planned.length - 1].teachBack = true;
  }
  return { focus, reps: planned };
}
