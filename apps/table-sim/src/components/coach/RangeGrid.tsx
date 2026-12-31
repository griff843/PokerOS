import { useMemo } from "react";
import { priceToCall, type CanonicalDrill } from "@poker-coach/core/browser";
import { buildRangeView } from "@/lib/range-view";
import styles from "./coach.module.css";

/**
 * The hands in play, drawn on the grid every player already knows. A cell fills
 * by how many of its combos are still possible after the cards you can see.
 */
export function RangeGrid({ drill }: { drill: CanonicalDrill }) {
  const view = useMemo(() => buildRangeView(drill), [drill]);
  if (!view) return null;
  const facing = drill.decision_point.facing?.size_pct_pot;
  const total = view.value + view.bluff;
  const { names, bet } = view;
  const priced = view.beaten !== null && facing && drill.decision_point.street === "river";

  return (
    <figure className={styles.range}>
      <div className={styles.grid} role="img" aria-label={`${names.value}: ${view.value} combos. ${names.bluff}: ${view.bluff} combos.`}>
        {view.cells.map((cell) => {
          const live = cell.value + cell.bluff;
          return (
            <span
              key={cell.hand}
              className={`${cell.hero ? styles.mine : ""} ${live ? styles.live : ""}`}
              title={live ? `${cell.hand}: ${live} of ${cell.size} combos left` : cell.hand}
            >
              {live ? (
                <i
                  style={{
                    background: cell.value >= cell.bluff ? "var(--blue)" : "var(--orange)",
                    height: `${Math.max(22, (live / cell.size) * 100)}%`,
                  }}
                />
              ) : null}
              <b>{cell.hand}</b>
            </span>
          );
        })}
      </div>
      <figcaption>
        <ul>
          <li><i style={{ background: "var(--blue)" }} />{names.value}, {view.value} combos</li>
          {view.bluff ? <li><i style={{ background: "var(--orange)" }} />{names.bluff}, {view.bluff} combos</li> : null}
          <li><i className={styles.mineKey} />Your hand</li>
        </ul>
        {priced ? (
          <p>
            You beat {view.beaten} of {total}. The price asks for {Math.ceil(priceToCall(facing) * total)}.
          </p>
        ) : null}
        {bet ? (
          <p>
            {bet.folds} of {total} fold. A pure bluff needs {bet.needed}.
            {bet.calledAndBeaten === null ? "" : ` You beat ${bet.calledAndBeaten} of the ${view.value} that call.`}
          </p>
        ) : null}
      </figcaption>
    </figure>
  );
}
