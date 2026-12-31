import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import {
  advanceRepair,
  assessDrillTruth,
  buildDailyLoop,
  buildDiagnosticCapture,
  buildReasonCheck,
  checkTeachBack,
  chooseFocus,
  COACH_CONCEPTS,
  conceptForDrill,
  DAILY_REPS,
  firstRepairDueAt,
  getCoachConcept,
  rateConcepts,
  scoreRep,
  servableDrills,
  shiftSuits,
  type CanonicalDrill,
  type CoachConceptKey,
  type ConceptRating,
  type Mistake,
} from "@poker-coach/core/browser";
import { openDatabase } from "../../../../packages/db/src";
import {
  getAllMistakeReps,
  getAllMistakes,
  getAllTeachBacks,
  getMistake,
  getMistakeByAttempt,
  getMistakeRep,
  getTeachBack,
  gradeTeachBack,
  insertMistake,
  insertMistakeRep,
  insertTeachBack,
  updateMistakeProgress,
  type MistakeRepRow,
  type MistakeRow,
} from "../../../../packages/db/src/coach-repository";
import { getAllAttempts, getAllSrs, getAttempt, type AttemptRow } from "../../../../packages/db/src/repository";
import { readCanonicalDrillsFromDirectory } from "../../../../packages/core/src/drills";
import type {
  CoachRepResult,
  CoachRepSubmission,
  CoachToday,
  MistakeCard,
  RatingCard,
  TeachBackResult,
} from "./coach-types";
import { ensureStudyDatabase, resolveDrillsDir } from "./local-study-data";
import { writeAttempt } from "./study-persistence";

const DAY_MS = 86_400_000;

function withDatabase<T>(run: (db: Database.Database) => T): T {
  const db = openDatabase(ensureStudyDatabase());
  try {
    return run(db);
  } finally {
    db.close();
  }
}

function loadDrills(): CanonicalDrill[] {
  return readCanonicalDrillsFromDirectory(resolveDrillsDir());
}

/** Calendar day where the player is, not UTC. */
export function localDayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const sessionIdFor = (day: string) => `day:${day}`;

function toMistake(row: MistakeRow, reps: MistakeRepRow[]): Mistake {
  return {
    mistakeId: row.mistake_id,
    concept: row.concept as CoachConceptKey,
    drillId: row.drill_id,
    attemptId: row.attempt_id,
    createdAt: row.created_at,
    chosenAction: row.chosen_action,
    correctAction: row.correct_action,
    reasoningOnly: row.reasoning_only === 1,
    stage: row.stage,
    dueAt: row.due_at,
    status: row.status,
    lapses: row.lapses,
    usedDrillIds: reps.filter((rep) => rep.mistake_id === row.mistake_id).map((rep) => rep.drill_id),
  };
}

function ratingsFrom(attempts: AttemptRow[], drills: CanonicalDrill[]): ConceptRating[] {
  const byId = new Map(drills.map((drill) => [drill.drill_id, drill]));
  return rateConcepts(attempts.flatMap((attempt) => {
    const drill = byId.get(attempt.drill_id);
    return drill
      ? [{ drillId: drill.drill_id, concept: conceptForDrill(drill), difficulty: drill.difficulty, score: attempt.score, ts: attempt.ts }]
      : [];
  }));
}

function countStreak(attempts: AttemptRow[], now: Date): number {
  const days = new Set(attempts.map((attempt) => localDayKey(new Date(attempt.ts))));
  const cursor = new Date(now);
  // Today counts once it starts; an untouched today does not break the run.
  if (!days.has(localDayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(localDayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function loadToday(options: { now?: Date; extra?: number } = {}): CoachToday {
  const now = options.now ?? new Date();
  return withDatabase((db) => {
    const drills = loadDrills();
    const attempts = getAllAttempts(db);
    const reps = getAllMistakeReps(db);
    const mistakes = getAllMistakes(db).map((row) => toMistake(row, reps));
    const ratings = ratingsFrom(attempts, drills);
    const dayKey = localDayKey(now);
    const today = attempts.filter((attempt) => attempt.session_id === sessionIdFor(dayKey));
    const target = DAILY_REPS + (options.extra ?? 0);
    const loop = buildDailyLoop({
      // Chosen from how the day began, so a reload cannot switch topics halfway.
      focus: chooseFocus(ratingsFrom(attempts.filter((attempt) => !today.includes(attempt)), drills)),
      drills,
      history: attempts.map((attempt) => ({ drillId: attempt.drill_id, ts: attempt.ts })),
      mistakes,
      srs: getAllSrs(db),
      ratings,
      now,
      dayKey,
      target,
      done: today.length,
    });
    const focus = getCoachConcept(loop.focus);
    const focusRating = ratings.find((rating) => rating.concept === loop.focus)!;
    const open = mistakes.filter((mistake) => mistake.status === "open");

    return {
      dayKey,
      done: today.length,
      target,
      clean: today.filter((attempt) => attempt.score >= 1).length,
      streak: countStreak(attempts, now),
      totalReps: attempts.length,
      focus: { ...focus, rating: focusRating },
      mistakes: {
        open: open.length,
        due: open.filter((mistake) => new Date(mistake.dueAt).getTime() <= now.getTime()).length,
        proven: mistakes.length - open.length,
      },
      reps: loop.reps.map((rep) => ({
        ...rep,
        conceptName: getCoachConcept(rep.concept).name,
        reason: buildReasonCheck(rep.drill, dayKey),
        truth: assessDrillTruth(rep.drill),
      })),
    };
  });
}

export function submitRep(input: CoachRepSubmission, now = new Date()): CoachRepResult {
  return withDatabase((db) => db.transaction((): CoachRepResult => {
    const source = loadDrills().find((drill) => drill.drill_id === input.drillId);
    if (!source) throw new Error(`Unknown drill: ${input.drillId}`);
    const drill = shiftSuits(source, input.suitShift);
    const concept = conceptForDrill(drill);
    const check = buildReasonCheck(drill, input.dayKey);
    const option = check.options.find((entry) => entry.id === input.reasonId);
    if (!option) throw new Error(`Unknown reason: ${input.reasonId}`);

    const accepted = [drill.answer.correct, ...drill.answer.accepted].map((action) => action.toUpperCase());
    const actionCorrect = accepted.includes(input.action.toUpperCase());
    const rep = scoreRep({ actionCorrect, reasonCorrect: option.correct, confidence: input.confidence });
    const teachBack = input.teachBack == null ? null : checkTeachBack(input.teachBack);

    // A retried request must not count twice.
    if (getAttempt(db, input.attemptId)) {
      const mistakeId = getMistakeByAttempt(db, input.attemptId)?.mistake_id ?? input.mistakeId;
      const saved = mistakeId ? getMistake(db, mistakeId) : undefined;
      return { ...rep, actionCorrect, reasonCorrect: option.correct, teachBack, repair: saved ? describeRepair(saved, input.mistakeId ? "advanced" : "opened") : null };
    }

    const capture = check.promptId
      ? buildDiagnosticCapture({ drill, correct: actionCorrect, confidence: input.confidence, promptId: check.promptId, optionId: option.id })
      : null;

    writeAttempt(db, {
      attemptId: input.attemptId,
      sessionId: sessionIdFor(input.dayKey),
      drillId: drill.drill_id,
      selectedAction: input.action,
      correctness: actionCorrect,
      confidence: input.confidence,
      tags: option.correct ? drill.answer.required_tags : [],
      reflection: input.teachBack?.trim() ?? "",
      timestamp: now.toISOString(),
      score: rep.score,
      elapsedMs: Math.max(0, Math.round(input.elapsedMs)),
      missedTags: option.correct ? [] : drill.answer.required_tags,
      activePool: "baseline",
      payload: {
        selection: {
          drill,
          kind: input.mistakeId ? "review" : "new",
          reason: input.mistakeId ? "weakness_review" : "new_material_fill",
          matchedWeaknessTargets: [],
          metadata: { priorAttempts: 0 },
        },
        resolvedAnswer: drill.answer,
        userSizeBucket: null,
        matchedTags: option.correct ? drill.answer.required_tags : [],
        actionScore: actionCorrect ? 0.5 : 0,
        sizingScore: 0,
        tagScore: option.correct ? 0.5 : 0,
        diagnostic: capture
          ? {
              promptId: capture.promptId,
              prompt: capture.prompt,
              promptType: capture.promptType,
              concept: capture.concept,
              expectedReasoning: capture.expectedReasoning,
              optionId: capture.optionId,
              optionLabel: capture.optionLabel,
              result: capture,
            }
          : null,
      },
    });

    if (input.teachBack != null && teachBack) {
      insertTeachBack(db, {
        attempt_id: input.attemptId,
        mistake_id: input.mistakeId ?? null,
        drill_id: drill.drill_id,
        concept,
        ts: now.toISOString(),
        text: input.teachBack.trim(),
        complete: teachBack.complete ? 1 : 0,
        matched: null,
      });
    }

    const clean = rep.verdict === "clean";
    const base = { ...rep, actionCorrect, reasonCorrect: option.correct, teachBack };

    if (input.mistakeId) {
      const mistake = getMistake(db, input.mistakeId);
      if (!mistake || !canSettle(mistake, now)) return { ...base, repair: null };
      // An explained repair is settled when the player grades the explanation.
      if (clean && teachBack) return { ...base, repair: describeRepair(mistake, "awaiting_grade") };
      return { ...base, repair: settleRepair(db, mistake, { attemptId: input.attemptId, drillId: drill.drill_id, clean, explained: false }, now) };
    }

    if (clean) return { ...base, repair: null };
    const mistake: MistakeRow = {
      mistake_id: randomUUID(),
      concept,
      drill_id: drill.drill_id,
      attempt_id: input.attemptId,
      created_at: now.toISOString(),
      chosen_action: labelFor(drill, input.action),
      correct_action: labelFor(drill, drill.answer.correct),
      reasoning_only: actionCorrect ? 1 : 0,
      stage: 0,
      due_at: firstRepairDueAt(now),
      status: "open",
      lapses: 0,
    };
    insertMistake(db, mistake);
    return { ...base, repair: describeRepair(mistake, "opened") };
  })());
}

function labelFor(drill: CanonicalDrill, action: string): string {
  return drill.options.find((option) => option.key.toUpperCase() === action.toUpperCase())?.label ?? action;
}

/** A second tab can submit a repair that has already moved on. Only a due one counts. */
function canSettle(mistake: MistakeRow, now: Date): boolean {
  return mistake.status === "open" && new Date(mistake.due_at).getTime() <= now.getTime();
}

function settleRepair(
  db: Database.Database,
  mistake: MistakeRow,
  rep: { attemptId: string; drillId: string; clean: boolean; explained: boolean },
  now: Date
) {
  const outcome = advanceRepair(mistake, rep, now);
  const next = { stage: outcome.stage, due_at: outcome.dueAt, status: outcome.status, lapses: outcome.lapses };
  updateMistakeProgress(db, mistake.mistake_id, next);
  insertMistakeRep(db, {
    attempt_id: rep.attemptId,
    mistake_id: mistake.mistake_id,
    drill_id: rep.drillId,
    ts: now.toISOString(),
    passed: outcome.passed ? 1 : 0,
    stage_before: mistake.stage,
    stage_after: outcome.stage,
  });
  return describeRepair({ ...mistake, ...next }, outcome.status === "proven" ? "proven" : outcome.passed ? "advanced" : rep.clean ? "held" : "reset");
}

function describeRepair(row: MistakeRow, change: NonNullable<CoachRepResult["repair"]>["change"]): NonNullable<CoachRepResult["repair"]> {
  return { mistakeId: row.mistake_id, change, stage: row.stage, dueAt: row.due_at };
}

export function gradeExplanation(attemptId: string, matched: boolean, now = new Date()): TeachBackResult {
  return withDatabase((db) => db.transaction((): TeachBackResult => {
    const teachBack = getTeachBack(db, attemptId);
    if (!teachBack) throw new Error(`No explanation saved for attempt ${attemptId}`);
    if (teachBack.matched !== null) return { repair: null };
    gradeTeachBack(db, attemptId, matched);

    const mistake = teachBack.mistake_id ? getMistake(db, teachBack.mistake_id) : undefined;
    if (!mistake || !canSettle(mistake, now) || getMistakeRep(db, attemptId)) return { repair: null };
    const attempt = getAttempt(db, attemptId);
    return {
      repair: settleRepair(db, mistake, {
        attemptId,
        drillId: teachBack.drill_id,
        clean: (attempt?.score ?? 0) >= 1,
        explained: teachBack.complete === 1 && matched,
      }, now),
    };
  })());
}

export function loadMistakes(now = new Date()): MistakeCard[] {
  return withDatabase((db) => {
    const drills = new Map(loadDrills().map((drill) => [drill.drill_id, drill]));
    const reps = getAllMistakeReps(db);
    const explained = new Map(getAllTeachBacks(db).map((row) => [row.attempt_id, row]));
    return getAllMistakes(db).flatMap((row) => {
      const drill = drills.get(row.drill_id);
      if (!drill) return [];
      const mistake = toMistake(row, reps);
      return [{
        ...mistake,
        conceptName: getCoachConcept(mistake.concept).name,
        standard: getCoachConcept(mistake.concept).standard,
        heroHand: drill.scenario.hero_hand ?? null,
        board: drill.scenario.board ? [...drill.scenario.board.flop, drill.scenario.board.turn, drill.scenario.board.river].filter((card): card is string => Boolean(card)) : [],
        spot: `${drill.scenario.hero_position} vs ${drill.scenario.villain_position}, ${drill.decision_point.street}`,
        explanation: drill.answer.explanation,
        dueInDays: Math.max(0, Math.ceil((new Date(row.due_at).getTime() - now.getTime()) / DAY_MS)),
        reps: reps.filter((rep) => rep.mistake_id === row.mistake_id).map((rep) => ({
          ts: rep.ts,
          passed: rep.passed === 1,
          stageAfter: rep.stage_after,
          words: explained.get(rep.attempt_id)?.text ?? null,
        })),
      }];
    });
  });
}

export function loadRatings(): RatingCard[] {
  return withDatabase((db) => {
    const drills = loadDrills();
    const live = servableDrills(drills);
    const attempts = getAllAttempts(db);
    const teachBacks = getAllTeachBacks(db);
    const mistakes = getAllMistakes(db);
    const ratings = new Map(ratingsFrom(attempts, drills).map((rating) => [rating.concept, rating]));
    return COACH_CONCEPTS.map((concept) => ({
      ...concept,
      rating: ratings.get(concept.key)!,
      drillsAvailable: live.filter((drill) => conceptForDrill(drill) === concept.key).length,
      explained: teachBacks.filter((row) => row.concept === concept.key && row.complete === 1 && row.matched === 1).length,
      openMistakes: mistakes.filter((row) => row.concept === concept.key && row.status === "open").length,
      provenMistakes: mistakes.filter((row) => row.concept === concept.key && row.status === "proven").length,
    }));
  });
}
