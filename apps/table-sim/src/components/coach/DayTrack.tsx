import type { CoachRepResult } from "@/lib/coach-types";
import styles from "./coach.module.css";

interface DayTrackProps {
  before: number;
  beforeClean: number;
  results: CoachRepResult[];
  total: number;
  /** The hand on the table, which stays put while its result is on screen. */
  now?: number;
}

/** One chip per hand today. Clean hands fill, the rest stay hollow. */
export function DayTrack({ before, beforeClean, results, total, now }: DayTrackProps) {
  const chips = Array.from({ length: Math.max(total, before + results.length) }, (_, index) => {
    if (index < before) return index < beforeClean ? "clean" : "off";
    const result = results[index - before];
    if (!result) return "todo";
    return result.verdict === "clean" ? "clean" : "off";
  });
  const played = before + results.length;
  return (
    <div className={styles.track} role="img" aria-label={`${played} of ${chips.length} hands played`}>
      {chips.map((chip, index) => <i key={index} data-state={chip} data-now={index === (now ?? played) || undefined} />)}
    </div>
  );
}
