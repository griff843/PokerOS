import type { CanonicalDrill, Street } from "@poker-coach/core/browser";

const STREETS: Street[] = ["preflop", "flop", "turn", "river"];

export interface StreetLine {
  street: Street;
  cards: string[];
  actions: string[];
}

const VERB: Record<string, string> = { "3bet": "3-bets", "4bet": "4-bets", open: "opens", call: "calls", bet: "bets", raise: "raises", check: "checks", limp: "limps", fold: "folds" };

function verb(action: string): string {
  return VERB[action.toLowerCase()] ?? action.toLowerCase().replace(/_/g, " ");
}

function amount(step: { size_bb?: number; size_pct_pot?: number }): string {
  if (step.size_pct_pot) return ` ${step.size_pct_pot}%`;
  return step.size_bb ? ` ${step.size_bb}bb` : "";
}

export function streetLines(drill: CanonicalDrill): StreetLine[] {
  const board = drill.scenario.board;
  const cards: Record<Street, string[]> = {
    preflop: [],
    flop: board ? [...board.flop] : [],
    turn: board?.turn ? [board.turn] : [],
    river: board?.river ? [board.river] : [],
  };
  const last = STREETS.indexOf(drill.decision_point.street);
  return STREETS.slice(0, last + 1).map((street) => ({
    street,
    cards: cards[street],
    actions: drill.scenario.action_history
      .filter((step) => step.street === street)
      .map((step) => {
        const size = ["call", "check", "fold", "limp"].includes(step.action.toLowerCase()) ? "" : amount(step);
        return `${step.player === drill.scenario.hero_position ? "You" : step.player} ${conjugate(verb(step.action), step.player === drill.scenario.hero_position)}${size}`;
      }),
  }));
}

function conjugate(text: string, you: boolean): string {
  return you ? text.replace(/s$/, "") : text;
}

/** What the player is facing, in table words. */
export function facingLine(drill: CanonicalDrill): string {
  const facing = drill.decision_point.facing;
  const villain = drill.scenario.villain_position;
  if (!facing || ["none", "check"].includes(facing.action.toLowerCase())) {
    return drill.decision_point.street === "preflop" ? "Your action" : "Action is on you";
  }
  const size = facing.size_pct_pot ? ` ${facing.size_pct_pot}% pot` : facing.size_bb && facing.action !== "limp" ? ` ${facing.size_bb}bb` : "";
  return `${villain} ${verb(facing.action)}${size}`;
}
