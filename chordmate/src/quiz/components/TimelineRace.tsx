import { Fragment, useCallback, useEffect, useReducer } from "react";
import type { Playback } from "../../hooks/usePlayback";
import { useArmedAfter } from "../hooks/useArmedAfter";
import type { Snippet } from "../hooks/useSnippet";
import { useShowTurn } from "../hooks/useTurn";
import { ANSWERS_ARMED_AFTER_MS, signed } from "../lib/buzzer";
import { artistLabel, type Round } from "../lib/game";
import {
  currentWorth,
  newTimeline,
  PLACING_TIME_MS,
  type PlacementOutcome,
  timelineReducer,
} from "../lib/timeline";
import {
  AnswerTimer,
  BuzzerRows,
  FacingPlayer,
  ListeningStrip,
  PlayerName,
  SkipButton,
} from "./BuzzerGame";
import { TurnBanner } from "./TurnBanner";
import { QuizButton, TapButton } from "./ui";

/** The ring around the song that came onto the timeline last, by how that went. */
function outcomeRing(outcome: PlacementOutcome) {
  return outcome.player === null
    ? "ring-4 ring-indigo-300"
    : outcome.right
      ? "ring-4 ring-emerald-400"
      : "ring-4 ring-rose-400";
}

/** What a gap of the timeline means for a song placed there, by the years beside it. */
function gapLabel(songs: readonly Round[], index: number) {
  const before = songs.at(index - 1)?.year;
  const after = songs.at(index)?.year;
  if (index === 0) {
    return `vor ${after}`;
  }
  if (index === songs.length) {
    return `nach ${before}`;
  }
  return before === after ? `auch ${before}` : `zwischen ${before} und ${after}`;
}

/** Beside the line, where the songs are: a gap leaves the line itself in sight. */
const SONG_COLUMN = "ml-[5.25rem]";

/** Where a song may be placed: a gap of the timeline, to tap. */
function Gap({ label, armed, onPlace }: { label: string; armed: boolean; onPlace: () => void }) {
  return (
    <TapButton
      disabled={!armed}
      onTap={onPlace}
      className={`${SONG_COLUMN} min-h-12 min-w-64 px-4 rounded-xl border-2 border-dashed border-fuchsia-300 bg-fuchsia-600 font-bold enabled:hover:bg-fuchsia-500 disabled:opacity-40 disabled:cursor-not-allowed`}
    >
      {label}
    </TapButton>
  );
}

/** A gap as it shows before anyone may place the song: a place held free, not to tap. */
function Placeholder() {
  return (
    <div
      className={`${SONG_COLUMN} h-2.5 w-24 rounded-full border border-dashed border-fuchsia-300/80 bg-fuchsia-500/20`}
    />
  );
}

/** The width of the column of years, which the timeline's line runs through the middle of. */
const YEAR_COLUMN = "w-[4.5rem]";

/** Who placed a song, and what it brought them: the points of a round add up from these. */
function PlacementNote({ outcome, players }: { outcome: PlacementOutcome; players: string[] }) {
  if (outcome.player === null) {
    return <span className="shrink-0 text-sm text-indigo-300">niemand · 0</span>;
  }
  return (
    <span
      className={`shrink-0 text-sm font-semibold tabular-nums ${outcome.right ? "text-emerald-300" : "text-rose-300"}`}
    >
      {outcome.right ? "✓" : "✗"} {players[outcome.player]} {signed(outcome.points)}
    </span>
  );
}

/**
 * A song as a stop on the timeline: its year on the line, the song beside it. `year` null is
 * the song still to place, whose year is what is asked.
 */
function Stop({
  song,
  year,
  look,
  note,
}: {
  song: Round;
  year: number | null;
  look: string;
  /** What is said beside the song, if anything. */
  note: React.ReactNode;
}) {
  return (
    <div className="relative flex items-center gap-3">
      <span
        className={`${YEAR_COLUMN} shrink-0 py-0.5 text-center text-lg font-extrabold tabular-nums rounded-full ${
          year === null ? "bg-fuchsia-500 text-white" : "bg-indigo-300 text-indigo-950"
        }`}
      >
        {year ?? "?"}
      </span>
      <span className={`min-w-0 px-3 py-1.5 leading-tight rounded-xl break-words ${look}`}>
        <span className="font-semibold">{song.track.title}</span>
        <span className="text-sm opacity-75"> · {artistLabel(song.track)}</span>
      </span>
      {note}
    </div>
  );
}

/**
 * Songs as stops on a line that runs down the page, the oldest on top: each as wide as it
 * needs to be, so that they read as things on a line and not as rows of a table. `gaps` are
 * the places between them (and above and below) where another song may go: "held" free for
 * it, to tap once `armed`, or (null) not shown. `outcomes` are the placements to show with
 * their songs: who placed it, right or wrong, and for how many points.
 */
export function TimelineStrip({
  songs,
  players,
  outcomes,
  gaps,
}: {
  songs: readonly Round[];
  players: string[];
  outcomes: readonly PlacementOutcome[];
  gaps: "held" | { armed: boolean; onPlace: (gap: number) => void } | null;
}) {
  const gap = (index: number) =>
    gaps === null ? null : gaps === "held" ? (
      <Placeholder />
    ) : (
      <Gap label={gapLabel(songs, index)} armed={gaps.armed} onPlace={() => gaps.onPlace(index)} />
    );
  const outcomeOf = (song: Round) =>
    outcomes.find((outcome) => outcome.song.track.uri === song.track.uri);
  return (
    <div className="relative w-fit max-w-full flex flex-col gap-1.5">
      {/* The line, behind the years. */}
      <div className="absolute inset-y-1 left-[2.25rem] w-1 -translate-x-1/2 rounded-full bg-indigo-400/60" />
      {songs.map((song, index) => (
        <Fragment key={song.track.uri}>
          {gap(index)}
          <Stop
            song={song}
            year={song.year}
            look={`bg-indigo-800 ${outcomeOf(song) === undefined ? "" : outcomeRing(outcomeOf(song)!)}`}
            note={
              outcomeOf(song) === undefined ? null : (
                <PlacementNote outcome={outcomeOf(song)!} players={players} />
              )
            }
          />
        </Fragment>
      ))}
      {gap(songs.length)}
    </div>
  );
}

/** The song to place: a stop without its year, which is what is asked. */
function SongToPlace({ song }: { song: Round }) {
  return (
    <div className="min-w-0 flex flex-col items-center gap-1">
      <span className="text-sm text-indigo-200">Wohin gehört dieser Song?</span>
      <div className="text-lg">
        <Stop
          song={song}
          year={null}
          look="border-2 border-fuchsia-300 bg-fuchsia-600/40 shadow-lg"
          note={null}
        />
      </div>
    </div>
  );
}

/**
 * The song to place beside the timeline it belongs on, pointing at it: above or below, it
 * would look as if it already had its place before the first song or after the last.
 */
function BesideTimeline({ song, children }: { song: Round; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-center gap-4">
      <SongToPlace song={song} />
      <span className="shrink-0 text-3xl text-fuchsia-300" aria-hidden="true">
        →
      </span>
      {children}
    </div>
  );
}

/** The song that plays and the timeline it belongs on, as one side of the table reads them. */
function TimelineInSight({ song, placed }: { song: Round; placed: readonly Round[] }) {
  return (
    <BesideTimeline song={song}>
      <TimelineStrip songs={placed} players={[]} outcomes={[]} gaps="held" />
    </BesideTimeline>
  );
}

/** The timeline with gaps to tap, for the player who buzzed, against the clock. */
function Placing({
  song,
  placed,
  onPlace,
}: {
  song: Round;
  placed: readonly Round[];
  /** With the gap chosen, or null when the time is up. */
  onPlace: (gap: number | null) => void;
}) {
  const armed = useArmedAfter(ANSWERS_ARMED_AFTER_MS);
  useEffect(() => {
    const timeout = setTimeout(() => onPlace(null), PLACING_TIME_MS);
    return () => clearTimeout(timeout);
  }, [onPlace]);
  return (
    <div className="flex-1 flex flex-col justify-center gap-4">
      <AnswerTimer timeMs={PLACING_TIME_MS} />
      <BesideTimeline song={song}>
        <TimelineStrip songs={placed} players={[]} outcomes={[]} gaps={{ armed, onPlace }} />
      </BesideTimeline>
    </div>
  );
}

function OutcomeLine({ outcome, players }: { outcome: PlacementOutcome; players: string[] }) {
  const solution = `„${outcome.song.track.title}“ ist von ${outcome.song.year}.`;
  if (outcome.player === null) {
    return <p className="text-xl text-center">Niemand hat gebuzzert. {solution}</p>;
  }
  return (
    <p className="text-xl text-center">
      {outcome.right ? "Richtig!" : "Falsch."} {signed(outcome.points)} für{" "}
      <PlayerName players={players} player={outcome.player} />. {solution}
    </p>
  );
}

/**
 * The timeline as it is played (see lib/timeline.ts): each of `songs` after the first plays,
 * and whoever buzzes first places it. The songs' years must be final. Ends with every
 * player's points and the whole timeline.
 */
export function TimelineRace({
  songs,
  players,
  listenMs,
  playback,
  snippet,
  onDone,
}: {
  songs: readonly Round[];
  players: string[];
  listenMs: number;
  playback: Playback;
  snippet: Snippet;
  /** With every player's points, the whole timeline, and how each song came onto it. */
  onDone: (scores: number[], timeline: Round[], outcomes: PlacementOutcome[]) => void;
}) {
  const [timeline, dispatch] = useReducer(timelineReducer, null, () =>
    newTimeline(songs, players.length)
  );
  const { phase, placed, outcomes } = timeline;
  const outcome = outcomes.at(-1);
  const song = timeline.waiting.at(0);
  useShowTurn(phase === "placing" ? timeline.buzzer : null);

  // Each song plays as soon as it is the one to place; at its end, nobody has placed it.
  const { play, cancel } = snippet;
  const listening = phase === "listening" ? song : undefined;
  useEffect(() => {
    if (listening === undefined) {
      return;
    }
    const { uri } = listening.track;
    void play(uri, listening.snippetStartMs, listenMs).then((result) => {
      if (result === "ended") {
        dispatch({ type: "giveUp", uri });
      }
    });
  }, [listening, listenMs, play]);

  useEffect(() => {
    if (phase === "done") {
      onDone(timeline.scores, placed, outcomes);
    }
    // Only the round's ending reports it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const place = useCallback((gap: number | null) => dispatch({ type: "place", gap }), []);
  const stopMusic = () => {
    cancel();
    playback.pause().catch(console.error);
  };

  switch (phase) {
    case "listening":
      return (
        <BuzzerRows
          players={players}
          lockedOut={[]}
          onBuzz={(player) => {
            stopMusic();
            dispatch({ type: "buzz", player });
          }}
        >
          <div className="flex flex-col gap-3">
            {/* Once for each side of the table. */}
            {players.length > 1 && (
              <div className="rotate-180">
                <TimelineInSight song={song!} placed={placed} />
              </div>
            )}
            <div className="flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <ListeningStrip
                  key={song!.track.uri}
                  snippet={snippet}
                  listenMs={listenMs}
                  listenedMs={0}
                  prompt={`Buzzert, wenn ihr wisst, wohin der Song gehört! ${currentWorth(timeline)} ${currentWorth(timeline) === 1 ? "Punkt" : "Punkte"}`}
                  onRetry={() =>
                    void play(song!.track.uri, song!.snippetStartMs, listenMs).then((result) => {
                      if (result === "ended") {
                        dispatch({ type: "giveUp", uri: song!.track.uri });
                      }
                    })
                  }
                />
              </div>
              <SkipButton
                onSkip={() => {
                  stopMusic();
                  dispatch({ type: "giveUp", uri: song!.track.uri });
                }}
              />
            </div>
            <TimelineInSight song={song!} placed={placed} />
          </div>
        </BuzzerRows>
      );
    case "placing":
      return (
        <FacingPlayer player={timeline.buzzer!} playerCount={players.length}>
          <TurnBanner players={players} player={timeline.buzzer!}>
            du hast gebuzzert! Tippe auf die Lücke, in die der Song gehört.
          </TurnBanner>
          <Placing song={song!} placed={placed} onPlace={place} />
        </FacingPlayer>
      );
    case "placed": {
      const result = (
        <div className="flex flex-col gap-3">
          <OutcomeLine outcome={outcome!} players={players} />
          <div className="mx-auto w-fit max-w-full">
            <TimelineStrip songs={placed} players={players} outcomes={[outcome!]} gaps={null} />
          </div>
        </div>
      );
      return (
        <div className="flex-1 flex flex-col justify-center gap-5">
          {/* Once for each side of the table. */}
          {players.length > 1 && <div className="rotate-180">{result}</div>}
          <QuizButton
            variant="primary"
            className="text-lg"
            onClick={() => dispatch({ type: "next" })}
          >
            {timeline.waiting.length === 0 ? "Weiter" : "Nächster Song"}
          </QuizButton>
          {result}
        </div>
      );
    }
    case "done":
      return null;
  }
}
