import { getPrimaryDiagnosticPrompt } from "./diagnostics";
import type { CanonicalDrill, DiagnosticErrorType } from "./schemas";
import type { RuleTag } from "./tags";

export interface ReasonOption {
  id: string;
  label: string;
  correct: boolean;
  diagnosis: DiagnosticErrorType | null;
}

export interface ReasonCheck {
  source: "authored" | "principle";
  promptId: string | null;
  question: string;
  options: ReasonOption[];
}

/** The idea behind each scored tag, said the way a coach would say it. */
const PRINCIPLES: Record<RuleTag, string> = {
  paired_top_river: "The top card paired, so there are fewer strong hands left to be shown.",
  scare_river_ace: "The ace changed whose range is stronger, not just the board.",
  turn_overbet_faced: "A turn overbet is polar, so medium hands need equity or blockers to go on.",
  flush_complete_turn: "The flush got there, so ranges just moved.",
  four_liner_river: "Four to a straight makes one-card straights the hand to worry about.",
  polar_turn_big_bet: "A big turn bet should come from very strong hands and real bluffs.",
  overbet_opportunity: "I can hold the top of the range here and they rarely can.",
  cbet_dry_flop: "The flop is dry, so a small bet does the work with most of my range.",
  cbet_wet_flop: "The flop is wet, so betting should be more selective and larger.",
  range_advantage_ip: "My range is stronger here and I act last.",
  nut_advantage: "I have more of the nut hands than they do.",
  equity_denial: "They have live cards. Making them fold or pay matters.",
  blocker_effect: "The cards in my hand change which of their combos are possible.",
  merge_vs_passive: "They call too wide, so medium-strong hands become value bets.",
  overbluff_punish: "They bluff here too often, so calling gets paid.",
  underfold_exploit: "They do not fold enough, so value gains and bluffs lose.",
  thin_value_deep: "Worse hands call often enough to bet thin.",
  multiway_context: "More players means someone has it more often.",
  probe_bet_turn: "The flop check capped them, so the turn is mine to bet.",
  "3bet_pot_cbet": "It is a 3-bet pot, so ranges are tight and stacks are shallow for the pot.",
  preflop_3bet: "What they continue with decides this, not how my hand looks.",
  turn_give_up: "The turn missed me and helped the hands that called.",
  iso_raise_live: "Isolating buys position against weak, dominated calls.",
  bb_defend_live: "The price in the big blind is good, but I still play out of position.",
  delayed_cbet: "The flop checked through, so the turn bet attacks two capped checks.",
  river_thin_value: "More worse hands call than better ones.",
  multiway_turn_discipline: "Two opponents reached the turn, so thin bets and bluffs shrink.",
  live_exploit_framing: "This player type makes a specific mistake and the line targets it.",
  squeeze_live: "The caller is capped and there is dead money, so pressure works twice.",
  cold_call_live: "Calling here leaves me capped with players still to act.",
  probe_discipline: "Lead only where their check really gave up the strong hands.",
  check_raise_live: "Raising works because folds help and my hand survives a call.",
  river_bet_fold: "I bet for value, and a raise here is almost never a bluff.",
  passive_station_exploit: "They call everything, so bet value bigger and stop bluffing.",
  aggro_rec_exploit: "They cannot stop betting, so let them do it.",
  turn_overbet_ip: "The turn favors me so much that a bigger-than-pot bet makes sense.",
  donk_small: "A small lead is usually weak or medium and wants a cheap showdown.",
  donk_large: "A big lead into the raiser is usually a hand that wants stacks in.",
  cr_river_follow_through: "My turn raise told a story and the river has to fit it.",
  bluff_catch_live: "Compare how often they bluff with the price I am getting.",
  blind_live_mistake: "Being in the blind is not a reason to play the hand.",
  limp_reraise: "A limp and re-raise is almost always the top of their range.",
};

const FALLACIES: Array<{ label: string; diagnosis: DiagnosticErrorType }> = [
  { label: "My hand is strong for this board, and that settles it.", diagnosis: "threshold_error" },
  { label: "I need to find out where I stand.", diagnosis: "line_misunderstanding" },
  { label: "They could always be bluffing.", diagnosis: "pool_assumption_error" },
  { label: "I have already put enough in that I should see it through.", diagnosis: "threshold_error" },
  { label: "The hand plays well, so I want to see more cards.", diagnosis: "range_construction_error" },
];

/** Principles that cannot apply to a spot, so they are safe wrong answers. */
const STREET_BOUND: Array<{ tag: RuleTag; streets: string[] }> = [
  { tag: "blind_live_mistake", streets: ["flop", "turn", "river"] },
  { tag: "limp_reraise", streets: ["flop", "turn", "river"] },
  { tag: "squeeze_live", streets: ["flop", "turn", "river"] },
  { tag: "cbet_dry_flop", streets: ["preflop", "river"] },
  { tag: "delayed_cbet", streets: ["preflop", "flop"] },
  { tag: "river_bet_fold", streets: ["preflop", "flop", "turn"] },
  { tag: "paired_top_river", streets: ["preflop", "flop", "turn"] },
  { tag: "cr_river_follow_through", streets: ["preflop", "flop", "turn"] },
];

export function stableHash(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  }
  return hash >>> 0;
}

export function stableShuffle<T>(items: T[], seed: string): T[] {
  return items
    .map((item, index) => ({ item, order: stableHash(`${seed}:${index}`) }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}

export function buildReasonCheck(drill: CanonicalDrill, seed = ""): ReasonCheck {
  const key = `${drill.drill_id}:${seed}`;
  const authored = getPrimaryDiagnosticPrompt(drill);
  if (authored?.options?.some((option) => option.matches_expected)) {
    return {
      source: "authored",
      promptId: authored.id,
      question: authored.prompt,
      options: stableShuffle(
        authored.options
          .filter((option) => option.label.trim().toLowerCase() !== "unsure")
          .map((option) => ({
            id: option.id,
            label: option.label,
            correct: option.matches_expected ?? false,
            diagnosis: option.diagnosis ?? null,
          })),
        key
      ),
    };
  }

  const tag = drill.answer.required_tags[0] as RuleTag;
  const street = drill.decision_point.street;
  const wrongPrinciples = stableShuffle(
    STREET_BOUND.filter((entry) => entry.streets.includes(street) && !drill.answer.required_tags.includes(entry.tag)),
    key
  ).slice(0, 1);
  const fallacies = stableShuffle(FALLACIES, key).slice(0, 2);

  return {
    source: "principle",
    promptId: null,
    question: "What decides it?",
    options: stableShuffle<ReasonOption>(
      [
        { id: tag, label: PRINCIPLES[tag], correct: true, diagnosis: null },
        ...wrongPrinciples.map((entry) => ({
          id: entry.tag,
          label: PRINCIPLES[entry.tag],
          correct: false,
          diagnosis: "line_misunderstanding" as const,
        })),
        ...fallacies.map((entry, index) => ({
          id: `fallacy_${index}`,
          label: entry.label,
          correct: false,
          diagnosis: entry.diagnosis,
        })),
      ],
      key
    ),
  };
}
