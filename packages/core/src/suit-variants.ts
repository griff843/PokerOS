import type { CanonicalDrill } from "./schemas";

/**
 * Same strategic spot, different suits. Suits have no rank in hold'em, so the
 * answer cannot change, but the picture does. That stops a repeat from being
 * solved by recognising the cards.
 */
const SHIFTS: Array<Record<string, string>> = [
  { s: "s", h: "h", d: "d", c: "c" },
  { s: "h", h: "c", d: "s", c: "d" },
  { s: "d", h: "s", d: "c", c: "h" },
  { s: "c", h: "d", d: "h", c: "s" },
];
export const SUIT_SHIFT_COUNT = SHIFTS.length;

const SYMBOLS: Record<string, string> = { "♠": "s", "♥": "h", "♦": "d", "♣": "c" };
const SYMBOL_BY_SUIT: Record<string, string> = { s: "♠", h: "♥", d: "♦", c: "♣" };
const WORDS: Record<string, string> = { spade: "s", heart: "h", diamond: "d", club: "c" };
const WORD_BY_SUIT: Record<string, string> = { s: "spade", h: "heart", d: "diamond", c: "club" };
const VERBATIM_KEYS = new Set(["drill_id", "node_id", "version", "tags", "required_tags", "id", "key", "type", "diagnosis", "metadata"]);

export function shiftText(text: string, shift: number): string {
  const map = SHIFTS[shift % SHIFTS.length];
  return text
    .replace(/(?<![A-Za-z0-9])((?:[2-9TJQKA][shdc])+)(?![A-Za-z0-9])/g, (run, _cards, offset: number) => {
      // "As" opening a sentence is almost always the word, not the ace of spades.
      if (run === "As" && /(^|[.!?:]\s+)$/.test(text.slice(0, offset)) && /^\s+[a-z]/.test(text.slice(offset + 2))) {
        return run;
      }
      return run.replace(/([2-9TJQKA])([shdc])/g, (_m: string, rank: string, suit: string) => rank + map[suit]);
    })
    .replace(/[♠♥♦♣]/g, (symbol) => SYMBOL_BY_SUIT[map[SYMBOLS[symbol]]])
    .replace(/\b(spade|heart|diamond|club)(s?)\b/gi, (_m, word: string, plural: string) => {
      const next = WORD_BY_SUIT[map[WORDS[word.toLowerCase()]]];
      return (word[0] === word[0].toUpperCase() ? next[0].toUpperCase() + next.slice(1) : next) + plural;
    });
}

export function shiftSuits(drill: CanonicalDrill, shift: number): CanonicalDrill {
  if (shift % SHIFTS.length === 0) return drill;
  const walk = (value: unknown, key?: string): unknown => {
    if (key && VERBATIM_KEYS.has(key)) return value;
    if (typeof value === "string") return shiftText(value, shift);
    if (Array.isArray(value)) return value.map((entry) => walk(entry));
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, k)]));
    }
    return value;
  };
  return walk(drill) as CanonicalDrill;
}
