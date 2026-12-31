import type {
  CoachConcept,
  ConceptRating,
  DrillTruth,
  Mistake,
  PlannedRep,
  ReasonCheck,
  RepScore,
  TeachBackCheck,
} from "@poker-coach/core/browser";
import type { DecisionConfidence } from "./session-types";

export interface CoachRep extends PlannedRep {
  conceptName: string;
  reason: ReasonCheck;
  truth: DrillTruth;
}

export interface CoachToday {
  dayKey: string;
  done: number;
  target: number;
  clean: number;
  streak: number;
  totalReps: number;
  focus: CoachConcept & { rating: ConceptRating };
  mistakes: { open: number; due: number; proven: number };
  reps: CoachRep[];
}

export interface CoachRepSubmission {
  attemptId: string;
  dayKey: string;
  drillId: string;
  suitShift: number;
  /** The first answer. A second look teaches; it never rescues the score. */
  action: string;
  reasonId: string;
  confidence: DecisionConfidence;
  elapsedMs: number;
  mistakeId: string | null;
  teachBack: string | null;
}

export interface RepairChange {
  mistakeId: string;
  change: "opened" | "advanced" | "held" | "reset" | "proven" | "awaiting_grade";
  stage: number;
  dueAt: string;
}

export interface CoachRepResult extends RepScore {
  actionCorrect: boolean;
  reasonCorrect: boolean;
  teachBack: TeachBackCheck | null;
  repair: RepairChange | null;
}

export interface TeachBackResult {
  repair: RepairChange | null;
}

export interface MistakeCard extends Mistake {
  conceptName: string;
  standard: string;
  heroHand: [string, string] | null;
  board: string[];
  spot: string;
  explanation: string;
  dueInDays: number;
  reps: Array<{ ts: string; passed: boolean; stageAfter: number; words: string | null }>;
}

export interface RatingCard extends CoachConcept {
  rating: ConceptRating;
  drillsAvailable: number;
  explained: number;
  openMistakes: number;
  provenMistakes: number;
}
