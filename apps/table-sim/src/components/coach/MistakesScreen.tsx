"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PROVEN_STAGE } from "@poker-coach/core/browser";
import type { MistakeCard } from "@/lib/coach-types";
import { PlayingCard } from "./PlayingCard";
import styles from "./coach.module.css";

export function MistakesScreen() {
  const [mistakes, setMistakes] = useState<MistakeCard[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/api/coach/mistakes")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((body: { mistakes: MistakeCard[] }) => setMistakes(body.mistakes))
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <main className={styles.message}><p>Could not load your mistakes. Reload the page.</p></main>;
  if (!mistakes) return <main className={styles.message} aria-busy="true"><p>Loading</p></main>;
  if (mistakes.length === 0) {
    return (
      <main className={styles.message}>
        <h1>No mistakes yet.</h1>
        <p>When you miss a hand it lands here, then comes back in a different one until you can explain it.</p>
        <Link href="/app/today" className={styles.primary}>Play today&apos;s hands</Link>
      </main>
    );
  }

  const open = mistakes.filter((mistake) => mistake.status === "open");
  const proven = mistakes.filter((mistake) => mistake.status === "proven");
  return (
    <main className={styles.page}>
      <h1>{open.length ? `${open.length} open.` : "All fixed."}</h1>
      <ul className={styles.list}>{open.map((mistake) => <MistakeItem key={mistake.mistakeId} mistake={mistake} />)}</ul>
      {proven.length ? (
        <>
          <h2>{proven.length} proven fixed</h2>
          <ul className={styles.list}>{proven.map((mistake) => <MistakeItem key={mistake.mistakeId} mistake={mistake} />)}</ul>
        </>
      ) : null}
    </main>
  );
}

function MistakeItem({ mistake }: { mistake: MistakeCard }) {
  const due = mistake.status === "proven" ? "Fixed" : mistake.dueInDays === 0 ? "Due now" : mistake.dueInDays === 1 ? "Tomorrow" : `In ${mistake.dueInDays} days`;
  const ownWords = mistake.reps.filter((rep) => rep.words).at(-1)?.words;
  return (
    <li>
      <details>
        <summary>
          <span className={styles.minis}>
            {mistake.heroHand?.map((card) => <PlayingCard key={card} card={card} size="mini" />)}
            {mistake.board.length ? <em /> : null}
            {mistake.board.map((card) => <PlayingCard key={card} card={card} size="mini" />)}
          </span>
          <span className={styles.what}>
            <b>{mistake.conceptName}</b>
            <span>{mistake.reasoningOnly ? <>Right play, wrong reason</> : <><s>{mistake.chosenAction}</s> {mistake.correctAction}</>}</span>
          </span>
          <span className={styles.stages} role="img" aria-label={`${mistake.stage} of ${PROVEN_STAGE} repairs done`}>
            {Array.from({ length: PROVEN_STAGE }, (_, index) => <i key={index} data-on={index < mistake.stage} />)}
          </span>
          <span className={styles.due}>{due}</span>
        </summary>
        <div className={styles.inside}>
          <p>{mistake.spot}. {mistake.explanation}</p>
          {ownWords ? <p><b>You explained it as</b>{ownWords}</p> : null}
          {mistake.lapses ? <p>Missed again {mistake.lapses} {mistake.lapses === 1 ? "time" : "times"} since.</p> : null}
        </div>
      </details>
    </li>
  );
}
