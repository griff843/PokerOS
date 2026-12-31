# Poker OS — Coach Equivalence Gap Tracker

## Purpose

This document tracks which capabilities required for **coach-level training** are currently:

- Complete
- Partially implemented
- Missing

It should be updated as development progresses.

> **Audited 2026-12-31 (issue #15).** Every row that said Missing or Partial was checked against code, and each one now names the file that proves it. "Complete" means the path runs and has a test or was played end to end. It does not mean the teaching is as good as it could be.

---

# Current Capability Status

## Daily Coaching Loop

| Capability | Status | Proof |
|---|---|---|
| Twelve hands a day, repairs first | Complete | `packages/core/src/coach-loop.ts`, `/app/today`, `/api/coach/today` |
| Mistake memory with spaced, different hands | Complete | `packages/core/src/mistake-memory.ts`, tables `mistakes` and `mistake_reps` in `packages/db/src/migrations.ts` |
| Teach-back before a fix counts | Complete | `packages/core/src/teach-back.ts`, table `teach_backs`, `/api/coach/teach-backs`. It checks structure only. The player grades the content. |
| Per-concept ratings with uncertainty | Complete | `packages/core/src/concept-ratings.ts`, `/app/ratings` |

## Training Loop

| Capability | Status |
|---|---|
| Command Center guidance | Complete |
| Structured session planning | Complete |
| Session review coaching | Complete |
| Weakness Explorer | Complete |
| Growth Profile | Complete |

## Learning Transparency

| Capability | Status | Proof, or what is missing |
|---|---|---|
| Honest missing-data handling | Complete | |
| Replay streets | Complete | |
| Drill truth labels | Complete | `packages/core/src/drill-truth.ts`, `pnpm audit:truth` |
| Mixed strategy framing | Partial | `apps/table-sim/src/lib/learning-transparency.ts` renders `strategy_mix`, but 0 of 299 drills carry one. Issue #24. |
| Solver frequency display | Missing | No solver output exists in the repo. `metadata.provenance.basis: "solver"` is reserved for a real, recorded run. |

## Player Intelligence

| Capability | Status | Proof, or what is missing |
|---|---|---|
| Concept graph | Complete | |
| Concept snapshots | Complete | |
| Weakness inference | Complete | |
| Recommendation engine | Partial | Works (`packages/core/src/intervention-recommendations.ts`), but ranks older drills whose answers nobody has confirmed. |
| Intervention planning | Complete | `apps/table-sim/src/lib/session-plan-server.ts`, `/api/intervention-plan`, `/app/training/session/[id]`. Status moves in `apps/table-sim/src/lib/coaching-memory.ts`. A day-one plan with no history now falls back to a normal session (`session-plan-server.test.ts`). |

## Range Teaching

| Capability | Status | Proof, or what is missing |
|---|---|---|
| Range-aware explanation text | Partial | `packages/core/src/drill-coach.ts`. 151 of 299 drills have a range. |
| Visible combo ranges | Complete | `apps/table-sim/src/components/coach/RangeGrid.tsx` |
| Value/bluff bucket visualization | Complete | Same grid, fed by `apps/table-sim/src/lib/range-view.ts`. Only on the daily loop. The older review screens still list ranges as text. Issue #19. |
| Blocker-aware explanations | Partial | Written per drill. Hands the player holds are removed from the grid, but blocker value is not computed. |

## Persistence

| Capability | Status | Proof, or what is missing |
|---|---|---|
| Persistent learner model | Complete | Built from saved attempts on every load: `apps/table-sim/src/lib/local-study-data.ts`, `apps/table-sim/src/lib/coach-server.ts` |
| Persistent session attempts | Complete | `apps/table-sim/src/lib/study-persistence.ts` (`writeAttempt`), table `attempts`, test `coach-server.test.ts` |
| Persistent review queue | Complete | `/api/review-queue`. Web play now updates `srs` in the same transaction as the attempt. Before this audit it did not. |
| Cross-session coaching memory | Complete | `coaching_diagnoses`, `coaching_interventions`, `intervention_decision_snapshots` and `retention_schedules`, written through `coaching-memory.ts` and `retention-scheduling.ts` |

## Diagnostic Coaching

| Capability | Status | Proof, or what is missing |
|---|---|---|
| Reasoning prompts | Complete | `packages/core/src/reason-check.ts` on the daily loop, `apps/table-sim/src/components/play/CoachingPanel.tsx` on the older table |
| Misunderstanding classification | Complete | The chosen reason is saved as a diagnosis: `createDiagnosis` path in `packages/db/src/repository.ts`, table `coaching_diagnoses` |
| Concept misunderstanding detection | Partial | Needs an authored question. 149 of 299 drills have one. The daily loop deals only drills with a confirmed answer. Issue #18. |

## Content Depth

| Capability | Status | Proof, or what is missing |
|---|---|---|
| Rich drill schema | Complete | `packages/core/src/schemas.ts`, `docs/content/DRILL_SCHEMA.md` |
| Action history per drill | Partial | 274 of 299 |
| Strategy mix per drill | Missing | 0 of 299. Issue #24. |
| Coaching context per drill | Partial | 274 of 299 |
| Confirmed answers | Partial | `pnpm audit:truth`: 79 checked by arithmetic, 24 standard theory, 171 unconfirmed, 25 pulled. The daily loop deals 58, all from the first two groups and all edited for it (`metadata.loop_ready`). Many older checked drills reach the right action with a wordy or partly wrong explanation, so they stay out until someone rewrites them. |

## Real Hand Analysis

| Capability | Status | Proof, or what is missing |
|---|---|---|
| Hand history ingestion | Partial | `packages/core/src/real-hands.ts` reads PokerStars text and manual entry (`/app/hands`). No PokerTracker or HM2 import. Issues #21 and #22. |
| Real-play leak analysis | Partial | `packages/core/src/real-hands.ts`, `apps/table-sim/src/lib/real-hand-bridge.ts`, `/api/real-hands`. Limited to concepts the parser recognises. |
| Practice vs real-play comparison | Partial | `buildRealHandsSnapshot` in `apps/table-sim/src/lib/real-hands.ts`. Real hands do not yet move the ratings on `/app/ratings`. Issue #20. |

---

# Priority Order

The next development phases should focus on:

1. Persistent coaching depth
2. Rich drill truth
3. Range visualization
4. Diagnostic coaching
5. Real hand analysis

---

# Notes

The current Poker OS architecture is already ahead of most poker training tools.

The primary remaining challenge is **increasing training truth and coaching depth**, not adding more product surfaces.