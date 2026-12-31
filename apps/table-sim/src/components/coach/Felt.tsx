import type { CanonicalDrill } from "@poker-coach/core/browser";
import { facingLine, streetLines } from "@/lib/table-state";
import { PlayingCard } from "./PlayingCard";
import styles from "./coach.module.css";

const STREET_NAME = { preflop: "Preflop", flop: "Flop", turn: "Turn", river: "River" };

/** The table. Everything needed to read the hand is on it, and nothing else. */
export function Felt({ drill, faceDown = false }: { drill: CanonicalDrill; faceDown?: boolean }) {
  const { scenario } = drill;
  const lines = streetLines(drill);
  const board = lines.flatMap((line) => line.cards);
  const hero = scenario.hero_hand ?? [];

  return (
    <section className={styles.felt} aria-label="The hand">
      <div className={styles.villain}>
        <strong>{scenario.villain_position}</strong>
        <span className={styles.facing}>{faceDown ? "Waiting on you" : facingLine(drill)}</span>
      </div>

      <div className={styles.board}>
        {(faceDown ? [undefined, undefined, undefined] : board).map((card, index) => (
          <PlayingCard key={`${drill.drill_id}-${index}`} card={card} order={index + 2} />
        ))}
        {!faceDown && board.length === 0 ? <p className={styles.preflop}>Before the flop</p> : null}
      </div>

      <div className={styles.hero}>
        <div className={styles.heroCards}>
          {[hero[0], hero[1]].map((card, index) => (
            <PlayingCard key={`${drill.drill_id}-h${index}-${faceDown}`} card={faceDown ? undefined : card} size="hero" order={index} />
          ))}
        </div>
        <strong>
          You, {scenario.hero_position}
          {scenario.effective_stack_bb ? <span> {scenario.effective_stack_bb}bb deep</span> : null}
        </strong>
      </div>

      {!faceDown ? (
        <ol className={styles.history}>
          {lines.filter((line) => line.actions.length > 0).map((line) => (
            <li key={line.street}>
              <b>{STREET_NAME[line.street]}</b>
              {line.actions.map((action, index) => <span key={index}>{action}</span>)}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
