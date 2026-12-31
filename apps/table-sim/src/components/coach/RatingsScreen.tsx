"use client";

import { useEffect, useState } from "react";
import { BLOCK_ONE } from "@poker-coach/core/browser";
import type { RatingCard } from "@/lib/coach-types";
import styles from "./coach.module.css";

const LEVEL = { unrated: "Not rated yet", leak: "Leak", shaky: "Shaky", solid: "Solid", edge: "Edge" };

export function RatingsScreen() {
  const [ratings, setRatings] = useState<RatingCard[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/api/coach/ratings")
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((body: { ratings: RatingCard[] }) => setRatings(body.ratings))
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <main className={styles.message}><p>Could not load your ratings. Reload the page.</p></main>;
  if (!ratings) return <main className={styles.message} aria-busy="true"><p>Loading</p></main>;

  const block = ratings.filter((card) => BLOCK_ONE.includes(card.key));
  const rest = ratings.filter((card) => !BLOCK_ONE.includes(card.key));
  const rated = ratings.filter((card) => card.rating.level !== "unrated").length;
  return (
    <main className={styles.page}>
      <h1>{rated ? `${rated} of ${ratings.length} rated.` : "Nothing rated yet."}</h1>
      <p className={styles.lede}>A rating needs eight spaced reps across five different hands. Until then you see how far off it could be.</p>
      <h2>Block one</h2>
      <RatingList cards={block} />
      <h2>Everything else</h2>
      <RatingList cards={rest} />
    </main>
  );
}

function RatingList({ cards }: { cards: RatingCard[] }) {
  return (
    <ul className={styles.ratings}>
      <li aria-hidden className={styles.scale}><span /><div><span>Leak</span><span>Shaky</span><span>Solid</span><span>Edge</span></div><span /></li>
      {cards.map((card) => {
        const { rating } = card;
        const evidence = `${rating.reps} ${rating.reps === 1 ? "rep" : "reps"}, ${card.explained} explained, ${card.openMistakes} open`;
        return (
          <li key={card.key} title={evidence}>
            <div className={styles.concept}><b>{card.name}</b><small>{card.standard}</small></div>
            <div className={styles.meter} role="img" aria-label={`${card.name}: ${LEVEL[rating.level]}`}>
              {rating.reps > 0 ? <i style={{ left: `${rating.low * 100}%`, right: `${(1 - rating.high) * 100}%` }} /> : null}
              {rating.position !== null ? <b style={{ left: `${rating.position * 100}%` }} /> : null}
            </div>
            <div className={styles.level}>
              <b>{LEVEL[rating.level]}</b>
              <small>
                {card.drillsAvailable < 5
                  ? card.drillsAvailable ? `Only ${card.drillsAvailable} trusted hands so far` : "No trusted hands yet"
                  : rating.level === "unrated" ? `${rating.repsUntilRated} more to rate` : evidence}
              </small>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
