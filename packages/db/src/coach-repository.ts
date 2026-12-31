import type Database from "better-sqlite3";

export interface MistakeRow {
  mistake_id: string;
  concept: string;
  drill_id: string;
  attempt_id: string;
  created_at: string;
  chosen_action: string;
  correct_action: string;
  reasoning_only: number;
  stage: number;
  due_at: string;
  status: "open" | "proven";
  lapses: number;
}

export interface MistakeRepRow {
  attempt_id: string;
  mistake_id: string;
  drill_id: string;
  ts: string;
  passed: number;
  stage_before: number;
  stage_after: number;
}

export interface TeachBackRow {
  attempt_id: string;
  mistake_id: string | null;
  drill_id: string;
  concept: string;
  ts: string;
  text: string;
  complete: number;
  /** Null until the player has compared it with the coach's line. */
  matched: number | null;
}

export function insertMistake(db: Database.Database, row: MistakeRow): void {
  db.prepare(`
    INSERT INTO mistakes (mistake_id, concept, drill_id, attempt_id, created_at, chosen_action, correct_action, reasoning_only, stage, due_at, status, lapses)
    VALUES (@mistake_id, @concept, @drill_id, @attempt_id, @created_at, @chosen_action, @correct_action, @reasoning_only, @stage, @due_at, @status, @lapses)
  `).run(row);
}

export function updateMistakeProgress(
  db: Database.Database,
  mistakeId: string,
  progress: Pick<MistakeRow, "stage" | "due_at" | "status" | "lapses">
): void {
  db.prepare("UPDATE mistakes SET stage = @stage, due_at = @due_at, status = @status, lapses = @lapses WHERE mistake_id = @mistakeId")
    .run({ ...progress, mistakeId });
}

export function getMistake(db: Database.Database, mistakeId: string): MistakeRow | undefined {
  return db.prepare("SELECT * FROM mistakes WHERE mistake_id = ?").get(mistakeId) as MistakeRow | undefined;
}

export function getMistakeByAttempt(db: Database.Database, attemptId: string): MistakeRow | undefined {
  return db.prepare("SELECT * FROM mistakes WHERE attempt_id = ?").get(attemptId) as MistakeRow | undefined;
}

export function getAllMistakes(db: Database.Database): MistakeRow[] {
  return db.prepare("SELECT * FROM mistakes ORDER BY status = 'proven', due_at").all() as MistakeRow[];
}

export function insertMistakeRep(db: Database.Database, row: MistakeRepRow): void {
  db.prepare(`
    INSERT INTO mistake_reps (attempt_id, mistake_id, drill_id, ts, passed, stage_before, stage_after)
    VALUES (@attempt_id, @mistake_id, @drill_id, @ts, @passed, @stage_before, @stage_after)
  `).run(row);
}

export function getAllMistakeReps(db: Database.Database): MistakeRepRow[] {
  return db.prepare("SELECT * FROM mistake_reps ORDER BY ts").all() as MistakeRepRow[];
}

export function getMistakeRep(db: Database.Database, attemptId: string): MistakeRepRow | undefined {
  return db.prepare("SELECT * FROM mistake_reps WHERE attempt_id = ?").get(attemptId) as MistakeRepRow | undefined;
}

export function insertTeachBack(db: Database.Database, row: TeachBackRow): void {
  db.prepare(`
    INSERT INTO teach_backs (attempt_id, mistake_id, drill_id, concept, ts, text, complete, matched)
    VALUES (@attempt_id, @mistake_id, @drill_id, @concept, @ts, @text, @complete, @matched)
  `).run(row);
}

export function getTeachBack(db: Database.Database, attemptId: string): TeachBackRow | undefined {
  return db.prepare("SELECT * FROM teach_backs WHERE attempt_id = ?").get(attemptId) as TeachBackRow | undefined;
}

export function gradeTeachBack(db: Database.Database, attemptId: string, matched: boolean): void {
  db.prepare("UPDATE teach_backs SET matched = ? WHERE attempt_id = ?").run(matched ? 1 : 0, attemptId);
}

export function getAllTeachBacks(db: Database.Database): TeachBackRow[] {
  return db.prepare("SELECT * FROM teach_backs ORDER BY ts DESC").all() as TeachBackRow[];
}
