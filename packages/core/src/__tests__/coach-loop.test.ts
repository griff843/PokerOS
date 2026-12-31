import path from "node:path";
import { describe, expect, it } from "vitest";
import { BLOCK_ONE, conceptForDrill } from "../coach-concepts";
import { buildDailyLoop, DAILY_REPS, pickVariant, servableDrills } from "../coach-loop";
import { rateConcepts, scoreRep, type RatedRep } from "../concept-ratings";
import { assessDrillTruth } from "../drill-truth";
import { readCanonicalDrillsFromDirectory } from "../drills";
import { advanceRepair, type Mistake } from "../mistake-memory";
import { buildReasonCheck } from "../reason-check";
import { checkTeachBack } from "../teach-back";

const drills = readCanonicalDrillsFromDirectory(path.resolve(__dirname, "../../../../content/drills"));
const now = new Date("2027-01-10T18:00:00.000Z");
const day = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString();

function mistake(overrides: Partial<Mistake> = {}): Mistake {
  return {
    mistakeId: "m1", concept: "early_flat", drillId: "coach_ef_01", attemptId: "a1", createdAt: day(-1),
    chosenAction: "Call", correctAction: "Fold", reasoningOnly: false, stage: 0, dueAt: day(0), status: "open",
    lapses: 0, usedDrillIds: [], ...overrides,
  };
}

const base = { drills, history: [], mistakes: [], srs: [], ratings: rateConcepts([]), now, dayKey: "2027-01-10" };

describe("daily loop", () => {
  it("deals a full first day from verified hands, focused on block one", () => {
    const { focus, reps } = buildDailyLoop(base);
    expect(BLOCK_ONE).toContain(focus);
    expect(reps).toHaveLength(DAILY_REPS);
    expect(new Set(reps.map((rep) => rep.drill.drill_id)).size).toBe(DAILY_REPS);
    expect(reps.every((rep) => assessDrillTruth(rep.drill).servable)).toBe(true);
    expect(reps.filter((rep) => rep.concept === focus).length).toBeGreaterThanOrEqual(DAILY_REPS / 2);
    expect(reps.some((rep) => rep.teachBack)).toBe(true);
  });

  it("deals only edited hands with short prompts that hold back the answer", () => {
    const live = servableDrills(drills);
    expect(live).toHaveLength(58);
    for (const drill of live) {
      expect(drill.prompt.split(/\s+/).length, drill.drill_id).toBeLessThan(45);
      expect(drill.answer.explanation.split(/\s+/).length, drill.drill_id).toBeLessThan(75);
      expect(drill.prompt, drill.drill_id).not.toMatch(/\b(this is a|should|correct)\b/i);
    }
  });

  it("deals the same day again after a reload and shrinks as hands are played", () => {
    const ids = (loop: ReturnType<typeof buildDailyLoop>) => loop.reps.map((rep) => rep.drill.drill_id);
    expect(ids(buildDailyLoop(base))).toEqual(ids(buildDailyLoop(base)));
    expect(buildDailyLoop({ ...base, done: 11 }).reps).toHaveLength(1);
    expect(buildDailyLoop({ ...base, done: 12 }).reps).toEqual([]);
  });

  it("brings a due mistake back as a different hand, and leaves early ones alone", () => {
    const due = buildDailyLoop({ ...base, mistakes: [mistake()] }).reps.filter((rep) => rep.source === "repair");
    expect(due).toHaveLength(1);
    expect(due[0].concept).toBe("early_flat");
    expect(due[0].drill.drill_id).not.toBe("coach_ef_01");
    const early = buildDailyLoop({ ...base, mistakes: [mistake({ dueAt: day(1) })] });
    expect(early.reps.some((rep) => rep.source === "repair")).toBe(false);
  });

  it("uses a new hand at every stage of a repair", () => {
    const live = servableDrills(drills);
    const used: string[] = [];
    for (let stage = 0; stage < 4; stage += 1) {
      used.push(pickVariant(mistake({ stage, usedDrillIds: [...used] }), live, [])!.drill_id);
    }
    expect(new Set([...used, "coach_ef_01"]).size).toBe(5);
  });
});

describe("mistake memory", () => {
  it("needs four spaced clean reps, the last two explained", () => {
    let state = { stage: 0, lapses: 0 };
    const gaps: number[] = [];
    for (const explained of [false, false, true, true]) {
      const next = advanceRepair(state, { clean: true, explained }, now);
      expect(next.passed).toBe(true);
      gaps.push(Math.round((new Date(next.dueAt).getTime() - now.getTime()) / 86_400_000));
      state = next;
    }
    expect(gaps).toEqual([3, 7, 21, 0]);
    expect(state).toMatchObject({ stage: 4, status: "proven" });
  });

  it("does not advance on a right answer that was not explained, and restarts on a miss", () => {
    expect(advanceRepair({ stage: 2, lapses: 0 }, { clean: true, explained: false }, now)).toMatchObject({ passed: false, stage: 2 });
    expect(advanceRepair({ stage: 3, lapses: 1 }, { clean: false, explained: true }, now)).toMatchObject({ stage: 0, lapses: 2, status: "open" });
  });
});

describe("scoring and ratings", () => {
  it("keeps a right play with a wrong reason below the pass line", () => {
    expect(scoreRep({ actionCorrect: true, reasonCorrect: true, confidence: "certain" })).toMatchObject({ verdict: "clean", score: 1 });
    expect(scoreRep({ actionCorrect: true, reasonCorrect: false, confidence: "certain" }).score).toBeLessThan(0.6);
    expect(scoreRep({ actionCorrect: false, reasonCorrect: false, confidence: "certain" })).toMatchObject({ verdict: "miss", miscalibrated: true });
  });

  const reps = (count: number, score: number, spots = count): RatedRep[] => Array.from({ length: count }, (_, i) => ({
    drillId: `d${i % spots}`, concept: "early_flat", difficulty: 3, score, ts: day(i - 40),
  }));
  const rate = (list: RatedRep[]) => rateConcepts(list).find((rating) => rating.concept === "early_flat")!;

  it("shows no rating until there is enough varied evidence", () => {
    expect(rate(reps(7, 1))).toMatchObject({ level: "unrated", position: null });
    expect(rate(reps(20, 1, 2)).level).toBe("unrated");
    expect(rate(reps(10, 1)).position).not.toBeNull();
  });

  it("separates strong from weak play and narrows with evidence", () => {
    expect(rate(reps(12, 1)).position!).toBeGreaterThan(rate(reps(12, 0)).position!);
    const few = rate(reps(8, 0.5));
    const many = rate(reps(30, 0.5));
    expect(many.high - many.low).toBeLessThan(few.high - few.low);
  });
});

describe("reasons and explanations", () => {
  it("offers exactly one right reason, in an order that changes by day", () => {
    const orders = new Set<string>();
    for (const drill of servableDrills(drills)) {
      expect(buildReasonCheck(drill, "x").options.filter((option) => option.correct), drill.drill_id).toHaveLength(1);
    }
    const drill = drills.find((entry) => conceptForDrill(entry) === "early_flat")!;
    for (let i = 0; i < 12; i += 1) orders.add(buildReasonCheck(drill, `day${i}`).options.map((option) => option.id).join());
    expect(orders.size).toBeGreaterThan(1);
  });

  it("asks for their range, my hand and what flips it", () => {
    expect(checkTeachBack("Fold.").complete).toBe(false);
    expect(checkTeachBack("They have a tight range that is mostly AK, AQ and big pairs from there.").missing).toContain("what_flips_it");
    expect(checkTeachBack(
      "UTG has a tight range with AK and AQ. My king-queen is dominated and I need folds behind me. If the cutoff opened I would 3-bet."
    ).complete).toBe(true);
  });
});
