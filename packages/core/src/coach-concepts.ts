import type { CanonicalDrill } from "./schemas";

export type CoachConceptKey =
  | "early_flat"
  | "three_bet_selection"
  | "river_pressure"
  | "turn_pressure"
  | "facing_three_bet"
  | "blind_defense"
  | "limpers"
  | "cbet"
  | "check_raise"
  | "facing_raise"
  | "river_value"
  | "bluff_catch"
  | "facing_big_turn"
  | "multiway";

export interface CoachConcept {
  key: CoachConceptKey;
  name: string;
  /** What owning this looks like at the table, in one line. */
  standard: string;
}

export const COACH_CONCEPTS: CoachConcept[] = [
  { key: "early_flat", name: "Flatting early opens", standard: "3-bet or fold unless the call has a real plan." },
  { key: "three_bet_selection", name: "3-bet selection", standard: "Pick hands for blockers and equity when called, not looks." },
  { key: "river_pressure", name: "River bluffs", standard: "Fire when folds pay for it and your cards remove their calls." },
  { key: "turn_pressure", name: "Turn pressure", standard: "Barrel cards that move ranges. Shut down on the rest." },
  { key: "facing_three_bet", name: "Facing 3-bets", standard: "Know which hands continue before you open." },
  { key: "blind_defense", name: "Blind defense", standard: "Defend for the price, fold for the position." },
  { key: "limpers", name: "Attacking limpers", standard: "Isolate for position and dominated calls." },
  { key: "cbet", name: "Continuation bets", standard: "Let range and board choose the size." },
  { key: "check_raise", name: "Check-raising", standard: "Raise hands that profit from a fold and survive a call." },
  { key: "facing_raise", name: "Facing raises", standard: "Name the hands that raise here before you call." },
  { key: "river_value", name: "River value", standard: "Bet when worse hands call more than better ones." },
  { key: "bluff_catch", name: "Bluff-catching", standard: "Count bluffs against the price, then your blockers." },
  { key: "facing_big_turn", name: "Facing turn overbets", standard: "Continue with equity or blockers, not hope." },
  { key: "multiway", name: "Multiway pots", standard: "Tighten value, drop most bluffs." },
];

const CONCEPT_BY_KEY = new Map(COACH_CONCEPTS.map((concept) => [concept.key, concept]));

/** Block one: leaking aggression, flatting early, 3-betting hands for their looks. */
export const BLOCK_ONE: CoachConceptKey[] = ["early_flat", "three_bet_selection", "river_pressure", "turn_pressure"];

const CONCEPT_BY_NODE: Record<string, CoachConceptKey> = {
  hu_01: "bluff_catch",
  hu_02: "facing_big_turn",
  hu_03: "river_pressure",
  hu_04: "turn_pressure",
  hu_05: "check_raise",
  hu_06: "river_pressure",
  hu_07: "bluff_catch",
  hu_08: "turn_pressure",
  hu_09: "river_value",
  hu_10: "facing_raise",
  exploit_01: "river_value",
  exploit_02: "river_value",
  exploit_03: "bluff_catch",
  iso_01: "limpers",
  iso_02: "turn_pressure",
  live_tree_01: "facing_three_bet",
  srp_03: "turn_pressure",
  srp_04: "turn_pressure",
  srp_05: "bluff_catch",
  srp_06: "turn_pressure",
  srp_07: "turn_pressure",
  turn_01: "turn_pressure",
  turn_02: "facing_big_turn",
  river_01: "river_value",
  river_02: "river_value",
  river_03: "facing_raise",
  river_04: "facing_raise",
  squeeze_01: "three_bet_selection",
  squeeze_02: "early_flat",
  cr_03: "river_pressure",
  donk_01: "facing_raise",
  donk_02: "facing_raise",
  early_flat_01: "early_flat",
  threebet_01: "three_bet_selection",
  river_pressure_01: "river_pressure",
  turn_pressure_01: "turn_pressure",
  river_value_01: "river_value",
};

const CONCEPT_BY_PREFIX: Array<[RegExp, CoachConceptKey]> = [
  [/^bluff_catch_/, "bluff_catch"],
  [/^(bb|blind)_/, "blind_defense"],
  [/^pf_/, "facing_three_bet"],
  [/^(srp|3bp)_/, "cbet"],
  [/^cr_/, "check_raise"],
  [/^probe_/, "turn_pressure"],
  [/^mw_/, "multiway"],
];

/** Drills whose node covers several decisions, so the node alone would mislead. */
const CONCEPT_BY_DRILL: Record<string, CoachConceptKey> = {
  lc2_exp01_01: "bluff_catch",
  lc2_exp01_03: "limpers",
  lc4_bl01_02: "three_bet_selection",
  lc4_bl02_03: "three_bet_selection",
  lc4_bl01_03: "early_flat",
  lc_3bp02_03: "facing_raise",
};

export function conceptForDrill(drill: Pick<CanonicalDrill, "drill_id" | "node_id">): CoachConceptKey {
  return CONCEPT_BY_DRILL[drill.drill_id]
    ?? CONCEPT_BY_NODE[drill.node_id]
    ?? CONCEPT_BY_PREFIX.find(([pattern]) => pattern.test(drill.node_id))?.[1]
    ?? "bluff_catch";
}

export function getCoachConcept(key: CoachConceptKey): CoachConcept {
  const concept = CONCEPT_BY_KEY.get(key);
  if (!concept) throw new Error(`Unknown coach concept: ${key}`);
  return concept;
}
