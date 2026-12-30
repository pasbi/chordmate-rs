import { useEffect, useReducer, useRef, useState } from "react";
import type { Playback } from "../../hooks/usePlayback";
import type { Snippet } from "../hooks/useSnippet";
import {
  ANSWER_TIME_MS,
  ANSWERS_ARMED_AFTER_MS,
  type BonusAnswer,
  bonusPlayer,
  buzzerReducer,
  type BuzzerRound,
  type BuzzerScore,
  buzzerScores,
  canResume,
  MAX_TITLE_POINTS,
  nearSideCount,
  signed,
  guessingOrder,
  newBuzzerRound,
  sitsOpposite,
  WRONG_TITLE_POINTS,
} from "../lib/buzzer";
import { useArmedAfter } from "../hooks/useArmedAfter";
import { useReadingTime } from "../hooks/useReadingTime";
import { useShowTurn } from "../hooks/useTurn";
import { isAsked, type Round } from "../lib/game";
import { playerColors } from "../lib/players";
import { SolutionCard } from "./SolutionCard";
import { Scoreboard, type Standing } from "./Scoreboard";
import { QuestionShow } from "./Celebration";
import { TurnBanner } from "./TurnBanner";
import { BigOptions, Card, ChoiceMark, ChoiceText, OptionButton, QuizButton } from "./ui";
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
      // .buzzer (quiz.css): it brightens under a pointer and shrinks a little when pressed, and
      // a finger on it never scrolls or pans, so the browser never takes the touch away.
      className={`buzzer flex-1 min-w-0 h-full rounded-3xl text-2xl font-extrabold text-white break-words shadow-lg disabled:opacity-25 ${color}`}
    >
      {name}
      {lockedOut && <span className="block text-sm font-medium">raus für diesen Song</span>}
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
  children,
}: {
  players: string[];
  lockedOut: number[];
  onBuzz: (player: number) => void;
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
      {/* No way out of the game here: it would sit among the buzzers, to be hit by mistake.
          The pages between the questions have one. */}
      <div className="px-2">{children}</div>
      <div className="flex-1 min-h-20 flex gap-3">{row(0, bottomCount)}</div>
    </div>
  );
}

/**
 * The choices of a question, to be read before anyone buzzes: how hard a question is shows
 * only with what there is to choose from. Not for tapping; a choice already tried is struck.
 */
export function ChoicesInSight({
  options,
  struck,
  singleColumn,
}: {
  options: readonly string[];
  struck: readonly string[];
  /** For a narrow place, e.g. beside a picture. */
  singleColumn: boolean;
}) {
  return (
    <ul className={`grid gap-2 ${singleColumn ? "grid-cols-1" : "grid-cols-2"}`}>
      {options.map((option, index) => (
        <li
          key={option}
          // Plainly not a button: an outline without a filling, unlike the pad's controls.
          className={`min-w-0 flex items-center gap-3 px-4 py-2 rounded-lg border border-indigo-600/60 text-lg sm:text-xl leading-tight break-words ${
            struck.includes(option)
              ? "border-dashed text-indigo-400 line-through"
              : "text-indigo-100"
          }`}
        >
          <ChoiceMark index={index} />
          <ChoiceText text={option} />
        </li>
      ))}
    </ul>
  );
}

/** The choices once for each side of the table, with what is `children` between them. */
export function ChoicesForBothSides({
  options,
  struck,
  children,
}: {
  options: readonly string[];
  struck: readonly string[];
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="rotate-180">
        <ChoicesInSight options={options} struck={struck} singleColumn={false} />
      </div>
      {children}
      <ChoicesInSight options={options} struck={struck} singleColumn={false} />
    </div>
  );
}

/**
 * Gives a question up for everyone: nobody knows it. Among the buzzers, so without words,
 * which half of the table would read upside down: two question marks, one each way up, look
 * the same from both sides.
 */
export function SkipButton({ onSkip }: { onSkip: () => void }) {
  return (
    <button
      type="button"
      aria-label="Keiner weiß es – überspringen"
      title="Keiner weiß es – überspringen"
      onClick={onSkip}
      className="shrink-0 w-16 h-12 flex items-center justify-center gap-1 rounded-2xl bg-indigo-700 hover:bg-indigo-600 text-2xl font-extrabold leading-none cursor-pointer"
    >
      <span className="rotate-180">?</span>
      <span>?</span>
    </button>
  );
}

/** What a question shows between the buzzers, with the way to give it up beside it. */
export function WithSkip({ onSkip, children }: { onSkip: () => void; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 min-w-0">{children}</div>
      <SkipButton onSkip={onSkip} />
    </div>
  );
}

/** Shown while a question is held back so that its choices can be read (see useReadingTime). */
export function ReadingStrip({ readingMs }: { readingMs: number }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-lg font-semibold">Lest die Antworten – gleich geht es los.</span>
      <AnswerTimer timeMs={readingMs} />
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
            ? (snippet.error ?? "Der Song wurde nicht abgespielt.")
            : playing
              ? prompt
              : "Startet…"}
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
          Noch einmal versuchen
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

/**
 * What everyone reads once a question is over. With players on both sides of the table it is
 * there twice, once turned around, each time in columns side by side so that both fit the page.
 */
export function SolutionForBothSides({
  playerCount,
  solution,
  points,
  next,
  standings,
}: {
  playerCount: number;
  solution: React.ReactNode;
  /** What the question earned each player. */
  points: React.ReactNode;
  /** The button that goes on. */
  next: React.ReactNode;
  standings: React.ReactNode;
}) {
  if (!sitsOpposite(playerCount - 1, playerCount)) {
    return (
      <>
        {solution}
        {points}
        {next}
        {standings}
      </>
    );
  }
  const side = (
    <div className="grid grid-cols-3 items-start gap-3">
      <div className="flex flex-col gap-3">
        {solution}
        {next}
      </div>
      {points}
      {standings}
    </div>
  );
  return (
    <div className="flex-1 flex flex-col justify-between gap-4">
      <div className="rotate-180">{side}</div>
      {side}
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
  // For a moment the answers take no touch at all, and one begun in that moment doesn't count
  // after it either (see TapButton).
  const armed = useArmedAfter(ANSWERS_ARMED_AFTER_MS);
  return (
    <Card title={title} className="flex-1">
      {prompt}
      <AnswerTimer timeMs={ANSWER_TIME_MS} />
      <BigOptions
        options={options}
        chosen={null}
        struck={struck}
        singleColumn={false}
        lettered
        disabled={!armed}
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
        <Card title="Von wem?">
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
        <Card title="Aus welchem Jahr?">
          <YearPicker year={answer.year} onChange={(year) => setAnswer({ ...answer, year })} />
        </Card>
      )}
      <QuizButton
        variant="primary"
        disabled={!complete}
        onClick={() => onAnswer(answer)}
        className="text-lg"
      >
        Festlegen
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
    <Card title="Dieser Song">
      <table className="w-full">
        <thead>
          <tr className="text-xs uppercase tracking-wider text-indigo-300">
            <th />
            <th className="px-2 text-right font-medium">Song</th>
            <th className="px-2 text-right font-medium">Interpret</th>
            <th className="px-2 text-right font-medium">Jahr</th>
          </tr>
        </thead>
        <tbody>
          {scores.map((score, player) => (
            <tr key={player} className="border-t border-indigo-700/50">
              <td className="py-2">
                <PlayerName players={players} player={player} />
                {score.answer?.year != null && (
                  <span className="ml-2 text-sm text-indigo-300 tabular-nums">
                    Tipp: {score.answer.year}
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
    return <p className="text-indigo-200">Niemand hat den Song genannt.</p>;
  }
  return (
    <p className="text-indigo-200">
      <PlayerName players={players} player={state.titleWinner} /> hat ihn genannt: „
      {state.correctTitle}“, {signed(state.titleScores[state.titleWinner])} Punkte.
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
  /** How long the titles can be read before the song starts. */
  readingMs: number;
  playback: Playback;
  snippet: Snippet;
  /** The round with its year made sure of; null if the game ended meanwhile. */
  settleYear: (round: Round) => Promise<Round | null>;
  onNext: (totals: number[]) => void;
};

/** One song of a buzzer game, from "ready?" to its solution. */
function BuzzerSong({
  round,
  roundIndex,
  roundCount,
  players,
  totals,
  listenMs,
  readingMs,
  playback,
  snippet,
  settleYear,
  onNext,
}: SongProps) {
  const [state, dispatch] = useReducer(buzzerReducer, null, () =>
    newBuzzerRound(round, roundIndex, listenMs, guessingOrder(totals.length, Math.random), totals)
  );
  /** The round with its final year, once the solution is shown. */
  const [settled, setSettled] = useState<Round | null>(null);
  const { reading, readThen } = useReadingTime(readingMs);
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
      Song {roundIndex + 1} von {roundCount}
    </p>
  );

  switch (phase) {
    case "ready":
      return (
        <>
          {songNumber}
          <Card title="Macht euch bereit">
            <p className="text-xl">Finger auf die Buzzer!</p>
            <p className="text-sm text-indigo-300">
              Wer zuerst buzzert, nennt den Song: bis zu {MAX_TITLE_POINTS} Punkte, je früher, desto
              mehr, und {signed(WRONG_TITLE_POINTS)} für eine falsche Antwort. Danach raten alle
              Interpret und Jahr.
            </p>
          </Card>
          <QuizButton
            variant="primary"
            className="text-lg"
            onClick={() => {
              dispatch({ type: "start" });
              // The titles are there to read at once; the song follows.
              readThen(() => listen(0));
            }}
          >
            Song abspielen
          </QuizButton>
        </>
      );
    case "listening":
      return (
        <BuzzerRows players={players} lockedOut={state.lockedOut} onBuzz={buzz}>
          <ChoicesForBothSides options={round.titleOptions} struck={state.struckTitles}>
            {reading ? (
              <ReadingStrip readingMs={readingMs} />
            ) : (
              <WithSkip
                onSkip={() => {
                  snippet.cancel();
                  playback.pause().catch(console.error);
                  dispatch({ type: "timeUp" });
                }}
              >
                <ListeningStrip
                  snippet={snippet}
                  listenMs={listenMs}
                  listenedMs={state.listenedMs}
                  prompt="Buzzert, wenn ihr den Song kennt!"
                  onRetry={() => listen(state.listenedMs)}
                />
              </WithSkip>
            )}
          </ChoicesForBothSides>
        </BuzzerRows>
      );
    case "answering":
      return (
        <FacingPlayer player={state.buzzer!} playerCount={players.length}>
          {songNumber}
          <BuzzedChoice
            title="Welcher Song?"
            prompt={
              <TurnBanner players={players} player={state.buzzer!}>
                du hast gebuzzert!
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
        <FacingPlayer player={state.buzzer!} playerCount={players.length}>
          {songNumber}
          <Card title="Falsch">
            <p className="text-xl">
              {signed(WRONG_TITLE_POINTS)} für{" "}
              <PlayerName players={players} player={state.buzzer!} /> – raus für diesen Song.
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
            {canResume(state) ? "Weiterhören" : "Weiter"}
          </QuizButton>
        </FacingPlayer>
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
                dein Tipp:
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
          <p className="text-xl">Das Jahr wird geprüft…</p>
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
          <QuestionShow
            asked={players.map((_, player) => player)}
            points={scores.map((score) => score.total)}
            fromEverySide={players.length > 1}
          />
          <SolutionForBothSides
            playerCount={players.length}
            solution={<SolutionCard round={solved} />}
            points={<SongScores players={players} scores={scores} />}
            next={
              <QuizButton variant="primary" className="text-lg" onClick={() => onNext(newTotals)}>
                {roundIndex + 1 < roundCount ? "Nächster Song" : "Ergebnis zeigen"}
              </QuizButton>
            }
            standings={<Scoreboard title="Zwischenstand" standings={standings} />}
          />
        </>
      );
    }
  }
}

/**
 * A game of title, artist and year: all players listen at once, the first to buzz names the song, and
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
