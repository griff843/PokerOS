import { describe, expect, it } from "vitest";
import { equityByRunout, evaluateHand, expandRange, foldsNeeded, handClass, priceToCall, riverEquity } from "../hand-math";

const cards = (text: string) => text.match(/../g)!;

describe("hand evaluation", () => {
  it("names every class, including the wheel", () => {
    expect(handClass(cards("As5s9s8d6cKh7d"))).toBe("straight");
    expect(handClass(cards("Ah2d3c4s5hKdKc"))).toBe("straight");
    expect(handClass(cards("AhAdAcKsKhKd2c"))).toBe("full house");
    expect(handClass(cards("9h8h7h6h5hAcAd"))).toBe("straight flush");
    expect(handClass(cards("AhKhQh2h3h3c3d"))).toBe("flush");
  });

  it("orders hands and splits when only the board plays", () => {
    const board = "AhKdQcJsTd";
    expect(evaluateHand(cards(`2c3c${board}`))).toBe(evaluateHand(cards(`4h4d${board}`)));
    expect(evaluateHand(cards("AhKc2d2s5c8h9d"))).toBeLessThan(evaluateHand(cards("AhAc2d7s5c8h9d")));
    // Three pairs: the best two play with the best remaining card.
    expect(evaluateHand(cards("KhKdQhQdJhJdAs"))).toBe(evaluateHand(cards("KhKdQhQdJh2dAs")));
  });
});

describe("ranges and prices", () => {
  it("removes blocked and duplicate combos and reports what it cannot read", () => {
    expect(expandRange(["AA"]).combos).toHaveLength(6);
    expect(expandRange(["AK"]).combos).toHaveLength(16);
    expect(expandRange(["AA", "AKs"], ["As"]).combos).toHaveLength(6);
    expect(expandRange(["77-99", "88"]).combos).toHaveLength(18);
    expect(expandRange(["AKs", "missed hearts"]).skipped).toEqual(["missed hearts"]);
  });

  it("computes exact river equity and the cost of a call", () => {
    expect(riverEquity(cards("AhKh"), cards("As7d2c9h4s"), [cards("QcQd"), cards("7c7s")])).toBe(0.5);
    expect(priceToCall(100)).toBeCloseTo(1 / 3);
    expect(foldsNeeded(100)).toBe(0.5);
  });

  it("averages over every remaining river", () => {
    const equity = equityByRunout(cards("AhKh"), cards("Qh7h2c3d"), [cards("QcJd")]);
    // 9 hearts, 3 aces and 3 kings out of 44 rivers.
    expect(equity).toBeCloseTo(15 / 44);
  });
});
