import { evaluateHand, expandRange, foldsNeeded, RANKS, type CanonicalDrill } from "@poker-coach/core/browser";

export interface RangeCell {
  /** "AKs", "AKo" or "AA". */
  hand: string;
  value: number;
  bluff: number;
  /** Combos this hand has before any cards are removed. */
  size: number;
  hero: boolean;
}

export interface RangeView {
  cells: RangeCell[];
  value: number;
  bluff: number;
  /** Of all listed combos, how many hero's hand beats at showdown. River only. */
  beaten: number | null;
  names: { value: string; bluff: string };
  /** Hero's bet, by what it gets. Null when hero is not choosing a bet. */
  bet: { folds: number; needed: number; calledAndBeaten: number | null } | null;
  /** Range notes that are words, not hands. They cannot be drawn. */
  prose: string[];
}

const ORDER = RANKS.split("").reverse();

export function cellName(a: string, b: string): string {
  if (a[0] === b[0]) return a[0] + b[0];
  const [hi, lo] = RANKS.indexOf(a[0]) > RANKS.indexOf(b[0]) ? [a, b] : [b, a];
  return `${hi[0]}${lo[0]}${hi[1] === lo[1] ? "s" : "o"}`;
}

export function buildRangeView(drill: CanonicalDrill): RangeView | null {
  const support = drill.coaching_context?.range_support;
  const hero = drill.scenario.hero_hand;
  const model = drill.coaching_context?.bet_model;
  if ((!support && !model) || !hero) return null;
  const boardSpec = drill.scenario.board;
  const board = boardSpec ? [...boardSpec.flop, boardSpec.turn, boardSpec.river].filter((card): card is string => Boolean(card)) : [];
  const dead = [...board, ...hero];
  const value = expandRange((model?.calls ?? support?.value_buckets ?? []).flatMap((bucket) => bucket.combos), dead);
  const bluff = expandRange((model?.folds ?? support?.bluff_buckets ?? []).flatMap((bucket) => bucket.combos), dead);
  if (value.combos.length + bluff.combos.length === 0) return null;

  const seen = new Set(value.combos.map((combo) => [...combo].sort().join("")));
  const bluffs = bluff.combos.filter((combo) => !seen.has([...combo].sort().join("")));
  const count = (combos: string[][]) => {
    const counts = new Map<string, number>();
    for (const [a, b] of combos) counts.set(cellName(a, b), (counts.get(cellName(a, b)) ?? 0) + 1);
    return counts;
  };
  const valueCounts = count(value.combos);
  const bluffCounts = count(bluffs);
  const heroCell = cellName(hero[0], hero[1]);

  const cells = ORDER.flatMap((row, r) => ORDER.map((col, c): RangeCell => {
    const hand = r === c ? row + col : r < c ? `${row}${col}s` : `${col}${row}o`;
    return {
      hand,
      value: valueCounts.get(hand) ?? 0,
      bluff: bluffCounts.get(hand) ?? 0,
      size: r === c ? 6 : r < c ? 4 : 12,
      hero: hand === heroCell,
    };
  }));

  const complete = board.length === 5 && value.skipped.length + bluff.skipped.length === 0;
  const mine = complete ? evaluateHand([...hero, ...board]) : 0;
  const beats = (combo: string[]) => evaluateHand([...combo, ...board]) < mine;
  const names = model
    ? { value: "Calls your bet", bluff: "Folds" }
    : drill.decision_point.street === "preflop"
      ? { value: "Continues against a 3-bet", bluff: "Folds to one" }
      : { value: "Value", bluff: "Bluffs" };
  return {
    cells,
    names,
    bet: model
      ? {
          folds: bluffs.length,
          needed: Math.ceil(foldsNeeded(model.bet_pct_pot) * (value.combos.length + bluffs.length)),
          calledAndBeaten: complete ? value.combos.filter(beats).length : null,
        }
      : null,
    value: value.combos.length,
    bluff: bluffs.length,
    beaten: complete ? [...value.combos, ...bluffs].filter(beats).length : null,
    prose: [...value.skipped, ...bluff.skipped],
  };
}
