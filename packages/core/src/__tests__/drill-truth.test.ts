import path from "node:path";
import { describe, expect, it } from "vitest";
import { conceptForDrill } from "../coach-concepts";
import { assessDrillTruth } from "../drill-truth";
import { readCanonicalDrillsFromDirectory } from "../drills";
import type { CanonicalDrill } from "../schemas";
import { shiftSuits, shiftText, SUIT_SHIFT_COUNT } from "../suit-variants";

const drills = readCanonicalDrillsFromDirectory(path.resolve(__dirname, "../../../../content/drills"));
const byId = (id: string) => structuredClone(drills.find((drill) => drill.drill_id === id)!);

describe("drill truth", () => {
  it("pulls a drill whose stated range contradicts its answer", () => {
    const drill = byId("gold_bc_btnbb_04");
    expect(assessDrillTruth(drill)).toMatchObject({ servable: false });
  });

  it("flips from checked to disputed when a bet-or-check answer is reversed", () => {
    const drill = byId("coach_rv_01");
    expect(assessDrillTruth(drill)).toMatchObject({ tier: "checked", servable: true });
    drill.answer.correct = "CHECK";
    expect(assessDrillTruth(drill)).toMatchObject({ tier: "disputed", servable: false });
  });

  it("never upgrades an unconfirmed answer, and never serves one", () => {
    const drill = byId("coach_ef_01");
    expect(assessDrillTruth(drill).tier).toBe("consensus");
    delete drill.metadata!.provenance;
    expect(assessDrillTruth(drill)).toMatchObject({ tier: "unreviewed", servable: false });
  });

  it("refuses to compute from a range it can only partly read", () => {
    const drill = byId("coach_rp_01");
    drill.coaching_context!.bet_model!.calls[0].combos.push("some kings");
    expect(assessDrillTruth(drill).bet).toBeNull();
  });

  it("catches impossible cards and impossible action order", () => {
    const cards = byId("coach_rp_01");
    cards.scenario.board!.river = cards.scenario.hero_hand![0];
    expect(assessDrillTruth(cards).tier).toBe("broken");

    const order = byId("coach_ef_01");
    order.scenario.action_history.push({ street: "preflop", player: "BTN", action: "call", size_bb: 3 });
    expect(assessDrillTruth(order).tier).toBe("broken");
  });

  it("does not claim a solver run anywhere in the library", () => {
    expect(drills.filter((drill) => assessDrillTruth(drill).tier === "solver")).toEqual([]);
  });

  it("keeps every tier and every concept when suits change", () => {
    for (const drill of drills.filter((entry) => assessDrillTruth(entry).servable)) {
      for (let shift = 1; shift < SUIT_SHIFT_COUNT; shift += 1) {
        const variant: CanonicalDrill = shiftSuits(drill, shift);
        expect(assessDrillTruth(variant).tier).toBe(assessDrillTruth(drill).tier);
        expect(conceptForDrill(variant)).toBe(conceptForDrill(drill));
        expect(variant.scenario.hero_hand).not.toEqual(drill.scenario.hero_hand);
      }
    }
  });

  it("shifts suits in prose without touching ordinary words", () => {
    expect(shiftText("As the raiser, you hold As5s and no spade.", 1)).toBe("As the raiser, you hold Ah5h and no heart.");
  });
});

describe("daily loop hands", () => {
  const block = drills.filter((drill) => drill.drill_id.startsWith("coach_"));

  it("are all dealt, all explain why, and never have a dominant answer", () => {
    expect(block).toHaveLength(58);
    for (const drill of block) {
      expect(assessDrillTruth(drill).servable, drill.drill_id).toBe(true);
      expect(drill.diagnostic_prompts?.[0].options?.filter((option) => option.matches_expected), drill.drill_id).toHaveLength(1);
      expect(drill.coaching_context?.common_mistake, drill.drill_id).toBeTruthy();
    }
    // If one button were right almost every time, the player would learn the button.
    const groups = new Map<string, string[]>();
    for (const drill of block) groups.set(drill.node_id, [...(groups.get(drill.node_id) ?? []), drill.answer.correct]);
    for (const [node, answers] of groups) {
      const most = Math.max(...[...new Set(answers)].map((answer) => answers.filter((entry) => entry === answer).length));
      expect(most / answers.length, node).toBeLessThanOrEqual(0.65);
    }
  });
});
