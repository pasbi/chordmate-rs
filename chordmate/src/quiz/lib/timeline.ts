/**
 * The category "order" (see lib/categories.ts): a timeline that grows. It starts with one
 * song and its year; then one song after the other plays, and whoever buzzes first says
 * where on the timeline it belongs. The first placement is a choice of two, the last one of
 * as many as there are songs: each is worth more than the one before, all together
 * CATEGORY_POINTS. A wrong placement costs what a right one would have earned, so that a
 * blind guess gains nothing; the song then goes where it belongs, and the game goes on.
 */
import { CATEGORY_POINTS } from "./categories";
import type { Round } from "./game";

/** How long the player who buzzed has to choose a place. */
export const PLACING_TIME_MS = 10000;

function triangle(count: number) {
  return (count * (count + 1)) / 2;
}

/**
 * What placement number `index` of `count` is worth, counted from 0: rising evenly, and
 * summing to CATEGORY_POINTS (1, 2, 3, 4 of 4).
 */
export function placementPoints(index: number, count: number) {
  const upTo = (placements: number) =>
    Math.round((CATEGORY_POINTS * triangle(placements)) / triangle(count));
  return upTo(index + 1) - upTo(index);
}

export type TimelinePhase =
  /** The song to place plays; anyone may buzz. */
  | "listening"
  /** The player who buzzed chooses a place. */
  | "placing"
  /** The song is on the timeline, where it belongs; everyone sees how it went. */
  | "placed"
  | "done";

/** How the last song came onto the timeline; `player` is null if nobody buzzed. */
export type PlacementOutcome = {
  song: Round;
  player: number | null;
  right: boolean;
  points: number;
};

export type Timeline = {
  phase: TimelinePhase;
  /** The songs on the timeline, oldest first. Their years are known. */
  placed: Round[];
  /** The songs still to place, the next one first. */
  waiting: Round[];
  /** How many songs are placed in all. */
  placementCount: number;
  /** Who buzzed for the song being placed. */
  buzzer: number | null;
  /** How each song placed so far came onto the timeline, in the order they were played. */
  outcomes: PlacementOutcome[];
  /** Each player's points from this round, penalties included. */
  scores: number[];
};

export type TimelineAction =
  | { type: "buzz"; player: number }
  /**
   * The buzzer's choice: before the song at `gap` of the timeline (after the last one if it is
   * the timeline's length); null if their time ran out.
   */
  | { type: "place"; gap: number | null }
  /** Nobody buzzed for the song `uri`: it played to its end, or was skipped. */
  | { type: "giveUp"; uri: string }
  | { type: "next" };

/** A timeline that starts with the first of `songs`; the others are placed in their order. */
export function newTimeline(songs: readonly Round[], playerCount: number): Timeline {
  const [first, ...waiting] = songs;
  return {
    phase: waiting.length === 0 ? "done" : "listening",
    placed: [first],
    waiting,
    placementCount: waiting.length,
    buzzer: null,
    outcomes: [],
    scores: Array.from({ length: playerCount }, () => 0),
  };
}

/** What placing the song that waits next is worth. */
export function currentWorth(timeline: Timeline) {
  return placementPoints(
    timeline.placementCount - timeline.waiting.length,
    timeline.placementCount
  );
}

/**
 * Whether a song of `year` belongs at `gap` of the timeline. Beside a song of the same year,
 * either side is right.
 */
export function fitsAt(placed: readonly Round[], year: number, gap: number) {
  const before = placed[gap - 1];
  const after = placed[gap];
  return (
    (before === undefined || before.year! <= year) && (after === undefined || year <= after.year!)
  );
}

function withSong(placed: readonly Round[], song: Round) {
  // Array.sort keeps the order of songs of the same year.
  return [...placed, song].sort((a, b) => a.year! - b.year!);
}

/** The timeline with the waiting song on it, placed by `player` (nobody: null), right or not. */
function settled(timeline: Timeline, player: number | null, right: boolean): Timeline {
  const [song, ...waiting] = timeline.waiting;
  const worth = currentWorth(timeline);
  const points = player === null ? 0 : right ? worth : -worth;
  return {
    ...timeline,
    phase: "placed",
    placed: withSong(timeline.placed, song),
    waiting,
    outcomes: [...timeline.outcomes, { song, player, right, points }],
    scores: timeline.scores.map((score, i) => (i === player ? score + points : score)),
  };
}

/** The timeline after `action`; unchanged if the action doesn't fit the phase. */
export function timelineReducer(timeline: Timeline, action: TimelineAction): Timeline {
  switch (action.type) {
    case "buzz":
      return timeline.phase === "listening"
        ? { ...timeline, phase: "placing", buzzer: action.player }
        : timeline;
    case "place": {
      if (timeline.phase !== "placing") {
        return timeline;
      }
      const right =
        action.gap !== null && fitsAt(timeline.placed, timeline.waiting[0].year!, action.gap);
      return settled(timeline, timeline.buzzer, right);
    }
    case "giveUp":
      return timeline.phase === "listening" && timeline.waiting[0].track.uri === action.uri
        ? settled(timeline, null, false)
        : timeline;
    case "next":
      if (timeline.phase !== "placed") {
        return timeline;
      }
      return {
        ...timeline,
        phase: timeline.waiting.length === 0 ? "done" : "listening",
        buzzer: null,
      };
  }
}
