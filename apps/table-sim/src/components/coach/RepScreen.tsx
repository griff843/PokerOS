"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { checkTeachBack, PROVEN_STAGE, TEACH_BACK_POINTS } from "@poker-coach/core/browser";
import type { CoachRep, CoachRepResult, RepairChange, TeachBackResult } from "@/lib/coach-types";
import type { DecisionConfidence } from "@/lib/session-types";
import { Felt } from "./Felt";
import { RangeGrid } from "./RangeGrid";
import { buildRangeView } from "@/lib/range-view";
import styles from "./coach.module.css";

type Step = "act" | "why" | "explain" | "again" | "reveal";

const CONFIDENCE: Array<{ value: DecisionConfidence; label: string }> = [
  { value: "not_sure", label: "Guessing" },
  { value: "pretty_sure", label: "Fairly sure" },
  { value: "certain", label: "Certain" },
];

const VERDICT = {
  clean: { title: "Clean.", line: "Right play, right reason." },
  lucky: { title: "Lucky.", line: "Right play, wrong reason. It counts as a miss." },
  slip: { title: "Close.", line: "You saw the reason and picked the wrong play." },
  miss: { title: "Missed.", line: "Wrong play, wrong reason. This is the one to fix." },
};

interface RepScreenProps {
  rep: CoachRep;
  dayKey: string;
  track: ReactNode;
  onSaved: (result: CoachRepResult) => void;
  /** Grading an explanation can settle a repair after the hand was saved. */
  onRepair: (repair: RepairChange) => void;
  onNext: () => void;
}

export function RepScreen({ rep, dayKey, track, onSaved, onRepair, onNext }: RepScreenProps) {
  const { drill, reason } = rep;
  const [step, setStep] = useState<Step>("act");
  const [action, setAction] = useState<string | null>(null);
  const [confidence, setConfidence] = useState<DecisionConfidence | null>(null);
  const [reasonId, setReasonId] = useState<string | null>(null);
  const [secondAction, setSecondAction] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [challenged, setChallenged] = useState(false);
  const [result, setResult] = useState<CoachRepResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attemptId] = useState(() => crypto.randomUUID());
  const elapsed = useRef(0);
  const startedAt = useRef(Date.now());
  const heading = useRef<HTMLHeadingElement>(null);

  // On a phone the last result leaves the page scrolled past the table.
  useEffect(() => { window.scrollTo(0, 0); }, []);

  useEffect(() => {
    if (step !== "act") heading.current?.focus();
  }, [step]);

  async function save(chosenReason: string, explanation: string | null) {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/coach/reps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attemptId, dayKey, drillId: drill.drill_id, suitShift: rep.suitShift, action, reasonId: chosenReason,
          confidence, elapsedMs: elapsed.current, mistakeId: rep.mistakeId, teachBack: explanation,
        }),
      });
      if (!response.ok) throw new Error();
      const saved: CoachRepResult = await response.json();
      setResult(saved);
      onSaved(saved);
      setStep(saved.actionCorrect ? "reveal" : "again");
    } catch {
      setError("That hand was not saved. Try again before you move on.");
    } finally {
      setSaving(false);
    }
  }

  function commit(level: DecisionConfidence) {
    elapsed.current = Date.now() - startedAt.current;
    setConfidence(level);
    setStep("why");
  }

  function chooseReason(id: string) {
    setReasonId(id);
    if (rep.teachBack) setStep("explain");
    else void save(id, null);
  }

  function submitWords() {
    // One challenge, then the player's words stand as they are.
    if (!checkTeachBack(words).complete && !challenged) {
      setChallenged(true);
      return;
    }
    if (reasonId) void save(reasonId, words);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLTextAreaElement || event.metaKey || event.ctrlKey || saving) return;
      const pick = Number.parseInt(event.key, 10) - 1;
      if (step === "act") {
        if (action && event.key.toLowerCase() === "g") commit("not_sure");
        else if (action && event.key.toLowerCase() === "f") commit("pretty_sure");
        else if (action && event.key.toLowerCase() === "c") commit("certain");
        else if (drill.options[pick]) setAction(drill.options[pick].key);
      } else if (step === "why" && reason.options[pick]) {
        chooseReason(reason.options[pick].id);
      } else if (step === "again" && drill.options[pick] && drill.options[pick].key !== action) {
        setSecondAction(drill.options[pick].key);
        setStep("reveal");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const label = (key: string) => drill.options.find((option) => option.key.toUpperCase() === key.toUpperCase())?.label ?? key;
  const check = checkTeachBack(words);

  return (
    <main className={styles.table}>
      <Felt drill={drill} />
      <aside className={styles.dock}>
        {track}

        {step === "act" ? (
          <>
            <p className={styles.spot}>{drill.prompt}</p>
            <div className={styles.choices}>
              {drill.options.map((option, index) => (
                <button key={option.key} type="button" aria-pressed={action === option.key} onClick={() => setAction(option.key)}>
                  <kbd>{index + 1}</kbd>{option.label}
                </button>
              ))}
            </div>
            <div className={styles.lock} data-ready={action !== null}>
              <p>How sure are you?</p>
              <div>
                {CONFIDENCE.map((level) => (
                  <button key={level.value} type="button" disabled={action === null} onClick={() => commit(level.value)}>{level.label}</button>
                ))}
              </div>
            </div>
          </>
        ) : null}

        {step === "why" ? (
          <>
            <h2 ref={heading} tabIndex={-1}>{action ? label(action) : ""}. Why?</h2>
            <p className={styles.spot}>{reason.question}</p>
            <div className={`${styles.choices} ${styles.reasons}`}>
              {reason.options.map((option, index) => (
                <button key={option.id} type="button" disabled={saving} aria-pressed={reasonId === option.id} onClick={() => chooseReason(option.id)}>
                  <kbd>{index + 1}</kbd>{option.label}
                </button>
              ))}
            </div>
          </>
        ) : null}

        {step === "explain" ? (
          <>
            <h2 ref={heading} tabIndex={-1}>Talk me through it.</h2>
            <ul className={styles.asks}>
              {TEACH_BACK_POINTS.map((point) => (
                <li key={point.key} data-done={check.covered.includes(point.key)}>{point.ask}</li>
              ))}
            </ul>
            <textarea
              aria-label="Your explanation"
              value={words}
              onChange={(event) => setWords(event.target.value)}
              rows={6}
              placeholder="The way you would say it to a friend after the hand."
            />
            {challenged && !check.complete ? (
              <p className={styles.challenge} role="status">
                {check.missing.length ? TEACH_BACK_POINTS.find((point) => point.key === check.missing[0])?.missing : "That is too short to show the thinking."} Add it, or send it as it is.
              </p>
            ) : null}
            <button type="button" className={styles.primary} disabled={saving || !words.trim()} onClick={submitWords}>
              {challenged && !check.complete ? "Send it anyway" : "That's my read"}
            </button>
          </>
        ) : null}

        {step === "again" ? (
          <>
            <h2 ref={heading} tabIndex={-1}>Not {action ? label(action).toLowerCase() : "that"}. Look again.</h2>
            <LookAgain rep={rep} />
            <div className={styles.choices}>
              {drill.options.map((option, index) => (
                <button
                  key={option.key}
                  type="button"
                  disabled={option.key === action}
                  onClick={() => { setSecondAction(option.key); setStep("reveal"); }}
                >
                  <kbd>{index + 1}</kbd>{option.label}
                </button>
              ))}
            </div>
          </>
        ) : null}

        {step === "reveal" && result ? (
          <Reveal
            rep={rep}
            result={result}
            attemptId={attemptId}
            firstLabel={action ? label(action) : ""}
            secondLabel={secondAction ? label(secondAction) : null}
            words={rep.teachBack ? words : null}
            reasonId={reasonId}
            heading={heading}
            onRepair={onRepair}
            onNext={onNext}
          />
        ) : null}

        {error ? <p className={styles.challenge} role="alert">{error}</p> : null}
      </aside>
    </main>
  );
}

/** Evidence before the answer: the range if we have one, otherwise the question to ask. */
function LookAgain({ rep }: { rep: CoachRep }) {
  const hasRange = buildRangeView(rep.drill) !== null;
  const right = rep.reason.options.find((option) => option.correct);
  return (
    <>
      {hasRange ? <RangeGrid drill={rep.drill} /> : null}
      {hasRange ? null : <p className={styles.spot}>{right?.label}</p>}
    </>
  );
}

interface RevealProps {
  rep: CoachRep;
  result: CoachRepResult;
  attemptId: string;
  firstLabel: string;
  secondLabel: string | null;
  words: string | null;
  reasonId: string | null;
  heading: React.RefObject<HTMLHeadingElement>;
  onRepair: (repair: RepairChange) => void;
  onNext: () => void;
}

function Reveal({ rep, result, attemptId, firstLabel, secondLabel, words, reasonId, heading, onRepair, onNext }: RevealProps) {
  const { drill, truth } = rep;
  const [repair, setRepair] = useState<RepairChange | null>(result.repair);
  const [graded, setGraded] = useState<boolean | null>(words === null ? true : null);
  const [gradeError, setGradeError] = useState(false);
  const verdict = VERDICT[result.verdict];
  const answer = drill.options.find((option) => option.key.toUpperCase() === drill.answer.correct.toUpperCase())?.label ?? drill.answer.correct;
  const chosen = rep.reason.options.find((option) => option.id === reasonId);
  const right = rep.reason.options.find((option) => option.correct);
  const mistake = drill.coaching_context?.common_mistake ?? drill.coaching_context?.common_mistakes?.[0];
  const flips = Object.entries(drill.answer_by_pool ?? {}).filter(([, pool]) => pool && pool.correct !== drill.answer.correct);

  async function grade(matched: boolean) {
    setGradeError(false);
    try {
      const response = await fetch("/api/coach/teach-backs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId, matched }),
      });
      if (!response.ok) throw new Error();
      const saved: TeachBackResult = await response.json();
      if (saved.repair) {
        setRepair(saved.repair);
        onRepair(saved.repair);
      }
      setGraded(matched);
    } catch {
      setGradeError(true);
    }
  }

  return (
    <div className={styles.reveal}>
      <header data-verdict={result.verdict === "clean" ? "right" : "wrong"}>
        <h2 ref={heading} tabIndex={-1}>{verdict.title}</h2>
        <p>{verdict.line}{result.miscalibrated ? (result.verdict === "clean" ? " Trust it more." : " And you were certain.") : ""}</p>
      </header>

      <p className={styles.answer}>
        {result.actionCorrect ? <b>{firstLabel}</b> : <><s>{firstLabel}</s> <b>{answer}</b></>}
        {!result.actionCorrect && secondLabel ? <small>{secondLabel === answer ? "You found it on the second look." : `Second look: ${secondLabel.toLowerCase()}.`}</small> : null}
      </p>
      <p>{drill.answer.explanation}</p>
      <RangeGrid drill={drill} />
      {!result.actionCorrect && mistake ? <p className={styles.trap}><b>The trap</b>{mistake}</p> : null}
      {!result.reasonCorrect && chosen && right ? (
        <p className={styles.trap}><b>Not this</b>{chosen.label}<b>This</b>{right.label}</p>
      ) : null}

      {words !== null ? (
        <section className={styles.compare}>
          <p><b>You said</b>{words}</p>
          <p><b>What had to be in it</b>{drill.diagnostic_prompts?.[0]?.expected_reasoning ?? right?.label}</p>
          {graded === null ? (
            <div className={styles.actions}>
              <button type="button" className={styles.primary} onClick={() => void grade(true)}>Mine had it</button>
              <button type="button" className={styles.secondary} onClick={() => void grade(false)}>Mine missed it</button>
            </div>
          ) : null}
          {gradeError ? <p role="alert">That was not saved. Try again.</p> : null}
        </section>
      ) : null}

      {flips.length ? (
        <section className={styles.flips}>
          <h3>Who flips it</h3>
          {flips.map(([pool, line]) => (
            <p key={pool}>
              <b>{POOL_NAME[pool]}: {drill.options.find((option) => option.key === line!.correct)?.label.toLowerCase()}</b>
              {line!.explanation}
            </p>
          ))}
        </section>
      ) : null}

      <details className={styles.truth}>
        <summary>{truth.headline}</summary>
        <p>{truth.detail}</p>
      </details>

      {repair && graded !== null ? <p className={styles.repair}>{repairLine(repair)}</p> : null}
      {graded !== null ? <button type="button" className={styles.primary} onClick={onNext} autoFocus>Next hand</button> : null}
    </div>
  );
}

const POOL_NAME: Record<string, string> = { A: "Strong regular", B: "Passive player", C: "Aggressive gambler" };

function repairLine(repair: RepairChange): string {
  const days = Math.max(1, Math.round((new Date(repair.dueAt).getTime() - Date.now()) / 86_400_000));
  const when = days === 1 ? "tomorrow" : `in ${days} days`;
  switch (repair.change) {
    case "opened": return `Saved to mistakes. It comes back ${when} in a different hand.`;
    case "advanced": return `Repair ${repair.stage} of ${PROVEN_STAGE} done. Next one ${when}.`;
    case "held": return `Right, but not explained. It comes back ${when}.`;
    case "proven": return "Proven fixed. Four different days, and you can explain it.";
    case "reset": return `Still leaking. The repair starts over ${when}.`;
    default: return "";
  }
}
