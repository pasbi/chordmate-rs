import { useState } from "react";
import type { Playback } from "../../hooks/usePlayback";
import type { Snippet } from "../hooks/useSnippet";
import { useShowTurn } from "../hooks/useTurn";
import {
  albumLabel,
  type Category,
  CATEGORY_INFO,
  CATEGORY_POINTS,
  type CategoryRound,
  roundsOf,
  sortPoints,
  wrongPairs,
  needsYears,
  roundLabel,
  shortestSteps,
  withPlayableRound,
} from "../lib/categories";
import { artistLabel, type Round, yearPoints } from "../lib/game";
import {
  ChoiceQuestion,
  CoverQuestion,
  ShortestQuestion,
  SortQuestion,
  YearQuestion,
} from "./CategoryQuestions";
import { LateYearSolutionCard, ResultRow, SolutionCard } from "./RevealScreen";
import { Scoreboard, type Standing } from "./Scoreboard";
import { QuestionShow } from "./Celebration";
import { TurnBanner } from "./TurnBanner";
import { Card, QuizButton } from "./ui";
import { Wheel, WheelStage } from "./Wheel";

/** What a round came to: the answer given and the right one, or the songs as they were ordered. */
type Outcome =
  | { kind: "answer"; question: string; given: string; correct: string; points: number }
  | { kind: "order"; points: number };

type Phase =
  /** The wheel waits to be spun, or spins. */
  | { name: "spin" }
  /** The wheel has stopped; the category is explained. */
  | { name: "spun" }
  | { name: "question" }
  /** The answer is in; the songs' years are being made sure of. */
  | { name: "settling" }
  /** `rounds` are the round's songs with their final years, for `order` as the player put them. */
  | { name: "reveal"; outcome: Outcome; rounds: Round[] };

type RoundProps = {
  planned: CategoryRound;
  /** The categories on the wheel. */
  categories: readonly Category[];
  snippetLengthMs: number;
  /** How much of a song "Just a moment" plays at first. */
  shortestMs: number;
  playback: Playback;
  snippet: Snippet;
  /** A round with its year made sure of; null if the game ended meanwhile. */
  settleYear: (round: Round) => Promise<Round | null>;
  nextLabel: string;
  /** The round's points, as soon as its solution is shown. */
  onScored: (points: number) => void;
  onNext: () => void;
};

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

/** One round: the wheel, the category's question, and its solution. */
function CategoryRoundScreen({
  planned,
  categories,
  snippetLengthMs,
  shortestMs,
  playback,
  snippet,
  settleYear,
  nextLabel,
  onScored,
  onNext,
}: RoundProps) {
  const [phase, setPhase] = useState<Phase>({ name: "spin" });
  const info = CATEGORY_INFO[planned.category];

  const playFromStart = (round: Round, lengthMs: number) =>
    void snippet.play(round.track.uri, round.snippetStartMs, lengthMs);

  /** Starts the category's music, if it has any, as its question appears. */
  const begin = () => {
    setPhase({ name: "question" });
    switch (planned.category) {
      case "title":
      case "artist":
      case "year":
        playFromStart(planned.round, snippetLengthMs);
        break;
      case "shortest":
        playFromStart(planned.round, shortestMs);
        break;
      case "sort":
      case "cover":
        break;
    }
  };

  /**
   * Shows the solution; `outcomeOf` gets the songs with their years settled, which only a
   * question scored by years waits for.
   */
  const reveal = async (asked: Round[], outcomeOf: (settled: Round[]) => Outcome) => {
    snippet.cancel();
    if (needsYears(planned)) {
      setPhase({ name: "settling" });
    }
    const settled = needsYears(planned) ? await Promise.all(asked.map(settleYear)) : asked;
    if (settled.some((round) => round === null)) {
      // The game was ended meanwhile.
      return;
    }
    const rounds = settled.flatMap((round) => round ?? []);
    if (planned.category === "sort") {
      playback.pause().catch(console.error);
    } else {
      playback.play(planned.round.track.uri, 0).catch(console.error);
    }
    const outcome = outcomeOf(rounds);
    onScored(outcome.points);
    setPhase({ name: "reveal", outcome, rounds });
  };

  const answered = (question: string, given: string, correct: string, pointsIfRight: number) =>
    void reveal(roundsOf(planned), () => ({
      kind: "answer",
      question,
      given,
      correct,
      points: given === correct ? pointsIfRight : 0,
    }));

  const question = () => {
    switch (planned.category) {
      case "title":
        return (
          <ChoiceQuestion
            title="Welcher Song?"
            options={planned.round.titleOptions}
            snippet={snippet}
            snippetLengthMs={snippetLengthMs}
            onPlaySnippet={() => playFromStart(planned.round, snippetLengthMs)}
            onAnswer={(title) =>
              answered("Song", title, planned.round.track.title, CATEGORY_POINTS)
            }
          />
        );
      case "artist":
        return (
          <ChoiceQuestion
            title="Von wem?"
            options={planned.round.artistOptions}
            snippet={snippet}
            snippetLengthMs={snippetLengthMs}
            onPlaySnippet={() => playFromStart(planned.round, snippetLengthMs)}
            onAnswer={(artist) =>
              answered("Interpret", artist, artistLabel(planned.round.track), CATEGORY_POINTS)
            }
          />
        );
      case "year":
        return (
          <YearQuestion
            snippet={snippet}
            snippetLengthMs={snippetLengthMs}
            onPlaySnippet={() => playFromStart(planned.round, snippetLengthMs)}
            onAnswer={(year) =>
              void reveal([planned.round], ([settled]) => ({
                kind: "answer",
                question: "Jahr",
                given: String(year),
                correct: String(settled.year),
                points: yearPoints(year, settled.year!),
              }))
            }
          />
        );
      case "shortest":
        return (
          <ShortestQuestion
            steps={shortestSteps(shortestMs)}
            round={planned.round}
            snippet={snippet}
            onPlay={(lengthMs) => playFromStart(planned.round, lengthMs)}
            onAnswer={(title, points) => answered("Song", title, planned.round.track.title, points)}
          />
        );
      case "cover":
        return (
          <CoverQuestion
            coverUrl={planned.round.track.coverUrl!}
            albumOptions={planned.albumOptions}
            onAnswer={(album, points) =>
              answered("Album", album, albumLabel(planned.round.track), points)
            }
          />
        );
      case "sort":
        return (
          <SortQuestion
            rounds={planned.rounds}
            onAnswer={(order) =>
              void reveal(order, (settled) => ({
                kind: "order",
                points: sortPoints(settled.map((round) => round.year!)),
              }))
            }
          />
        );
    }
  };

  switch (phase.name) {
    case "spin":
    case "spun":
      return (
        <WheelStage
          wheel={
            <Wheel
              segments={categories.map((id) => ({ id, label: CATEGORY_INFO[id].onWheel }))}
              target={planned.category}
              onSettled={() => setPhase({ name: "spun" })}
            />
          }
          aside={
            phase.name === "spun" ? (
              <>
                <Card title={info.name}>
                  <p className="text-lg">{info.description}</p>
                </Card>
                <QuizButton variant="primary" className="text-lg" onClick={begin}>
                  Los
                </QuizButton>
              </>
            ) : (
              <p className="text-center text-2xl sm:text-3xl font-bold">Dreh das Rad</p>
            )
          }
        />
      );
    case "question":
      return question();
    case "settling":
      return <p className="text-xl">Das Jahr wird geprüft…</p>;
    case "reveal": {
      const { outcome, rounds } = phase;
      return (
        <>
          {outcome.kind === "answer" &&
            (needsYears(planned) ? (
              <SolutionCard round={rounds[0]} />
            ) : (
              <LateYearSolutionCard round={rounds[0]} settleYear={settleYear} />
            ))}
          <Card title={`${outcome.points} von ${CATEGORY_POINTS} Punkten`}>
            {outcome.kind === "answer" ? (
              <ul>
                <ResultRow
                  question={outcome.question}
                  given={outcome.given}
                  correct={outcome.correct}
                  points={outcome.points}
                />
              </ul>
            ) : (
              <OrderResult rounds={rounds} explained />
            )}
          </Card>
          <QuizButton variant="primary" className="text-lg" onClick={onNext}>
            {nextLabel}
          </QuizButton>
        </>
      );
    }
  }
}

/**
 * A game with categories, played in turns: each round a wheel decides what the player whose
 * turn it is gets asked (see lib/categories.ts).
 */
export function CategoryGame({
  plan,
  yearKnown,
  players,
  playback,
  onDone,
  ...shared
}: Omit<RoundProps, "planned" | "nextLabel" | "onScored" | "onNext"> & {
  plan: CategoryRound[];
  /** Whether a song's year is looked up by now, so that a round scored by it can be played. */
  yearKnown: (round: Round) => boolean;
  players: string[];
  onDone: (standings: Standing[]) => void;
}) {
  const [roundIndex, setRoundIndex] = useState(0);
  // The plan as it is played: a round scored by years waits for them (see withPlayableRound).
  const [rounds, setRounds] = useState(() => withPlayableRound(plan, 0, yearKnown));
  const [totals, setTotals] = useState(() => players.map(() => 0));
  // Whether the current round's points are in the totals already: from its solution on.
  const [scoredPoints, setScoredPoints] = useState<number | null>(null);
  const scored = scoredPoints !== null;
  const player = roundIndex % players.length;
  // Someone playing alone needs no color to tell them that it is their turn.
  useShowTurn(players.length > 1 ? player : null);
  const last = roundIndex + 1 === plan.length;

  /** The standings after `played` rounds, in which the players took turns. */
  const standingsOf = (points: number[], played: number): Standing[] =>
    players.map((name, i) => ({
      player: name,
      points: points[i],
      max:
        CATEGORY_POINTS *
        (Math.floor(played / players.length) + (i < played % players.length ? 1 : 0)),
    }));

  const score = (points: number) => {
    setTotals(totals.map((total, i) => (i === player ? total + points : total)));
    setScoredPoints(points);
  };

  const next = () => {
    if (last) {
      onDone(standingsOf(totals, plan.length));
      return;
    }
    // The solved song stops; the next round begins at the wheel.
    playback.pause().catch(console.error);
    setScoredPoints(null);
    setRounds(withPlayableRound(rounds, roundIndex + 1, yearKnown));
    setRoundIndex(roundIndex + 1);
  };

  const played = roundIndex + (scored ? 1 : 0);

  return (
    <>
      {/* The name in the middle, whatever stands beside it. */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <span />
        {players.length > 1 ? (
          <TurnBanner players={players} player={player}>
            {scored ? "" : "du bist dran"}
          </TurnBanner>
        ) : (
          <span />
        )}
        <span className="justify-self-end text-indigo-200 tabular-nums">
          {roundLabel(roundIndex, plan.length, players.length)}
        </span>
      </div>
      <CategoryRoundScreen
        // A new round starts at the wheel.
        key={roundIndex}
        planned={rounds[roundIndex]}
        playback={playback}
        nextLabel={last ? "Ergebnis zeigen" : "Nächste Frage"}
        onScored={score}
        onNext={next}
        {...shared}
      />
      {scoredPoints !== null && (
        <QuestionShow asked={[player]} points={[scoredPoints]} fromEverySide={false} />
      )}
      {/* Only with a solution: a question has the screen to itself. */}
      {players.length > 1 && scored && (
        <Scoreboard title="Zwischenstand" standings={standingsOf(totals, played)} />
      )}
    </>
  );
}
