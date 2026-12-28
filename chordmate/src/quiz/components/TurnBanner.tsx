import type { ReactNode } from "react";
import { playerColors } from "../lib/players";

/**
 * Says whose turn it is: the player's name large and centered on their color, and under it, in
 * small type, what they are to do (if anything needs saying).
 */
export function TurnBanner({
  players,
  player,
  children,
}: {
  players: string[];
  player: number;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <span
        className={`max-w-full px-8 py-1 rounded-full text-3xl sm:text-4xl font-extrabold text-white shadow-lg break-words ${playerColors(player).strong}`}
      >
        {players[player]}
      </span>
      {children !== "" && <span className="text-sm text-indigo-200">{children}</span>}
    </div>
  );
}
