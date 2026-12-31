/**
 * Exact hand arithmetic: evaluation, range expansion, equity and price.
 * Everything here is computed from the cards and ranges it is given. It has no
 * opinion about whether a range is realistic, and callers must say so.
 */

export const RANKS = "23456789TJQKA";
const SUITS = "shdc";

export type HandClass =
  | "high card"
  | "pair"
  | "two pair"
  | "trips"
  | "straight"
  | "flush"
  | "full house"
  | "quads"
  | "straight flush";

const CLASS_NAMES: HandClass[] = [
  "high card",
  "pair",
  "two pair",
  "trips",
  "straight",
  "flush",
  "full house",
  "quads",
  "straight flush",
];

function straightHigh(ranks: Set<number>): number {
  for (let high = 12; high >= 3; high -= 1) {
    let run = true;
    for (let offset = 0; offset < 5; offset += 1) {
      const rank = high - offset;
      // The wheel uses the ace (12) as the card below the deuce (0).
      if (!ranks.has(rank === -1 ? 12 : rank)) {
        run = false;
        break;
      }
    }
    if (run) return high;
  }
  return -1;
}

/** Higher is better; equal means a chop. Works for 5 to 7 cards. */
export function evaluateHand(cards: string[]): number {
  const counts = new Array<number>(13).fill(0);
  const bySuit: Record<string, number[]> = { s: [], h: [], d: [], c: [] };
  for (const card of cards) {
    const rank = RANKS.indexOf(card[0]);
    counts[rank] += 1;
    bySuit[card[1]].push(rank);
  }

  const encode = (category: number, kickers: number[]) =>
    kickers.slice(0, 5).concat([0, 0, 0, 0, 0]).slice(0, 5).reduce((acc, k) => acc * 13 + k, category);

  const flush = Object.values(bySuit).find((ranks) => ranks.length >= 5);
  if (flush) {
    const sf = straightHigh(new Set(flush));
    if (sf >= 0) return encode(8, [sf]);
  }

  const desc = (n: number) => counts.flatMap((count, rank) => (count === n ? [rank] : [])).reverse();
  const singlesExcept = (used: number[]) =>
    counts.flatMap((count, rank) => (count > 0 && !used.includes(rank) ? [rank] : [])).reverse();
  const quads = desc(4);
  const trips = desc(3);
  const pairs = desc(2);

  if (quads.length) return encode(7, [quads[0], singlesExcept([quads[0]])[0]]);
  if (trips.length && (trips.length > 1 || pairs.length)) {
    return encode(6, [trips[0], Math.max(trips[1] ?? -1, pairs[0] ?? -1)]);
  }
  if (flush) return encode(5, [...flush].sort((a, b) => b - a));
  const straight = straightHigh(new Set(counts.flatMap((c, r) => (c ? [r] : []))));
  if (straight >= 0) return encode(4, [straight]);
  if (trips.length) return encode(3, [trips[0], ...singlesExcept([trips[0]]).slice(0, 2)]);
  if (pairs.length >= 2) {
    const top = pairs.slice(0, 2);
    return encode(2, [...top, singlesExcept(top)[0]]);
  }
  if (pairs.length) return encode(1, [pairs[0], ...singlesExcept([pairs[0]]).slice(0, 3)]);
  return encode(0, singlesExcept([]).slice(0, 5));
}

export function handClass(cards: string[]): HandClass {
  return CLASS_NAMES[Math.floor(evaluateHand(cards) / 13 ** 5)];
}

/**
 * Expand one range token to concrete combos. Returns null when the token is
 * prose ("missed broadways") or too loose to count ("7x").
 */
export function expandRangeToken(token: string): string[][] | null {
  const text = token.trim().replace(/\s+/g, "");
  const exact = text.match(/^([2-9TJQKA][shdc])([2-9TJQKA][shdc])$/);
  if (exact) return exact[1] === exact[2] ? null : [[exact[1], exact[2]]];

  const span = text.match(/^([2-9TJQKA])\1-([2-9TJQKA])\2$/);
  if (span) {
    const [lo, hi] = [RANKS.indexOf(span[1]), RANKS.indexOf(span[2])].sort((a, b) => a - b);
    return RANKS.slice(lo, hi + 1).split("").flatMap((r) => expandRangeToken(r + r) ?? []);
  }

  const hand = text.match(/^([2-9TJQKA])([2-9TJQKA])([so]?)$/);
  if (!hand) return null;
  const [, a, b, kind] = hand;
  const combos: string[][] = [];
  for (const s1 of SUITS) {
    for (const s2 of SUITS) {
      if (a === b ? s1 < s2 : kind === "s" ? s1 === s2 : kind === "o" ? s1 !== s2 : true) {
        combos.push([a + s1, b + s2]);
      }
    }
  }
  return combos;
}

export interface ExpandedRange {
  combos: string[][];
  /** Tokens that could not be turned into cards. */
  skipped: string[];
}

export function expandRange(tokens: string[], dead: string[] = []): ExpandedRange {
  const deadSet = new Set(dead);
  const seen = new Set<string>();
  const combos: string[][] = [];
  const skipped: string[] = [];
  for (const token of tokens) {
    const expanded = expandRangeToken(token);
    if (!expanded) {
      skipped.push(token);
      continue;
    }
    for (const combo of expanded) {
      if (combo.some((card) => deadSet.has(card))) continue;
      const key = [...combo].sort().join("");
      if (seen.has(key)) continue;
      seen.add(key);
      combos.push(combo);
    }
  }
  return { combos, skipped };
}

/** Hero's share of the pot at showdown on a complete board. */
export function riverEquity(hero: string[], board: string[], villain: string[][]): number | null {
  if (board.length !== 5 || villain.length === 0) return null;
  const mine = evaluateHand([...hero, ...board]);
  const share = villain.reduce((sum, combo) => {
    const theirs = evaluateHand([...combo, ...board]);
    return sum + (mine > theirs ? 1 : mine === theirs ? 0.5 : 0);
  }, 0);
  return share / villain.length;
}

/** Hero's average share over every remaining river, or the exact share on a complete board. */
export function equityByRunout(hero: string[], board: string[], villain: string[][]): number {
  if (board.length === 5) return riverEquity(hero, board, villain) ?? 0;
  if (board.length !== 4) throw new Error("equityByRunout needs a turn or river board");
  let share = 0;
  let runs = 0;
  for (const rank of RANKS) {
    for (const suit of SUITS) {
      const river = rank + suit;
      if (hero.includes(river) || board.includes(river)) continue;
      const full = [...board, river];
      const mine = evaluateHand([...hero, ...full]);
      for (const combo of villain) {
        if (combo.includes(river)) continue;
        const theirs = evaluateHand([...combo, ...full]);
        share += mine > theirs ? 1 : mine === theirs ? 0.5 : 0;
        runs += 1;
      }
    }
  }
  return runs ? share / runs : 0;
}

/** Equity a call needs, facing a bet of `betPctPot` percent of the pot. */
export function priceToCall(betPctPot: number): number {
  return betPctPot / (100 + 2 * betPctPot);
}

/** How often a pure bluff of this size must work. */
export function foldsNeeded(betPctPot: number): number {
  return betPctPot / (100 + betPctPot);
}
