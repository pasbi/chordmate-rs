/**
 * One color per player: `strong` for their buzzer and the dot by their name (a whole class
 * name, so that Tailwind finds it), `dots` the same color as a CSS value, for the polka dots on
 * the page's background while it is their turn.
 */
const PLAYER_COLORS = [
  { strong: "bg-rose-500", dots: "var(--color-rose-500)" },
  { strong: "bg-amber-500", dots: "var(--color-amber-500)" },
  { strong: "bg-emerald-500", dots: "var(--color-emerald-500)" },
  { strong: "bg-sky-500", dots: "var(--color-sky-500)" },
  { strong: "bg-violet-500", dots: "var(--color-violet-500)" },
  { strong: "bg-orange-500", dots: "var(--color-orange-500)" },
  { strong: "bg-teal-500", dots: "var(--color-teal-500)" },
  { strong: "bg-pink-500", dots: "var(--color-pink-500)" },
] as const;

/** The colors of the player with this number, counted from 0. */
export function playerColors(player: number) {
  return PLAYER_COLORS[player % PLAYER_COLORS.length];
}

/**
 * Who gets the show after a question: the players who made the most points with it, and
 * nobody if nobody made any.
 */
export function scorersOf(points: readonly number[]): number[] {
  return winnersOf(points).filter((player) => points[player] > 0);
}

/** The numbers of the players with the most points; several if they are level. */
export function winnersOf(points: readonly number[]): number[] {
  const most = Math.max(...points);
  return points.flatMap((own, player) => (own === most ? [player] : []));
}
