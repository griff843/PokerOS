import styles from "./coach.module.css";

const SUIT: Record<string, { glyph: string; name: string; red: boolean }> = {
  s: { glyph: "♠", name: "spades", red: false },
  h: { glyph: "♥", name: "hearts", red: true },
  d: { glyph: "♦", name: "diamonds", red: true },
  c: { glyph: "♣", name: "clubs", red: false },
};

interface PlayingCardProps {
  card?: string;
  size?: "hero" | "board" | "mini";
  /** Position in the deal, for staggering. */
  order?: number;
}

export function PlayingCard({ card, size = "board", order = 0 }: PlayingCardProps) {
  const style = { "--order": order } as React.CSSProperties;
  if (!card) return <span className={`${styles.card} ${styles[size]} ${styles.back}`} style={style} aria-hidden />;
  const suit = SUIT[card[1]];
  const rank = card[0] === "T" ? "10" : card[0];
  return (
    <span
      className={`${styles.card} ${styles[size]} ${suit.red ? styles.red : ""}`}
      style={style}
      role="img"
      aria-label={`${rank} of ${suit.name}`}
    >
      <b>{rank}</b>
      <i aria-hidden>{suit.glyph}︎</i>
    </span>
  );
}
