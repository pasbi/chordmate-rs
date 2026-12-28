import { useEffect, useReducer, useRef, useState } from "react";
import type { Playback } from "../../hooks/usePlayback";
import type { Snippet } from "../hooks/useSnippet";
import {
  ANSWER_TIME_MS,
  type BonusAnswer,
  bonusPlayer,
  type BonusRule,
  buzzerReducer,
  type BuzzerRound,
  type BuzzerScore,
  buzzerScores,
  canResume,
  MAX_TITLE_POINTS,
  nearSideCount,
  signed,
  newBuzzerRound,
  sitsOpposite,
  WRONG_TITLE_POINTS,
} from "../lib/buzzer";
import { useShowTurn } from "../hooks/useTurn";
import { isAsked, type Round } from "../lib/game";
import { playerColors } from "../lib/players";
import { SolutionCard } from "./RevealScreen";
import { Scoreboard, type Standing } from "./Scoreboard";
import { QuestionShow } from "./Celebration";
import { TurnBanner } from "./TurnBanner";
import { BigOptions, Card, OptionButton, QuizButton } from "./ui";
import { YearPicker } from "./YearPicker";

export function PlayerName({ players, player }: { players: string[]; player: number }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <span className={`w-3 h-3 rounded-full ${playerColors(player).strong}`} />
      {players[player]}
    </span>
  );
}

function Buzzer({
  name,
  color,
  lockedOut,
  onBuzz,
}: {
  name: string;
  color: string;
  lockedOut: boolean;
  onBuzz: () => void;
}) {
  return (
    <button
      type="button"
      disabled={lockedOut}
      // Reacts to the touch itself rather than to its release, as a buzzer should.
      onPointerDown={onBuzz}
      className={`flex-1 min-w-0 h-full rounded-3xl text-2xl font-extrabold text-white break-words shadow-lg active:scale-95 transition-transform disabled:opacity-25 ${color}`}
    >
      {name}
      {lockedOut && <span className="block text-sm font-medium">out for this song</span>}
    </button>
  );
}

/**
 * Everyone has a buzzer: half of the players along the bottom edge, the others along the top,
 * turned around for those sitting opposite. Between them is what the round shows (`children`).
 */
export function BuzzerRows({
  players,
  lockedOut,
  onBuzz,
  onEnd,
  children,
}: {
  players: string[];
  lockedOut: number[];
  onBuzz: (player: number) => void;
  onEnd: () => void;
  children: React.ReactNode;
}) {
  const bottomCount = nearSideCount(players.length);
  const row = (from: number, to: number) =>
    players
      .map((name, player) => ({ name, player }))
      .slice(from, to)
      .map(({ name, player }) => (
        <Buzzer
          key={player}
          name={name}
          color={playerColors(player).strong}
          lockedOut={lockedOut.includes(player)}
          onBuzz={() => onBuzz(player)}
        />
      ));
  return (
    <div className="fixed inset-0 z-10 flex flex-col gap-3 p-3 bg-indigo-950">
      <div className="flex-1 min-h-20 flex gap-3 rotate-180">
        {row(bottomCount, players.length)}
      </div>
      <div className="flex items-center gap-3 px-2">
        <div className="flex-1 min-w-0">{children}</div>
        <QuizButton variant="quiet" aria-label="End the game" onClick={onEnd}>
          ✕
        </QuizButton>
      </div>
      <div className="flex-1 min-h-20 flex gap-3">{row(0, bottomCount)}</div>
    </div>
  );
}

/** How far a song has played, with what to do, and a way to try again if it didn't start. */
export function ListeningStrip({
  snippet,
  listenMs,
  listenedMs,
  prompt,
  onRetry,
}: {
  snippet: Snippet;
  listenMs: number;
  /** How much of the song had been played when it last started or resumed. */
  listenedMs: number;
  prompt: string;
  onRetry: () => void;
}) {
  const playing = snippet.status === "playing";
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 flex flex-col gap-2 min-w-0">
        <span className="text-lg font-semibold">
          {snippet.status === "failed"
            ? (snippet.error ?? "The song didn't play.")
            : playing
              ? prompt
              : "Starting…"}
        </span>
        <div className="h-2 rounded-full bg-indigo-900 overflow-hidden">
          {/* A new element per status, so that the bar moves on with each resuming. */}
          <div
            key={snippet.status}
            className="h-full rounded-full bg-fuchsia-400"
            style={
              playing
                ? {
                    animation: `snippet-progress ${listenMs}ms linear forwards`,
                    animationDelay: `${-listenedMs}ms`,
                  }
                : { width: `${(100 * listenedMs) / listenMs}%` }
            }
          />
        </div>
      </div>
      {snippet.status === "failed" && (
        <QuizButton variant="primary" onClick={onRetry}>
          Try again
        </QuizButton>
      )}
    </div>
  );
}

/**
 * What one player alone answers, turned around for a player sitting opposite, like their
 * buzzer.
 */
export function FacingPlayer({
  player,
  playerCount,
  children,
}: {
  player: number;
  playerCount: number;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`flex-1 flex flex-col gap-4 ${sitsOpposite(player, playerCount) ? "rotate-180" : ""}`}
    >
      {children}
    </div>
  );
}

/** A bar that fills over the time someone has for their answer. */
export function AnswerTimer({ timeMs }: { timeMs: number }) {
  return (
    <div className="h-2 rounded-full bg-indigo-950 overflow-hidden">
      <div
        className="h-full rounded-full bg-amber-400"
        style={{ animation: `snippet-progress ${timeMs}ms linear forwards` }}
      />
    </div>
  );
}

/** What the player who buzzed chooses from, against the clock; wrong choices are struck. */
export function BuzzedChoice({
  title,
  prompt,
  options,
  struck,
  onAnswer,
}: {
  title: string;
  /** Who answers, and what. */
  prompt: React.ReactNode;
  options: readonly string[];
  struck: string[];
  onAnswer: (option: string) => void;
}) {
  return (
    <Card title={title} className="flex-1">
      {prompt}
      <AnswerTimer timeMs={ANSWER_TIME_MS} />
      <BigOptions
        options={options}
        chosen={null}
        struck={struck}
        singleColumn={false}
        onChoose={onAnswer}
      />
    </Card>
  );
}

/** One player's guess of artist and year. Shown anew for each player, so it starts empty. */
function BonusQuestions({
  prompt,
  round,
  onAnswer,
}: {
  /** Who answers, and what. */
  prompt: React.ReactNode;
  round: Round;
  onAnswer: (answer: BonusAnswer) => void;
}) {
  const [answer, setAnswer] = useState<BonusAnswer>({ artist: null, year: null });
  const artistAsked = isAsked(round.artistOptions);
  const complete =
    (!artistAsked || answer.artist !== null) && (round.year === null || answer.year !== null);
  return (
    <>
      {prompt}
      {artistAsked && (
        <Card title="By whom?">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {round.artistOptions.map((option) => (
              <OptionButton
                key={option}
                label={option}
                selected={option === answer.artist}
                onSelect={() => setAnswer({ ...answer, artist: option })}
              />
            ))}
          </div>
        </Card>
      )}
      {round.year !== null && (
        <Card title="From which year?">
          <YearPicker year={answer.year} onChange={(year) => setAnswer({ ...answer, year })} />
        </Card>
      )}
      <QuizButton
        variant="primary"
        disabled={!complete}
        onClick={() => onAnswer(answer)}
        className="text-lg"
      >
        Lock in
      </QuizButton>
    </>
  );
}

export function Points({ points }: { points: number | null }) {
  if (points === null) {
    return <td />;
  }
  const color = points > 0 ? "text-emerald-300" : points < 0 ? "text-rose-300" : "text-indigo-400";
  return <td className={`px-2 text-right font-bold tabular-nums ${color}`}>{signed(points)}</td>;
}

function SongScores({ players, scores }: { players: string[]; scores: BuzzerScore[] }) {
  return (
    <Card title="This song">
      <table className="w-full">
        <thead>
          <tr className="text-xs uppercase tracking-wider text-indigo-300">
            <th />
            <th className="px-2 text-right font-medium">Song</th>
            <th className="px-2 text-right font-medium">Artist</th>
            <th className="px-2 text-right font-medium">Year</th>
          </tr>
        </thead>
        <tbody>
          {scores.map((score, player) => (
            <tr key={player} className="border-t border-indigo-700/50">
              <td className="py-2">
                <PlayerName players={players} player={player} />
                {score.answer?.year != null && (
                  <span className="ml-2 text-sm text-indigo-300 tabular-nums">
                    guessed {score.answer.year}
                  </span>
                )}
              </td>
              <Points points={score.title} />
              <Points points={score.artist} />
              <Points points={score.year} />
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function TitleOutcome({ state, players }: { state: BuzzerRound; players: string[] }) {
  if (state.titleWinner === null) {
    return <p className="text-indigo-200">Nobody named the song.</p>;
  }
  return (
    <p className="text-indigo-200">
      <PlayerName players={players} player={state.titleWinner} /> named it: “{state.correctTitle}”,{" "}
      {signed(state.titleScores[state.titleWinner])} points.
    </p>
  );
}

type SongProps = {
  round: Round;
  roundIndex: number;
  roundCount: number;
  players: string[];
  /** The players' points before this song. */
  totals: number[];
  listenMs: number;
  /** Who gives their bonus answer when (see lib/buzzer.ts). */
  bonusRule: BonusRule;
  playback: Playback;
  snippet: Snippet;
  /** The round with its year made sure of; null if the game ended meanwhile. */
  settleYear: (round: Round) => Promise<Round | null>;
  onNext: (totals: number[]) => void;
  onEnd: () => void;
};

/** One song of a buzzer game, from "ready?" to its solution. */
function BuzzerSong({
  round,
  roundIndex,
  roundCount,
  players,
  totals,
  listenMs,
  bonusRule,
  playback,
  snippet,
  settleYear,
  onNext,
  onEnd,
}: SongProps) {
  const [state, dispatch] = useReducer(buzzerReducer, null, () =>
    newBuzzerRound(round, roundIndex, listenMs, bonusRule, totals)
  );
  /** The round with its final year, once the solution is shown. */
  const [settled, setSettled] = useState<Round | null>(null);
  // When the song last started to sound, to tell at a buzz how much of it was heard.
  const playingSince = useRef<number | null>(null);
  useEffect(() => {
    playingSince.current = snippet.status === "playing" ? performance.now() : null;
  }, [snippet.status]);

  /** Plays the song on from what was heard of it, up to the end of its passage. */
  const listen = (heardMs: number) => {
    void snippet
      .play(round.track.uri, round.snippetStartMs + heardMs, listenMs - heardMs)
      .then((result) => {
        if (result === "ended") {
          dispatch({ type: "timeUp" });
        }
      });
  };

  const buzz = (player: number) => {
    // Not before there is something to hear, and not by someone who is out for this song.
    if (playingSince.current === null || state.lockedOut.includes(player)) {
      return;
    }
    const heardMs = state.listenedMs + performance.now() - playingSince.current;
    dispatch({ type: "buzz", player, listenedMs: Math.min(heardMs, listenMs) });
    snippet.cancel();
    playback.pause().catch(console.error);
  };

  const { phase } = state;
  // The page takes the color of whoever answers alone; while all listen, it stays neutral.
  useShowTurn(phase === "answering" ? state.buzzer : phase === "bonus" ? bonusPlayer(state) : null);

  // Whoever buzzed must answer quickly; no answer counts as a wrong one.
  useEffect(() => {
    if (phase !== "answering") {
      return;
    }
    const timeout = setTimeout(() => dispatch({ type: "answer", title: null }), ANSWER_TIME_MS);
    return () => clearTimeout(timeout);
  }, [phase]);

  // With all answers in, the solution follows as soon as the song's year is settled.
  useEffect(() => {
    if (phase !== "scoring") {
      return;
    }
    let canceled = false;
    void settleYear(round).then((withYear) => {
      if (canceled || withYear === null) {
        return;
      }
      setSettled(withYear);
      dispatch({ type: "reveal" });
      playback.play(round.track.uri, 0).catch(console.error);
    });
    return () => {
      canceled = true;
    };
  }, [phase, round, settleYear, playback]);

  const songNumber = (
    <p className="text-indigo-200 tabular-nums">
      Song {roundIndex + 1} of {roundCount}
    </p>
  );

  switch (phase) {
    case "ready":
      return (
        <>
          {songNumber}
          <Card title="Get ready">
            <p className="text-xl">Fingers on the buzzers!</p>
            <p className="text-sm text-indigo-300">
              The first to buzz names the song: up to {MAX_TITLE_POINTS} points, more the earlier
              the buzz, and {signed(WRONG_TITLE_POINTS)} for a wrong answer. Then everyone guesses
              the artist and the year.
            </p>
          </Card>
          <QuizButton
            variant="primary"
            className="text-lg"
            onClick={() => {
              dispatch({ type: "start" });
              listen(0);
            }}
          >
            Play the song
          </QuizButton>
        </>
      );
    case "listening":
      return (
        <BuzzerRows players={players} lockedOut={state.lockedOut} onBuzz={buzz} onEnd={onEnd}>
          <ListeningStrip
            snippet={snippet}
            listenMs={listenMs}
            listenedMs={state.listenedMs}
            prompt="Buzz when you know the song!"
            onRetry={() => listen(state.listenedMs)}
          />
        </BuzzerRows>
      );
    case "answering":
      return (
        <FacingPlayer player={state.buzzer!} playerCount={players.length}>
          {songNumber}
          <BuzzedChoice
            title="Which song?"
            prompt={
              <TurnBanner players={players} player={state.buzzer!}>
                you buzzed!
              </TurnBanner>
            }
            options={round.titleOptions}
            struck={state.struckTitles}
            onAnswer={(title) => dispatch({ type: "answer", title })}
          />
        </FacingPlayer>
      );
    case "wrong":
      return (
        <>
          {songNumber}
          <Card title="Wrong">
            <p className="text-xl">
              {signed(WRONG_TITLE_POINTS)} for{" "}
              <PlayerName players={players} player={state.buzzer!} />, who is out for this song.
            </p>
          </Card>
          <QuizButton
            variant="primary"
            className="text-lg"
            onClick={() => {
              dispatch({ type: "resume" });
              if (canResume(state)) {
                listen(state.listenedMs);
              }
            }}
          >
            {canResume(state) ? "Listen on" : "Go on"}
          </QuizButton>
        </>
      );
    case "bonus":
      return (
        <FacingPlayer player={bonusPlayer(state)} playerCount={players.length}>
          {songNumber}
          <TitleOutcome state={state} players={players} />
          <BonusQuestions
            key={bonusPlayer(state)}
            prompt={
              <TurnBanner players={players} player={bonusPlayer(state)}>
                your guess:
              </TurnBanner>
            }
            round={round}
            onAnswer={(answer) => dispatch({ type: "bonus", answer })}
          />
        </FacingPlayer>
      );
    case "scoring":
      return (
        <>
          {songNumber}
          <p className="text-xl">Checking the year…</p>
        </>
      );
    case "reveal": {
      const solved = settled ?? round;
      const scores = buzzerScores(state, solved);
      const newTotals = totals.map((total, player) => total + scores[player].total);
      const standings: Standing[] = players.map((player, i) => ({
        player,
        points: newTotals[i],
        max: null,
      }));
      return (
        <>
          {songNumber}
          <SolutionCard round={solved} />
          <QuestionShow
            asked={players.map((_, player) => player)}
            points={scores.map((score) => score.total)}
          />
          <SongScores players={players} scores={scores} />
          <QuizButton variant="primary" className="text-lg" onClick={() => onNext(newTotals)}>
            {roundIndex + 1 < roundCount ? "Next song" : "Show the result"}
          </QuizButton>
          <Scoreboard title="Standings" standings={standings} />
        </>
      );
    }
  }
}

/**
 * A game in buzzer mode: all players listen at once, the first to buzz names the song, and
 * everyone guesses artist and year (see lib/buzzer.ts for the rules).
 */
export function BuzzerGame({
  rounds,
  players,
  onDone,
  ...shared
}: Omit<SongProps, "round" | "roundIndex" | "roundCount" | "totals" | "onNext"> & {
  rounds: Round[];
  onDone: (standings: Standing[]) => void;
}) {
  const [roundIndex, setRoundIndex] = useState(0);
  const [totals, setTotals] = useState(() => players.map(() => 0));

  const next = (newTotals: number[]) => {
    if (roundIndex + 1 < rounds.length) {
      // The solved song stops; the next one waits for everyone to be ready.
      shared.playback.pause().catch(console.error);
      setTotals(newTotals);
      setRoundIndex(roundIndex + 1);
      return;
    }
    onDone(players.map((player, i) => ({ player, points: newTotals[i], max: null })));
  };

  return (
    <BuzzerSong
      // A new song starts from its "ready?" screen.
      key={roundIndex}
      round={rounds[roundIndex]}
      roundIndex={roundIndex}
      roundCount={rounds.length}
      players={players}
      totals={totals}
      onNext={next}
      {...shared}
    />
  );
}
