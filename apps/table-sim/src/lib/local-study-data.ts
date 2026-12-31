import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { loadAllContent } from "../../../../packages/core/src/content-loader";
import { readCanonicalDrillsFromDirectory } from "../../../../packages/core/src/drills";
import { openDatabase } from "../../../../packages/db/src/index";
import {
  getAllAttempts,
  getAllImportedHands,
  getAllSrs,
  getUserFollowUpAssignmentAudits,
  getRecentHandImports,
  getSetting,
  setSetting,
  getUserDiagnosisHistory,
  getUserCoachingInputSnapshots,
  getUserInterventionDecisionSnapshots,
  getUserInterventions,
  getUserRetentionSchedules,
  getUserTransferEvaluationSnapshots,
} from "../../../../packages/db/src/repository";
import { ImportedHandSchema, isPlayable, type ImportedHand } from "@poker-coach/core/browser";
import { getLocalCoachingUserId } from "./coaching-memory";
import { refreshRetentionSchedules } from "./retention-scheduling";

export function resolveDrillsDir(): string {
  const candidates = [
    path.resolve(process.cwd(), "content", "drills"),
    path.resolve(process.cwd(), "..", "..", "content", "drills"),
  ];

  const found = candidates.find((candidate) => fs.existsSync(candidate));
  return found ?? candidates[0];
}

function findRepoRoot(): string {
  const candidates = [process.cwd(), path.resolve(process.cwd(), "..", "..")];
  return candidates.find((candidate) => fs.existsSync(path.join(candidate, "content", "drills"))) ?? process.cwd();
}

function preferredDbPath(): string {
  return process.env.COACH_DB_PATH ?? path.join(findRepoRoot(), ".local", "coach.db");
}

/** The study database, or null when nothing has been saved yet. */
export function resolveDbPath(): string | null {
  const dbPath = preferredDbPath();
  return fs.existsSync(dbPath) ? dbPath : null;
}

function contentFingerprint(contentDir: string): string {
  const hash = createHash("sha1");
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else hash.update(entry.name).update(fs.readFileSync(fullPath));
    }
  };
  walk(contentDir);
  return hash.digest("hex");
}

let loadedFor: string | null = null;

/**
 * Create the database on first use and keep its content in step with the
 * authored JSON. Attempts reference drills, so an unseeded database would
 * silently refuse every save.
 */
export function ensureStudyDatabase(): string {
  const dbPath = preferredDbPath();
  if (loadedFor === dbPath && fs.existsSync(dbPath)) return dbPath;

  const contentDir = path.join(findRepoRoot(), "content");
  const db = openDatabase(dbPath);
  try {
    const fingerprint = contentFingerprint(contentDir);
    if (getSetting(db, "content_fingerprint") !== fingerprint) {
      db.transaction(() => {
        loadAllContent(db, contentDir);
        setSetting(db, "content_fingerprint", fingerprint);
      })();
    }
  } finally {
    db.close();
  }
  loadedFor = dbPath;
  return dbPath;
}

function parseImportedHand(row: { structured_json: string }): ImportedHand {
  return ImportedHandSchema.parse(JSON.parse(row.structured_json));
}

export function loadLocalStudyData() {
  const drills = readCanonicalDrillsFromDirectory(resolveDrillsDir()).filter(isPlayable);
  const dbPath = ensureStudyDatabase();
  const db = openDatabase(dbPath);
  try {
    const userId = getLocalCoachingUserId();
    const attempts = getAllAttempts(db);
    const diagnoses = getUserDiagnosisHistory(db, userId);
    refreshRetentionSchedules({ db, attempts, diagnoses });
    return {
      drills,
      attempts,
      srs: getAllSrs(db),
      importedHands: getAllImportedHands(db).map((row) => parseImportedHand(row)),
      handImports: getRecentHandImports(db).map((row) => ({
        importId: row.import_id,
        source: row.source,
        status: row.status,
        totalHands: row.total_hands,
        parsedHands: row.parsed_hands,
        unsupportedHands: row.unsupported_hands,
        notes: JSON.parse(row.notes_json) as string[],
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
      diagnoses,
      interventions: getUserInterventions(db, userId),
      decisionSnapshots: getUserInterventionDecisionSnapshots(db, userId),
      retentionSchedules: getUserRetentionSchedules(db, userId),
      transferSnapshots: getUserTransferEvaluationSnapshots(db, userId),
      inputSnapshots: getUserCoachingInputSnapshots(db, userId),
      followUpAssignmentAudits: getUserFollowUpAssignmentAudits(db, userId),
    };
  } finally {
    db.close();
  }
}
