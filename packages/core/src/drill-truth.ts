import type { CanonicalDrill } from "./schemas";
import { equityByRunout, evaluateHand, expandRange, foldsNeeded, handClass, priceToCall, riverEquity } from "./hand-math";

/**
 * How far a drill's answer can be trusted, and why.
 *
 * - solver:     a solver run is recorded in metadata.provenance
 * - checked:    exact arithmetic on the drill's own stated ranges agrees with the answer
 * - consensus:  the author recorded a public, general-theory basis; no solver was run
 * - unreviewed: nothing contradicts it and nothing confirms it
 * - disputed:   the drill's own stated ranges contradict its answer
 * - broken:     the spot itself is impossible or misdescribed
 *
 * The daily loop serves only solver, checked and consensus drills.
 */
export type TruthTier = "solver" | "checked" | "consensus" | "unreviewed" | "disputed" | "broken";

export interface PriceCheck {
  betPctPot: number;
  /** Equity hero needs to call, 0-1. */
  needed: number;
  /** Equity hero has against the stated combos, 0-1. */
  equity: number;
  valueCombos: number;
  bluffCombos: number;
  /** Value combos hero beats or chops, which is why "value" is not always ahead. */
  valueCombosBeaten: number;
}

export interface BetCheck {
  betPctPot: number;
  callCombos: number;
  foldCombos: number;
  /** Share of the listed hands that fold, 0-1. */
  folds: number;
  /** Folds a hand with no equity would need, 0-1. */
  foldsNeeded: number;
  equityWhenCalled: number;
  /** Equity against every listed hand, which is what checking keeps. */
  equityWhenChecked: number;
  /** Value of betting minus value of checking, in pots. */
  edge: number;
}

export interface DrillTruth {
  tier: TruthTier;
  servable: boolean;
  headline: string;
  detail: string;
  issues: string[];
  price: PriceCheck | null;
  bet: BetCheck | null;
}

/** Listed combos are unweighted, so a gap this small is not a contradiction. */
const CLOSE_MARGIN = 0.03;

const HEADLINES: Record<TruthTier, string> = {
  solver: "Solver run on file",
  checked: "Math checks out",
  consensus: "Standard theory, no solver run",
  unreviewed: "Coach's opinion, not verified",
  disputed: "Pulled: its own range disagrees",
  broken: "Pulled: the spot is wrong",
};

function boardCards(drill: CanonicalDrill): string[] {
  const board = drill.scenario.board;
  if (!board) return [];
  return [...board.flop, board.turn, board.river].filter((card): card is string => Boolean(card));
}

export function computePriceCheck(drill: CanonicalDrill): PriceCheck | null {
  const hero = drill.scenario.hero_hand;
  const facing = drill.decision_point.facing;
  const support = drill.coaching_context?.range_support;
  const board = boardCards(drill);
  if (
    drill.decision_point.street !== "river" || board.length !== 5 || !hero ||
    !facing?.size_pct_pot || !support?.value_buckets?.length || !support.bluff_buckets?.length
  ) {
    return null;
  }

  const dead = [...board, ...hero];
  const value = expandRange(support.value_buckets.flatMap((bucket) => bucket.combos), dead);
  const bluffs = expandRange(support.bluff_buckets.flatMap((bucket) => bucket.combos), dead);
  // A partly readable range would produce a confident number from half the facts.
  if (value.skipped.length || bluffs.skipped.length || !value.combos.length || !bluffs.combos.length) {
    return null;
  }

  const listed = new Set(value.combos.map((combo) => [...combo].sort().join("")));
  const onlyBluffs = bluffs.combos.filter((combo) => !listed.has([...combo].sort().join("")));
  const equity = riverEquity(hero, board, [...value.combos, ...onlyBluffs]);
  if (equity === null) return null;

  const mine = evaluateHand([...hero, ...board]);
  return {
    betPctPot: facing.size_pct_pot,
    needed: priceToCall(facing.size_pct_pot),
    equity,
    valueCombos: value.combos.length,
    bluffCombos: onlyBluffs.length,
    valueCombosBeaten: value.combos.filter((combo) => evaluateHand([...combo, ...board]) <= mine).length,
  };
}

/** Bet versus check for the last player to act. Assumes no betting on later streets. */
export function computeBetCheck(drill: CanonicalDrill): BetCheck | null {
  const model = drill.coaching_context?.bet_model;
  const hero = drill.scenario.hero_hand;
  const board = boardCards(drill);
  if (!model || !hero || board.length < 4) return null;

  const dead = [...board, ...hero];
  const calls = expandRange(model.calls.flatMap((bucket) => bucket.combos), dead);
  const folds = expandRange(model.folds.flatMap((bucket) => bucket.combos), dead);
  if (calls.skipped.length || folds.skipped.length || !calls.combos.length || !folds.combos.length) return null;

  const equityWhenCalled = equityByRunout(hero, board, calls.combos);
  const equityWhenFolding = equityByRunout(hero, board, folds.combos);
  const total = calls.combos.length + folds.combos.length;
  const foldShare = folds.combos.length / total;
  const callShare = 1 - foldShare;
  const equityWhenChecked = callShare * equityWhenCalled + foldShare * equityWhenFolding;
  const bet = model.bet_pct_pot / 100;
  return {
    betPctPot: model.bet_pct_pot,
    callCombos: calls.combos.length,
    foldCombos: folds.combos.length,
    folds: foldShare,
    foldsNeeded: foldsNeeded(model.bet_pct_pot),
    equityWhenCalled,
    equityWhenChecked,
    edge: foldShare + callShare * (equityWhenCalled * (1 + 2 * bet) - bet) - equityWhenChecked,
  };
}

function describeBet(bet: BetCheck, river: boolean): string {
  const line = `Against the ${bet.callCombos + bet.foldCombos} combos listed, this bet gets about ${roundPct(bet.folds)} folds, and you win about ${roundPct(bet.equityWhenCalled)} when called. Checking keeps about ${roundPct(bet.equityWhenChecked)} of the pot.`;
  return river ? line : `${line} That assumes no more betting on the river.`;
}

const SEATS = ["UTG", "UTG+1", "UTG+2", "MP", "LJ", "HJ", "CO", "BTN", "SB", "BB"];

function findBrokenFacts(drill: CanonicalDrill): string[] {
  const issues: string[] = [];
  const hero = drill.scenario.hero_hand ?? [];
  const board = boardCards(drill);
  const cards = [...hero, ...board];
  if (new Set(cards).size !== cards.length) {
    issues.push("The same card appears twice.");
    return issues;
  }

  // Preflop action goes once around, so nobody left of hero can have acted yet.
  const steps = drill.scenario.action_history;
  const seat = (player: string) => SEATS.indexOf(player.toUpperCase());
  const heroSeat = seat(drill.scenario.hero_position);
  const firstOrbit = drill.scenario.street === "preflop" && !steps.some((step) => step.player === drill.scenario.hero_position)
    && new Set(steps.map((step) => step.player)).size === steps.length;
  if (firstOrbit && heroSeat >= 0 && steps.some((step) => seat(step.player) > heroSeat)) {
    issues.push("Someone acts before their turn.");
  }

  const claimsFlushDraw = /(?<!backdoor )flush draw/i.test(drill.title);
  if (claimsFlushDraw && hero.length === 2 && (board.length === 3 || board.length === 4)) {
    const live = ["s", "h", "d", "c"].some(
      (suit) => hero.some((card) => card[1] === suit) && cards.filter((card) => card[1] === suit).length >= 4
    );
    if (!live) issues.push("The title claims a flush draw that is not there.");
  }

  const text = `${drill.answer.explanation} ${drill.title}`.toLowerCase();
  if (hero.length === 2 && board.length === 5 && drill.answer.correct.toUpperCase() === "FOLD") {
    const made = handClass(cards);
    if (made === "straight" && !text.includes("straight")) {
      issues.push("Hero has a straight and the drill never says so.");
    }
  }
  return issues;
}

export function assessDrillTruth(drill: CanonicalDrill): DrillTruth {
  const broken = findBrokenFacts(drill);
  const price = broken.length ? null : computePriceCheck(drill);
  const bet = broken.length || price ? null : computeBetCheck(drill);
  const provenance = drill.metadata?.provenance;

  let tier: TruthTier;
  let detail: string;
  const issues = [...broken];

  if (broken.length) {
    tier = "broken";
    detail = broken.join(" ");
  } else if (price) {
    const mathCalls = price.equity >= price.needed;
    const answerCalls = drill.answer.correct.toUpperCase() !== "FOLD";
    const numbers = `Against the ${price.valueCombos} value and ${price.bluffCombos} bluff combos listed, you have about ${roundPct(price.equity)} and need ${Math.round(price.needed * 100)}%.`;
    if (Math.abs(price.equity - price.needed) < CLOSE_MARGIN) {
      tier = "checked";
      detail = `${numbers} That is close enough to go either way on this list, so the read decides it.`;
    } else if (mathCalls === answerCalls) {
      tier = "checked";
      detail = `${numbers} That is exact for this list. Whether the list matches the player in front of you is your read.`;
    } else {
      tier = "disputed";
      detail = `${numbers} The answer says ${answerCalls ? "continue" : "fold"}, so the range or the answer is wrong.`;
      issues.push(detail);
    }
  } else if (bet) {
    const answerBets = ["BET", "RAISE"].includes(drill.answer.correct.toUpperCase());
    const numbers = describeBet(bet, drill.decision_point.street === "river");
    if (Math.abs(bet.edge) < CLOSE_MARGIN) {
      tier = "checked";
      detail = `${numbers} Betting and checking come out about even on this list, so the read decides it.`;
    } else if (bet.edge > 0 === answerBets) {
      tier = "checked";
      detail = `${numbers} That is exact for this list. Whether the list matches the player in front of you is your read.`;
    } else {
      tier = "disputed";
      detail = `${numbers} The answer says ${answerBets ? "bet" : "check"}, so the list or the answer is wrong.`;
      issues.push(detail);
    }
  } else if (provenance?.basis === "solver") {
    tier = "solver";
    detail = provenance.note;
  } else if (provenance?.basis === "consensus") {
    tier = "consensus";
    detail = provenance.note;
  } else {
    tier = "unreviewed";
    detail = "Nothing contradicts this answer, but no solver, math check or strong player has confirmed it.";
  }

  return {
    tier,
    servable: tier === "solver" || tier === "checked" || tier === "consensus",
    headline: HEADLINES[tier],
    detail,
    issues,
    price,
    bet,
  };
}

/** False when the drill's own facts say it is wrong. Everything else is at least playable. */
export function isPlayable(drill: CanonicalDrill): boolean {
  const { tier } = assessDrillTruth(drill);
  return tier !== "disputed" && tier !== "broken";
}

/** Whole numbers, nearest five: the inputs do not support anything finer. */
export function roundPct(value: number): string {
  return `${Math.round((value * 100) / 5) * 5}%`;
}
