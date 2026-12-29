import { useEffect, useState } from "react";
import { type Answer, artistLabel, type Round, type RoundScore } from "../lib/game";
import { Card, QuizButton } from "./ui";

/** One answer with its points and, if it was wrong, the right one. */
export function ResultRow({
  question,
  given,
  correct,
  points,
}: {
  question: string;
  given: string;
  correct: string;
  /** Null if the question wasn't asked. */
  points: number | null;
}) {
  if (points === null) {
    return null;
  }
  const right = given === correct;
  return (
    <li className="flex items-center gap-3 py-2">
      <span
        className={`w-12 shrink-0 text-center text-lg font-bold tabular-nums ${
          points === 0 ? "text-rose-300" : "text-emerald-300"
        }`}
      >
        +{points}
      </span>
      <span className="flex flex-col min-w-0">
        <span className="text-xs uppercase tracking-wider text-indigo-300">{question}</span>
        <span className="break-words">
          {given}
          {!right && <span className="text-indigo-300"> · richtig war {correct}</span>}
        </span>
      </span>
    </li>
  );
}

/** The song that was played: cover, title, artist, album and year. */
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

export function RevealScreen({
  round,
  answer,
  score,
  nextLabel,
  onNext,
}: {
  round: Round;
  answer: Answer;
  score: RoundScore;
  nextLabel: string;
  onNext: () => void;
}) {
  const { track } = round;
  return (
    <div className="flex flex-col gap-4">
      <SolutionCard round={round} />
      <Card title={`${score.total} von ${score.max} Punkten`}>
        <ul className="flex flex-col divide-y divide-indigo-700/50">
          <ResultRow
            question="Song"
            given={answer.title ?? "–"}
            correct={track.title}
            points={score.title}
          />
          <ResultRow
            question="Interpret"
            given={answer.artist ?? "–"}
            correct={artistLabel(track)}
            points={score.artist}
          />
          <ResultRow
            question="Jahr"
            given={String(answer.year ?? "–")}
            correct={String(round.year)}
            points={score.year}
          />
        </ul>
      </Card>
      <QuizButton variant="primary" onClick={onNext} className="text-lg">
        {nextLabel}
      </QuizButton>
    </div>
  );
}
