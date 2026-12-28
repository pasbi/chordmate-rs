import { createContext, useContext, useEffect } from "react";

/**
 * Tells the page whose turn it is, so that it can show that player's color; null while it is
 * everyone's turn or nobody's. Provided by QuizApp.
 */
export const TurnContext = createContext<(player: number | null) => void>(() => {});

/** Shows that it is this player's turn (null: nobody's) for as long as the component is there. */
export function useShowTurn(player: number | null) {
  const showTurn = useContext(TurnContext);
  useEffect(() => {
    showTurn(player);
    return () => showTurn(null);
  }, [player, showTurn]);
}
