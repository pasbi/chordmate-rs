import { wrongPairs } from "../lib/categories";
import { artistLabel, type Round } from "../lib/game";

/** The color of a song's year by how many of the other songs it stands right against. */
function standingColor(wrong: number, others: number) {
  return wrong === 0 ? "text-emerald-300" : wrong === others ? "text-rose-300" : "text-amber-300";
}

/**
 * Songs in an order, with their years. With `explained`, the order is a player's, and it says
 * what the points are for: how many pairs of songs stand the right way round, and which don't.
 */
export function OrderResult({ rounds, explained }: { rounds: Round[]; explained: boolean }) {
  const wrong = wrongPairs(rounds.map((round) => round.year!));
  const pairCount = (rounds.length * (rounds.length - 1)) / 2;
  const wrongOf = (index: number) =>
    wrong.filter(({ upper, lower }) => upper === index || lower === index).length;
  const named = (index: number) => `${rounds[index].track.title} (${rounds[index].year})`;
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2">
        {rounds.map((round, index) => (
          <li
            key={round.track.uri}
            className="flex items-center gap-3 p-2 rounded-xl bg-indigo-950/60"
          >
            <span
              className={`w-14 shrink-0 text-center text-lg font-bold tabular-nums ${standingColor(wrongOf(index), rounds.length - 1)}`}
            >
              {round.year}
            </span>
            <span className="flex-1 flex flex-col min-w-0 leading-tight">
              <span className="font-semibold break-words">{round.track.title}</span>
              <span className="text-sm text-indigo-300 break-words">
                {artistLabel(round.track)}
              </span>
            </span>
            {explained && (
              <span className="shrink-0 text-sm text-indigo-300 tabular-nums">
                richtig zu {rounds.length - 1 - wrongOf(index)} von {rounds.length - 1}
              </span>
            )}
          </li>
        ))}
      </ol>
      {explained && (
        <div className="flex flex-col gap-1">
          <p className="font-semibold text-indigo-100">
            {pairCount - wrong.length} von {pairCount} Song-Paaren stehen in der richtigen
            Reihenfolge. Jedes davon zählt.
          </p>
          {wrong.map(({ upper, lower }) => (
            <p key={`${upper}-${lower}`} className="text-rose-200">
              ✗ {named(upper)} steht über {named(lower)}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
