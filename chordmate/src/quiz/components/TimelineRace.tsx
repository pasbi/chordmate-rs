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
import { AnswerTimer, BuzzerRows, FacingPlayer, ListeningStrip, PlayerName } from "./BuzzerGame";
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

/** What a gap of a timeline of `songCount` songs means for a song placed there. */
function gapLabel(index: number, songCount: number) {
  return index === 0 ? "früher" : index === songCount ? "später" : "dazwischen";
}

/** Where a song may be placed: a gap of the timeline, to tap. */
function Gap({ label, armed, onPlace }: { label: string; armed: boolean; onPlace: () => void }) {
  return (
    <TapButton
      disabled={!armed}
      onTap={onPlace}
      className="shrink-0 min-w-16 min-h-40 px-1 text-sm rounded-xl border-2 border-dashed border-fuchsia-300 bg-fuchsia-600/50 font-bold enabled:hover:bg-fuchsia-500 disabled:opacity-40 disabled:cursor-not-allowed"
    >
      {label}
    </TapButton>
  );
}

/**
 * Songs with their years, oldest on the left. With `place`, the gaps between them (and at
 * both ends) can be tapped, once `armed`. `outcome` marks the song that came on last.
 */
export function TimelineStrip({
  songs,
  outcome,
  place,
}: {
  songs: readonly Round[];
  outcome: PlacementOutcome | null;
  place: { armed: boolean; onPlace: (gap: number) => void } | null;
}) {
  const gap = (index: number) =>
    place !== null && (
      <Gap
        label={gapLabel(index, songs.length)}
        armed={place.armed}
        onPlace={() => place.onPlace(index)}
      />
    );
  return (
    <div className="flex items-stretch gap-2">
      {songs.map((song, index) => (
        <Fragment key={song.track.uri}>
          {gap(index)}
          <div
            className={`flex-1 min-w-0 px-2 py-2 flex flex-col items-center justify-center text-center leading-tight rounded-xl bg-indigo-900/70 ${
              outcome?.song.track.uri === song.track.uri ? outcomeRing(outcome) : ""
            }`}
          >
            <span className="text-2xl font-extrabold tabular-nums">{song.year}</span>
            <span className="max-w-full text-sm font-semibold break-words">{song.track.title}</span>
            <span className="max-w-full text-xs text-indigo-300 break-words">
              {artistLabel(song.track)}
            </span>
          </div>
        </Fragment>
      ))}
      {gap(songs.length)}
    </div>
  );
}

/** The song to place, named: its year is what is asked. */
function SongToPlace({ song }: { song: Round }) {
  return (
    <p className="text-center leading-tight">
      <span className="text-sm text-indigo-300">Wohin gehört: </span>
      <span className="text-lg font-bold">{song.track.title}</span>
      <span className="text-indigo-200"> · {artistLabel(song.track)}</span>
    </p>
  );
}

/** The song that plays and the timeline it belongs on, as one side of the table reads them. */
function TimelineInSight({ song, placed }: { song: Round; placed: readonly Round[] }) {
  return (
    <div className="flex flex-col gap-2">
      <SongToPlace song={song} />
      <TimelineStrip songs={placed} outcome={null} place={null} />
    </div>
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
      <SongToPlace song={song} />
      <TimelineStrip songs={placed} outcome={null} place={{ armed, onPlace }} />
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
  onDone: (scores: number[], timeline: Round[]) => void;
}) {
  const [timeline, dispatch] = useReducer(timelineReducer, null, () =>
    newTimeline(songs, players.length)
  );
  const { phase, placed, outcome } = timeline;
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
      onDone(timeline.scores, placed);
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
              <QuizButton
                variant="quiet"
                className="min-h-9! text-sm"
                onClick={() => {
                  stopMusic();
                  dispatch({ type: "giveUp", uri: song!.track.uri });
                }}
              >
                Keiner weiß es
              </QuizButton>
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
          <TimelineStrip songs={placed} outcome={outcome} place={null} />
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
