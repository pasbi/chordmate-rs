import { useEffect, useReducer, useRef, useState } from "react";
import type { Playback } from "../../hooks/usePlayback";
import type { Snippet } from "../hooks/useSnippet";
import { useReadingTime } from "../hooks/useReadingTime";
import { useShowTurn } from "../hooks/useTurn";
import { ANSWER_TIME_MS, guessingOrder, signed, titlePoints } from "../lib/buzzer";
import {
  albumLabel,
  type Category,
  CATEGORY_INFO,
  CATEGORY_POINTS,
  type CategoryRound,
  coverPoints,
  roundsOf,
  secondsLabel,
  shortestSteps,
  roundLabel,
  withPlayableRound,
} from "../lib/categories";
import {
  anyoneLeft,
  closestGuessScores,
  newRace,
  raceReducer,
  WRONG_ANSWER_POINTS,
} from "../lib/categoryBuzzer";
import { artistLabel, type Round } from "../lib/game";
import type { PlacementOutcome } from "../lib/timeline";
import {
  BuzzedChoice,
  BuzzerRows,
  ChoicesForBothSides,
  ChoicesInSight,
  FacingPlayer,
  SolutionForBothSides,
  ListeningStrip,
  ReadingStrip,
  SkipButton,
  WithSkip,
  PlayerName,
  Points,
} from "./BuzzerGame";
import { CoverCountdown } from "./CoverCountdown";
import { LateYearSolutionCard, SolutionCard } from "./SolutionCard";
import { SnippetPlayer } from "./SnippetPlayer";
import { TimelineRace, TimelineStrip } from "./TimelineRace";
import { Scoreboard, type Standing } from "./Scoreboard";
import { QuestionShow } from "./Celebration";
import { TurnBanner } from "./TurnBanner";
import { Card, QuizButton } from "./ui";
import { Wheel, WheelStage } from "./Wheel";
import { YearPicker } from "./YearPicker";

/** With less than this left of a song after a wrong answer, it isn't resumed. */
const MIN_REMAINING_MS = 2000;

type RoundProps = {
  planned: CategoryRound;
  roundIndex: number;
  /** The categories on the wheel. */
  categories: readonly Category[];
  players: string[];
  /** The players' points before this round. */
  totals: number[];
  listenMs: number;
  /** How long the choices can be read before a question with choices starts. */
  readingMs: number;
  /** How much of a song "Just a moment" plays at first. */
  shortestMs: number;
  /** In which order the year is guessed (see lib/buzzer.ts). */
  playback: Playback;
  snippet: Snippet;
  /** A round with its year made sure of; null if the game ended meanwhile. */
  settleYear: (round: Round) => Promise<Round | null>;
  nextLabel: string;
  /** With every player's points from this round. */
  onNext: (scores: number[]) => void;
};

/** The wheel, which anyone may spin, and what its category asks of everyone. */
function SpinFirst({
  planned,
  categories,
  onGo,
}: {
  planned: CategoryRound;
  categories: readonly Category[];
  onGo: () => void;
}) {
  const [spun, setSpun] = useState(false);
  const info = CATEGORY_INFO[planned.category];
  return (
    <WheelStage
      wheel={
        <Wheel
          segments={categories.map((id) => ({ id, label: CATEGORY_INFO[id].onWheel }))}
          target={planned.category}
          onSettled={() => setSpun(true)}
        />
      }
      aside={
        spun ? (
          <>
            <Card title={info.name}>
              <p className="text-lg">{info.description}</p>
              {planned.category !== "year" && (
                <p className="text-sm text-indigo-300">
                  Eine falsche Antwort kostet {-WRONG_ANSWER_POINTS} Punkte, und du bist raus für
                  diese Frage.
                </p>
              )}
            </Card>
            <QuizButton variant="primary" className="text-lg" onClick={onGo}>
              {planned.category === "year" ? "Song abspielen" : "Finger auf die Buzzer – los"}
            </QuizButton>
          </>
        ) : (
          <p className="text-center text-2xl sm:text-3xl font-bold">Dreht das Rad</p>
        )
      }
    />
  );
}

/** The round's solution with every player's points and the standings after it. */
function RoundReveal({
  players,
  totals,
  scores,
  guesses,
  nextLabel,
  onNext,
  children,
}: {
  players: string[];
  totals: number[];
  scores: number[];
  /** Each player's guess of the year, where that was asked. */
  guesses: (number | null)[] | null;
  nextLabel: string;
  onNext: (scores: number[]) => void;
  children: React.ReactNode;
}) {
  const standings: Standing[] = players.map((player, i) => ({
    player,
    points: totals[i] + scores[i],
    max: null,
  }));
  return (
    <>
      <QuestionShow
        asked={players.map((_, player) => player)}
        points={scores}
        fromEverySide={players.length > 1}
      />
      <SolutionForBothSides
        playerCount={players.length}
        solution={children}
        points={
          <Card title="Diese Frage">
            <table className="w-full">
              <tbody>
                {scores.map((score, player) => (
                  <tr key={player} className="border-t first:border-t-0 border-indigo-700/50">
                    <td className="py-2">
                      <PlayerName players={players} player={player} />
                      {guesses?.[player] != null && (
                        <span className="ml-2 text-sm text-indigo-300 tabular-nums">
                          Tipp: {guesses[player]}
                        </span>
                      )}
                    </td>
                    <Points points={score} />
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        }
        next={
          <QuizButton variant="primary" className="text-lg" onClick={() => onNext(scores)}>
            {nextLabel}
          </QuizButton>
        }
        standings={<Scoreboard title="Zwischenstand" standings={standings} />}
      />
    </>
  );
}

/** A round that is a race for one answer out of several. */
type ChoiceRound = Exclude<CategoryRound, { category: "year" | "sort" }>;

/** What the player who buzzed is asked, and the answer that is right. */
function choiceOf(planned: ChoiceRound) {
  switch (planned.category) {
    case "title":
    case "shortest":
      return {
        title: "Welcher Song?",
        options: planned.round.titleOptions,
        correct: planned.round.track.title,
      };
    case "artist":
      return {
        title: "Von wem?",
        options: planned.round.artistOptions,
        correct: artistLabel(planned.round.track),
      };
    case "cover":
      return {
        title: "Welches Album?",
        options: planned.albumOptions,
        correct: albumLabel(planned.round.track),
      };
  }
}

/** A category with buzzers: the first to buzz answers (see lib/categoryBuzzer.ts). */
function RaceRound({
  planned,
  categories,
  players,
  totals,
  listenMs,
  readingMs,
  shortestMs,
  playback,
  snippet,
  settleYear,
  nextLabel,
  onNext,
}: RoundProps & { planned: ChoiceRound }) {
  const [race, dispatch] = useReducer(raceReducer, players.length, newRace);
  const [started, setStarted] = useState(false);
  const { reading, readThen } = useReadingTime(readingMs);
  // In "one second": how much of the song is played by now.
  const [stepIndex, setStepIndex] = useState(0);
  const { category, round } = planned;
  const withSong = category === "title" || category === "artist";
  const { phase } = race;
  // The page takes the color of whoever acts alone: who spins the wheel, then who buzzed.
  useShowTurn(started && phase === "answering" ? race.buzzer : null);

  // The round's clock runs while the song sounds, or while the cover sharpens.
  const clockRuns =
    started &&
    !reading &&
    phase === "racing" &&
    (category === "cover" || snippet.status === "playing");
  const runningSince = useRef<number | null>(null);
  const heardAnything = useRef(false);
  useEffect(() => {
    runningSince.current = clockRuns ? performance.now() : null;
    heardAnything.current ||= clockRuns;
  }, [clockRuns]);
  const elapsed = () =>
    race.elapsedMs + (runningSince.current === null ? 0 : performance.now() - runningSince.current);

  /** Plays the song on from what was heard of it; at its end, nobody has named it. */
  const listen = (heardMs: number) => {
    void snippet
      .play(round.track.uri, round.snippetStartMs + heardMs, listenMs - heardMs)
      .then((result) => {
        if (result === "ended") {
          dispatch({ type: "giveUp" });
        }
      });
  };
  const steps = shortestSteps(shortestMs);
  const playStep = (index: number) =>
    void snippet.play(round.track.uri, round.snippetStartMs, steps[index].lengthMs);
  const startMusic = () => {
    if (withSong) {
      listen(race.elapsedMs);
    } else if (category === "shortest") {
      playStep(stepIndex);
    }
  };
  const stopMusic = () => {
    snippet.cancel();
    if (withSong || category === "shortest") {
      playback.pause().catch(console.error);
    }
  };

  /** What the right answer is worth at this moment. */
  const worth = () => {
    switch (category) {
      case "title":
      case "artist":
        return titlePoints(elapsed(), listenMs);
      case "shortest":
        return steps[stepIndex].points;
      case "cover":
        return coverPoints(elapsed());
      default:
        return CATEGORY_POINTS;
    }
  };

  const buzz = (player: number) => {
    // Not before there is something to go by, and not by someone who is out for this round.
    const nothingYet = withSong
      ? runningSince.current === null
      : category === "shortest" && !heardAnything.current;
    if (phase !== "racing" || reading || nothingYet || race.lockedOut.includes(player)) {
      return;
    }
    dispatch({ type: "buzz", player, worth: worth(), elapsedMs: elapsed() });
    stopMusic();
  };

  const skip = () => {
    stopMusic();
    dispatch({ type: "giveUp" });
  };

  /** After a wrong answer: on with the round, if anyone can still win it. */
  const goOn = () => {
    const songOver = withSong && listenMs - race.elapsedMs < MIN_REMAINING_MS;
    if (!anyoneLeft(race) || songOver) {
      dispatch({ type: "giveUp" });
      return;
    }
    dispatch({ type: "resume" });
    startMusic();
  };

  // Whoever buzzed must answer in time; no answer counts as a wrong one.
  useEffect(() => {
    if (phase !== "answering") {
      return;
    }
    const timeout = setTimeout(
      () => dispatch({ type: "answer", right: false, struck: null }),
      ANSWER_TIME_MS
    );
    return () => clearTimeout(timeout);
  }, [phase]);

  // Once the round is decided, the solution follows, and the song from its beginning.
  useEffect(() => {
    if (phase !== "scoring") {
      return;
    }
    dispatch({ type: "reveal" });
    playback.play(round.track.uri, 0).catch(console.error);
  }, [phase, round, playback]);

  if (!started) {
    return (
      <SpinFirst
        planned={planned}
        categories={categories}
        onGo={() => {
          setStarted(true);
          // The choices are there to read at once; what is asked about follows.
          readThen(startMusic);
        }}
      />
    );
  }

  const choice = choiceOf(planned);
  const buzzerName = () => <PlayerName players={players} player={race.buzzer!} />;

  /** What lies between the buzzers while the race is on. */
  const middle = () => {
    if (reading && category !== "cover") {
      return <ReadingStrip readingMs={readingMs} />;
    }
    switch (category) {
      case "title":
      case "artist":
        return (
          <WithSkip onSkip={skip}>
            <ListeningStrip
              snippet={snippet}
              listenMs={listenMs}
              listenedMs={race.elapsedMs}
              prompt={
                category === "title"
                  ? "Buzzert, wenn ihr den Song kennt!"
                  : "Buzzert, wenn ihr wisst, wer es ist!"
              }
              onRetry={() => listen(race.elapsedMs)}
            />
          </WithSkip>
        );
      case "shortest": {
        const next = steps.at(stepIndex + 1);
        return (
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex-1 text-lg font-semibold">
              {snippet.status === "failed"
                ? (snippet.error ?? "Der Song wurde nicht abgespielt.")
                : `Welcher Song war das? ${steps[stepIndex].points} Punkte wert`}
            </span>
            {/* The same once more costs nothing: only hearing more does. */}
            <QuizButton variant="quiet" onClick={() => playStep(stepIndex)}>
              Noch einmal
            </QuizButton>
            {next !== undefined && (
              <QuizButton
                variant="quiet"
                onClick={() => {
                  setStepIndex(stepIndex + 1);
                  playStep(stepIndex + 1);
                }}
              >
                {secondsLabel(next.lengthMs)} s hören, für {next.points} Punkte
              </QuizButton>
            )}
            {/* Giving up comes last: as long as more can be heard, someone may still know it. */}
            {next === undefined && <SkipButton onSkip={skip} />}
          </div>
        );
      }
      case "cover":
        return (
          // The albums beside the cover, once for each side of the table.
          <div className="flex items-center justify-center gap-4">
            <div className="flex-1 min-w-0 rotate-180">
              <ChoicesInSight options={choice!.options} struck={race.struck} singleColumn />
            </div>
            <div className="shrink-0 w-[min(40vw,48dvh)] flex flex-col gap-2">
              {/* Over the cover: out of the way of the choices. */}
              <div className="flex justify-center">
                <SkipButton onSkip={skip} />
              </div>
              {reading ? (
                // The cover's place, kept free until the albums are read.
                <div className="aspect-square p-4 grid place-items-center rounded-2xl bg-indigo-900">
                  <ReadingStrip readingMs={readingMs} />
                </div>
              ) : (
                <CoverCountdown
                  coverUrl={round.track.coverUrl!}
                  // Sharpens on from where it stood at the last buzz.
                  elapsedBeforeMs={race.elapsedMs}
                />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <ChoicesInSight options={choice!.options} struck={race.struck} singleColumn />
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  switch (phase) {
    case "racing":
      return (
        <BuzzerRows players={players} lockedOut={race.lockedOut} onBuzz={buzz}>
          {choice === null || category === "cover" ? (
            middle()
          ) : (
            <ChoicesForBothSides options={choice.options} struck={race.struck}>
              {middle()}
            </ChoicesForBothSides>
          )}
        </BuzzerRows>
      );
    case "answering":
      return (
        <FacingPlayer player={race.buzzer!} playerCount={players.length}>
          <BuzzedChoice
            title={choice.title}
            prompt={
              <TurnBanner players={players} player={race.buzzer!}>
                du hast gebuzzert!
              </TurnBanner>
            }
            options={choice.options}
            struck={race.struck}
            onAnswer={(option) =>
              dispatch({ type: "answer", right: option === choice.correct, struck: option })
            }
          />
        </FacingPlayer>
      );
    case "wrong":
      return (
        <FacingPlayer player={race.buzzer!} playerCount={players.length}>
          <Card title="Falsch">
            <p className="text-xl">
              {signed(WRONG_ANSWER_POINTS)} für {buzzerName()} – raus für diese Runde.
            </p>
          </Card>
          <QuizButton variant="primary" className="text-lg" onClick={goOn}>
            Weiter
          </QuizButton>
        </FacingPlayer>
      );
    case "scoring":
      return null;
    case "reveal":
      return (
        <RoundReveal
          players={players}
          totals={totals}
          scores={race.scores}
          guesses={null}
          nextLabel={nextLabel}
          onNext={onNext}
        >
          <LateYearSolutionCard round={round} settleYear={settleYear} />
          <p className="text-indigo-200">
            {race.winner === null ? (
              "Niemand hat es gewusst."
            ) : (
              <>
                <PlayerName players={players} player={race.winner} /> hat es gewusst.
              </>
            )}
          </p>
        </RoundReveal>
      );
  }
}

/**
 * Songs in the order they came out, as a timeline that grows: each song plays, and the first
 * to buzz places it (see lib/timeline.ts).
 */
function TimelineRound({
  planned,
  categories,
  players,
  totals,
  listenMs,
  playback,
  snippet,
  settleYear,
  nextLabel,
  onNext,
}: RoundProps & { planned: Extract<CategoryRound, { category: "sort" }> }) {
  const [started, setStarted] = useState(false);
  /** The round's songs with their final years, which the timeline goes by. */
  const [songs, setSongs] = useState<Round[] | null>(null);
  const [result, setResult] = useState<{
    scores: number[];
    timeline: Round[];
    outcomes: PlacementOutcome[];
  } | null>(null);
  const begin = async () => {
    setStarted(true);
    const settled = await Promise.all(planned.rounds.map(settleYear));
    // A song without its year means the game has ended meanwhile.
    if (settled.every((song) => song !== null)) {
      setSongs(settled);
    }
  };
  if (!started) {
    return <SpinFirst planned={planned} categories={categories} onGo={() => void begin()} />;
  }
  if (songs === null) {
    return <p className="text-xl">Die Jahre werden geprüft…</p>;
  }
  if (result === null) {
    return (
      <TimelineRace
        songs={songs}
        players={players}
        listenMs={listenMs}
        playback={playback}
        snippet={snippet}
        onDone={(scores, timeline, outcomes) => setResult({ scores, timeline, outcomes })}
      />
    );
  }
  return (
    <RoundReveal
      players={players}
      totals={totals}
      scores={result.scores}
      guesses={null}
      nextLabel={nextLabel}
      onNext={onNext}
    >
      <Card title="Die Zeitleiste">
        <TimelineStrip
          songs={result.timeline}
          players={players}
          outcomes={result.outcomes}
          gaps={null}
        />
      </Card>
    </RoundReveal>
  );
}

/** The year, without buzzers: the song plays, everyone guesses in turn, the nearest wins. */
function YearRound({
  planned,
  categories,
  players,
  totals,
  listenMs,
  playback,
  snippet,
  settleYear,
  nextLabel,
  onNext,
}: RoundProps) {
  const [round] = roundsOf(planned);
  const [started, setStarted] = useState(false);
  // Those after can watch the guesses before, so chance decides who guesses when.
  const [order] = useState(() => guessingOrder(players.length, Math.random));
  /** The guesses so far, in that order. */
  const [guesses, setGuesses] = useState<number[]>([]);
  const [guess, setGuess] = useState<number | null>(null);
  const [solved, setSolved] = useState<Round | null>(null);
  // The page takes the color of each player as they guess.
  useShowTurn(started && guesses.length < players.length ? order[guesses.length] : null);

  const playSnippet = () => void snippet.play(round.track.uri, round.snippetStartMs, listenMs);

  const lockIn = async (year: number) => {
    const all = [...guesses, year];
    setGuesses(all);
    setGuess(null);
    if (all.length < players.length) {
      return;
    }
    snippet.cancel();
    const settled = await settleYear(round);
    if (settled === null) {
      return;
    }
    playback.play(round.track.uri, 0).catch(console.error);
    setSolved(settled);
  };

  if (!started) {
    return (
      <SpinFirst
        planned={planned}
        categories={categories}
        onGo={() => {
          setStarted(true);
          playSnippet();
        }}
      />
    );
  }
  if (solved !== null) {
    const guessOf = (player: number) => guesses[order.indexOf(player)];
    const byPlayer = players.map((_, player) => guessOf(player));
    return (
      <RoundReveal
        players={players}
        totals={totals}
        scores={closestGuessScores(byPlayer, solved.year!)}
        guesses={byPlayer}
        nextLabel={nextLabel}
        onNext={onNext}
      >
        <SolutionCard round={solved} />
      </RoundReveal>
    );
  }
  if (guesses.length === players.length) {
    return <p className="text-xl">Das Jahr wird geprüft…</p>;
  }
  const player = order[guesses.length];
  return (
    <FacingPlayer player={player} playerCount={players.length}>
      <TurnBanner players={players} player={player}>
        dein Tipp:
      </TurnBanner>
      <SnippetPlayer
        status={snippet.status}
        error={snippet.error}
        lengthMs={listenMs}
        onPlay={playSnippet}
      />
      <Card title="Aus welchem Jahr?">
        <YearPicker year={guess} onChange={setGuess} />
      </Card>
      <QuizButton
        variant="primary"
        className="text-lg"
        disabled={guess === null}
        onClick={() => void lockIn(guess!)}
      >
        Festlegen
      </QuizButton>
    </FacingPlayer>
  );
}

/**
 * A game with categories and buzzers: each round a wheel decides what everyone races for (see
 * lib/categoryBuzzer.ts).
 */
export function BuzzerCategoryGame({
  plan,
  yearKnown,
  players,
  onDone,
  ...shared
}: Omit<RoundProps, "planned" | "roundIndex" | "totals" | "nextLabel" | "onNext"> & {
  plan: CategoryRound[];
  /** Whether a song's year is looked up by now, so that a round scored by it can be played. */
  yearKnown: (round: Round) => boolean;
  onDone: (standings: Standing[]) => void;
}) {
  const [roundIndex, setRoundIndex] = useState(0);
  // The plan as it is played: a round scored by years waits for them (see withPlayableRound).
  const [rounds, setRounds] = useState(() => withPlayableRound(plan, 0, yearKnown));
  const [totals, setTotals] = useState(() => players.map(() => 0));
  const last = roundIndex + 1 === plan.length;
  const planned = rounds[roundIndex];

  const next = (scores: number[]) => {
    const newTotals = totals.map((total, player) => total + scores[player]);
    if (last) {
      onDone(players.map((player, i) => ({ player, points: newTotals[i], max: null })));
      return;
    }
    // The solved song stops; the next round begins at the wheel.
    shared.playback.pause().catch(console.error);
    setTotals(newTotals);
    setRounds(withPlayableRound(rounds, roundIndex + 1, yearKnown));
    setRoundIndex(roundIndex + 1);
  };

  const round = {
    roundIndex,
    players,
    totals,
    nextLabel: last ? "Show the result" : "Next question",
    onNext: next,
    ...shared,
  };
  return (
    <>
      <p className="text-indigo-200 tabular-nums">
        {roundLabel(roundIndex, plan.length, players.length)}
      </p>
      {/* A new round starts at the wheel. */}
      {planned.category === "sort" ? (
        <TimelineRound key={roundIndex} planned={planned} {...round} />
      ) : planned.category === "year" ? (
        <YearRound key={roundIndex} planned={planned} {...round} />
      ) : (
        <RaceRound key={roundIndex} planned={planned} {...round} />
      )}
    </>
  );
}
