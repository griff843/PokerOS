import type { CoachConceptKey } from "./coach-concepts";

/** Days until the next variant, by stage. Clearing the last one proves the fix. */
export const REPAIR_INTERVALS = [1, 3, 7, 21];
export const PROVEN_STAGE = REPAIR_INTERVALS.length;
/** From this stage on, a correct answer alone does not advance the repair. */
export const EXPLAIN_FROM_STAGE = 2;
const DAY_MS = 86_400_000;

export type MistakeStatus = "open" | "proven";

export interface Mistake {
  mistakeId: string;
  concept: CoachConceptKey;
  drillId: string;
  attemptId: string;
  createdAt: string;
  chosenAction: string;
  correctAction: string;
  /** True when the action was right and the reasoning was not. */
  reasoningOnly: boolean;
  stage: number;
  dueAt: string;
  status: MistakeStatus;
  lapses: number;
  /** Drills already used to test this repair, oldest first. */
  usedDrillIds: string[];
}

export interface RepairOutcome {
  passed: boolean;
  stage: number;
  dueAt: string;
  status: MistakeStatus;
  lapses: number;
}

function addDays(now: Date, days: number): string {
  return new Date(now.getTime() + days * DAY_MS).toISOString();
}

export function firstRepairDueAt(now: Date): string {
  return addDays(now, REPAIR_INTERVALS[0]);
}

export function needsTeachBack(stage: number): boolean {
  return stage >= EXPLAIN_FROM_STAGE;
}

/**
 * Advance or reset a repair after one variant.
 * A clean answer without the required explanation holds the stage and returns
 * tomorrow, so nothing is proven by picking the right button.
 */
export function advanceRepair(
  mistake: Pick<Mistake, "stage" | "lapses">,
  rep: { clean: boolean; explained: boolean },
  now: Date
): RepairOutcome {
  if (!rep.clean) {
    return { passed: false, stage: 0, dueAt: addDays(now, REPAIR_INTERVALS[0]), status: "open", lapses: mistake.lapses + 1 };
  }
  if (needsTeachBack(mistake.stage) && !rep.explained) {
    return { passed: false, stage: mistake.stage, dueAt: addDays(now, 1), status: "open", lapses: mistake.lapses };
  }
  const stage = mistake.stage + 1;
  if (stage >= PROVEN_STAGE) {
    return { passed: true, stage: PROVEN_STAGE, dueAt: now.toISOString(), status: "proven", lapses: mistake.lapses };
  }
  return { passed: true, stage, dueAt: addDays(now, REPAIR_INTERVALS[stage]), status: "open", lapses: mistake.lapses };
}
