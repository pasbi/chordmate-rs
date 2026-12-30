import { useEffect, useState } from "react";
import { artistLabel, type Round } from "../lib/game";
import { Card } from "./ui";

/**
 * The solution of a question that isn't about the year: shown at once, and the year joins it
 * as soon as it is made sure of, so that nobody waits for a year nobody asked for.
 */
export function LateYearSolutionCard({
  round,
  settleYear,
}: {
  round: Round;
  settleYear: (round: Round) => Promise<Round | null>;
}) {
  const [settled, setSettled] = useState<Round | null>(null);
  useEffect(() => {
    let canceled = false;
    void settleYear(round).then((withYear) => {
      if (!canceled) {
        setSettled(withYear);
      }
    });
    return () => {
      canceled = true;
    };
  }, [round, settleYear]);
  // Until then no year at all, rather than the album's, which may be a later one.
  return <SolutionCard round={settled ?? { ...round, year: null }} />;
}

/** The song that was played: cover, title, artist, album and year. */
export function SolutionCard({ round }: { round: Round }) {
  const { track } = round;
  return (
    <Card title={null}>
      <div className="flex items-center gap-4">
        {track.coverUrl !== null && (
          <img
            src={track.coverUrl}
            alt=""
            className="w-28 h-28 rounded-xl shrink-0 object-contain"
          />
        )}
        <div className="flex flex-col min-w-0">
          <span className="text-2xl font-bold break-words">{track.title}</span>
          <span className="text-lg text-fuchsia-200 break-words">{artistLabel(track)}</span>
          <span className="text-sm text-indigo-300 break-words">
            {[track.album, round.year].filter((part) => part !== null && part !== "").join(" · ")}
          </span>
        </div>
      </div>
    </Card>
  );
}
