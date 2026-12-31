"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DAILY_REPS } from "@poker-coach/core/browser";
import type { CoachRepResult, CoachToday } from "@/lib/coach-types";
import { DayTrack } from "./DayTrack";
import { Felt } from "./Felt";
import { RepScreen } from "./RepScreen";
import styles from "./coach.module.css";

const MORE = 6;

export function TodayScreen() {
  const [today, setToday] = useState<CoachToday | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [results, setResults] = useState<CoachRepResult[]>([]);

  const load = useCallback(async (extra: number) => {
    setError(null);
    try {
      const response = await fetch(`/api/coach/today?extra=${extra}`);
      if (!response.ok) throw new Error((await response.json()).error);
      setToday(await response.json());
      setIndex(null);
      setResults([]);
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : "Could not load today's hands.");
    }
  }, []);

  useEffect(() => {
    void load(0);
  }, [load]);

  if (error) {
    return (
      <main className={styles.message}>
        <p>{error}</p>
        <button type="button" className={styles.primary} onClick={() => void load(0)}>Try again</button>
      </main>
    );
  }
  if (!today) return <main className={styles.message} aria-busy="true"><p>Shuffling</p></main>;

  const next = today.reps[index ?? 0];
  const finished = !next;

  if (index !== null && next) {
    return (
      <RepScreen
        key={next.drill.drill_id}
        rep={next}
        dayKey={today.dayKey}
        track={<DayTrack before={today.done} beforeClean={today.clean} results={results} total={today.target} now={today.done + index} />}
        onSaved={(result) => setResults((current) => [...current, result])}
        onRepair={(repair) => setResults((current) => current.map((result, i) => (i === current.length - 1 ? { ...result, repair } : result)))}
        onNext={() => setIndex(index + 1)}
      />
    );
  }

  const clean = today.clean + results.filter((result) => result.verdict === "clean").length;
  const played = today.done + results.length;
  const opened = results.filter((result) => result.repair?.change === "opened").length;
  const proven = results.filter((result) => result.repair?.change === "proven").length;

  if (finished) {
    return (
      <main className={styles.done}>
        <h1>{clean} of {played} clean.</h1>
        <DayTrack before={today.done} beforeClean={today.clean} results={results} total={played} />
        <p>
          {opened > 0 ? `${opened} ${opened === 1 ? "mistake" : "mistakes"} saved. ${opened === 1 ? "It comes" : "They come"} back tomorrow in a different hand. ` : ""}
          {proven > 0 ? `${proven} old ${proven === 1 ? "mistake is" : "mistakes are"} proven fixed. ` : ""}
          {opened === 0 && proven === 0 ? "Nothing new to repair. " : ""}
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={() => void load(played + MORE - DAILY_REPS)}>
            Deal {MORE} more
          </button>
          <Link href="/app/mistakes" className={styles.secondary}>See mistakes</Link>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.table}>
      <Felt drill={next.drill} faceDown />
      <aside className={styles.dock}>
        <h1>{today.done === 0 ? `${countWord(today.reps.length)} hands.` : `${countWord(today.reps.length)} to go.`}</h1>
        <DayTrack before={today.done} beforeClean={today.clean} results={[]} total={today.target} />
        <dl className={styles.brief}>
          <div>
            <dt>Working on</dt>
            <dd>{today.focus.name}<small>{today.focus.standard}</small></dd>
          </div>
          <div>
            <dt>Coming back</dt>
            <dd>
              {today.mistakes.due > 0 ? `${today.mistakes.due} ${today.mistakes.due === 1 ? "mistake" : "mistakes"} due` : "No mistakes due"}
              <small>{today.mistakes.open > 0 ? `${today.mistakes.open} open, ${today.mistakes.proven} proven fixed` : "Miss one and it returns in a new hand."}</small>
            </dd>
          </div>
        </dl>
        <button type="button" className={styles.primary} autoFocus onClick={() => setIndex(0)}>Deal</button>
      </aside>
    </main>
  );
}

function countWord(count: number): string {
  const words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
  return words[count] ?? String(count);
}
