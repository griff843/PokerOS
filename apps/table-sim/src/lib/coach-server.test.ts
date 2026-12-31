import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "@poker-coach/db";
import { gradeExplanation, loadMistakes, loadRatings, loadToday, submitRep } from "./coach-server";
import type { CoachRep } from "./coach-types";

const DAY_MS = 86_400_000;
const START = new Date("2027-01-04T18:00:00.000Z");
const WORDS = "They have a strong range here. My hand is behind what calls and I need folds. If the player opened wider I would change it.";
let dir: string;
let dbPath: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "coach-"));
  dbPath = path.join(dir, "coach.db");
  process.env.COACH_DB_PATH = dbPath;
});
afterEach(() => {
  delete process.env.COACH_DB_PATH;
  fs.rmSync(dir, { recursive: true, force: true });
});

let next = 0;
function play(rep: CoachRep, dayKey: string, right: boolean, now: Date, attemptId = `attempt-${next += 1}`) {
  const { drill, reason } = rep;
  const accepted = [drill.answer.correct, ...drill.answer.accepted];
  const result = submitRep({
    attemptId,
    dayKey,
    drillId: drill.drill_id,
    suitShift: rep.suitShift,
    action: right ? drill.answer.correct : drill.options.find((option) => !accepted.includes(option.key))!.key,
    reasonId: reason.options.find((option) => option.correct === right)!.id,
    confidence: "certain",
    elapsedMs: 4000,
    mistakeId: rep.mistakeId,
    teachBack: rep.teachBack ? WORDS : null,
  }, now);
  const graded = rep.teachBack ? gradeExplanation(attemptId, right, now) : null;
  return { result, repair: graded?.repair ?? result.repair, attemptId };
}

function rows(sql: string) {
  const db = openDatabase(dbPath);
  try {
    return db.prepare(sql).all() as Array<Record<string, unknown>>;
  } finally {
    db.close();
  }
}

describe("coach loop persistence", () => {
  it("starts from no database at all and deals a full day", () => {
    expect(fs.existsSync(dbPath)).toBe(false);
    const today = loadToday({ now: START });
    expect(today.reps).toHaveLength(12);
    expect(loadMistakes(START)).toEqual([]);
    expect(loadRatings().every((card) => card.rating.level === "unrated")).toBe(true);
  });

  it("writes play to the database and reads it back for review", () => {
    const today = loadToday({ now: START });
    const { attemptId, result } = play(today.reps[0], today.dayKey, false, START);
    expect(result).toMatchObject({ verdict: "miss", repair: { change: "opened" } });

    expect(rows("SELECT attempt_id, drill_id, score FROM attempts")).toEqual([
      { attempt_id: attemptId, drill_id: today.reps[0].drill.drill_id, score: 0 },
    ]);
    expect(rows("SELECT drill_id FROM srs")).toHaveLength(1);
    expect(loadMistakes(START)).toMatchObject([{ drillId: today.reps[0].drill.drill_id, stage: 0, dueInDays: 1 }]);
    expect(loadToday({ now: START })).toMatchObject({ done: 1, clean: 0, mistakes: { open: 1, due: 0 } });
  });

  it("counts a retried save once", () => {
    const today = loadToday({ now: START });
    play(today.reps[0], today.dayKey, false, START, "same");
    play(today.reps[0], today.dayKey, false, START, "same");
    // Reloading halfway keeps the day's focus.
    expect(loadToday({ now: START }).focus.key).toBe(today.focus.key);
    expect(rows("SELECT * FROM attempts")).toHaveLength(1);
    expect(rows("SELECT * FROM mistakes")).toHaveLength(1);
  });

  it("proves a fix only after four spaced, different hands", () => {
    const first = loadToday({ now: START });
    const miss = first.reps[0];
    play(miss, first.dayKey, false, START);

    const tested: string[] = [];
    let now = START;
    for (const gap of [1, 3, 7, 21]) {
      const early = new Date(now.getTime() + (gap - 0.5) * DAY_MS);
      expect(loadToday({ now: early }).reps.some((rep) => rep.mistakeId)).toBe(false);
      now = new Date(now.getTime() + gap * DAY_MS);
      const today = loadToday({ now });
      const repair = today.reps.find((rep) => rep.mistakeId)!;
      expect(repair.concept).toBe(miss.concept);
      tested.push(repair.drill.drill_id);
      expect(play(repair, today.dayKey, true, now).repair).toMatchObject({ stage: tested.length });
    }
    expect(new Set([...tested, miss.drill.drill_id]).size).toBe(5);
    expect(rows("SELECT status, stage FROM mistakes")).toEqual([{ status: "proven", stage: 4 }]);
    expect(loadRatings().find((card) => card.key === miss.concept)).toMatchObject({ provenMistakes: 1, openMistakes: 0, explained: 2 });
  });

  it("ignores a second tab's copy of a repair that already moved on", () => {
    play(loadToday({ now: START }).reps[0], loadToday({ now: START }).dayKey, false, START);
    let now = START;
    for (const [stage, gap] of [1, 3, 7].entries()) {
      now = new Date(now.getTime() + gap * DAY_MS);
      const today = loadToday({ now });
      const repair = today.reps.find((rep) => rep.mistakeId)!;
      expect(play(repair, today.dayKey, true, now).repair).toMatchObject({ stage: stage + 1 });
      expect(play(repair, today.dayKey, true, now).repair).toBeNull();
      expect(rows("SELECT stage, status FROM mistakes")).toEqual([{ stage: stage + 1, status: "open" }]);
    }
  });

  it("deals a full day for three straight weeks", () => {
    for (let d = 0; d < 21; d += 1) {
      const now = new Date(START.getTime() + d * DAY_MS);
      const today = loadToday({ now });
      expect(today.reps, `day ${d + 1}`).toHaveLength(12);
      today.reps.forEach((rep, i) => play(rep, today.dayKey, (d + i) % 4 !== 0, now));
      expect(loadToday({ now }).reps).toEqual([]);
    }
    expect(rows("SELECT * FROM attempts")).toHaveLength(252);
  }, 60_000);
});
