import { getAttempt, getAllAttempts, openDatabase, updateAttemptRecord } from "../../../../packages/db/src/index";
import type Database from "better-sqlite3";
import { computeSrsUpdate } from "../../../../packages/core/src/srs";
import { getSrs, insertAttempt, upsertSrs, type AttemptRow } from "../../../../packages/db/src/repository";
import { ensureStudyDatabase } from "./local-study-data";
import { syncCoachingMemoryForAttemptRow, syncCoachingMemoryForPersistedAttempt } from "./coaching-memory";
import { toAttemptInsertRow, type PersistedAttemptRecord, type StoredAttemptPayload } from "./study-attempts";

/** Save one attempt with everything that depends on it. Call inside a transaction. */
export function writeAttempt(db: Database.Database, record: PersistedAttemptRecord): void {
  insertAttempt(db, toAttemptInsertRow(record));
  upsertSrs(db, computeSrsUpdate(getSrs(db, record.drillId), {
    drillId: record.drillId,
    score: record.score,
    now: new Date(record.timestamp),
  }));
  syncCoachingMemoryForPersistedAttempt(db, record);
}

export function persistAttempt(record: PersistedAttemptRecord): void {
  const db = openDatabase(ensureStudyDatabase());
  try {
    db.transaction(() => writeAttempt(db, record))();
  } finally {
    db.close();
  }
}

export function persistAttemptPatch(args: { attemptId: string; reflection?: string; payload?: StoredAttemptPayload }): AttemptRow | undefined {
  const db = openDatabase(ensureStudyDatabase());
  try {
    updateAttemptRecord(db, args.attemptId, {
      reflection: args.reflection,
      user_answer_json: args.payload ? JSON.stringify(args.payload) : undefined,
    });
    const updated = getAttempt(db, args.attemptId);
    if (updated) {
      syncCoachingMemoryForAttemptRow(db, updated);
    }
    return updated;
  } finally {
    db.close();
  }
}

export function loadPersistedAttempts(): AttemptRow[] {
  const db = openDatabase(ensureStudyDatabase());
  try {
    return getAllAttempts(db);
  } finally {
    db.close();
  }
}
