/**
 * The rules of the buzzer mode. A song plays; whoever buzzes first answers its title. Right:
 * points, more the earlier the buzz. Wrong: a penalty, and the others go on listening. Then
 * every player guesses the artist and the year.
 */
import { artistLabel, isAsked, type Round } from "./game";

/** How long the player who buzzed has to choose a title. */
export const ANSWER_TIME_MS = 7000;
/** A title buzzed at the very start of the song, falling to MIN_TITLE_POINTS at its end. */
export const MAX_TITLE_POINTS = 10;
export const MIN_TITLE_POINTS = 5;
export const WRONG_TITLE_POINTS = -5;
export const ARTIST_BONUS = 5;
/** Bonus for the year by how many years off the guess is; further off, none. */
const YEAR_BONUS = [5, 4, 2, 1, 1, 1];
/** With less than this left of the song after a wrong answer, it isn't resumed. */
const MIN_REMAINING_MS = 2000;

/** The points for the right title after hearing `listenedMs` of at most `listenMs`. */
export function titlePoints(listenedMs: number, listenMs: number) {
  const heard = Math.min(Math.max(listenedMs / listenMs, 0), 1);
  return Math.round(MAX_TITLE_POINTS - (MAX_TITLE_POINTS - MIN_TITLE_POINTS) * heard);
}

export function yearBonus(guess: number, actual: number) {
  return YEAR_BONUS[Math.abs(guess - actual)] ?? 0;
}

/** Points as won or lost: "+8", "−5", "0". */
export function signed(points: number) {
  return points > 0 ? `+${points}` : points < 0 ? `−${-points}` : "0";
}

/**
 * Who gives their bonus answer when. Those after can see the answers before, so the last place
 * is an advantage. `rotate`: the first place moves on by one with each song, and the others
 * follow in seating order. `winnerLast`: the same, but whoever named the title goes last.
 * `trailingLast`: by points, the leader first and the player with the fewest last.
 */
export const BONUS_RULES = ["rotate", "winnerLast", "trailingLast"] as const;
export type BonusRule = (typeof BONUS_RULES)[number];

function rotation(playerCount: number, roundIndex: number) {
  return Array.from({ length: playerCount }, (_, i) => (roundIndex + i) % playerCount);
}

/**
 * The order of the bonus answers of song number `roundIndex`. `points` are the players' points
 * so far, this song's buzzing included; equal points keep the rotation's order.
 */
export function bonusOrderFor(
  rule: BonusRule,
  roundIndex: number,
  titleWinner: number | null,
  points: readonly number[]
) {
  const rotated = rotation(points.length, roundIndex);
  switch (rule) {
    case "rotate":
      return rotated;
    case "winnerLast":
      return titleWinner === null
        ? rotated
        : [...rotated.filter((player) => player !== titleWinner), titleWinner];
    case "trailingLast":
      // Array.sort keeps the order of equal elements.
      return [...rotated].sort((a, b) => points[b] - points[a]);
  }
}

/** A player's guess of artist and year; null where nothing was asked or chosen. */
export type BonusAnswer = { artist: string | null; year: number | null };

export type BuzzerPhase =
  /** Before the song: everyone gets ready at their buzzer. */
  | "ready"
  /** The song plays; anyone not locked out may buzz. */
  | "listening"
  /** The player who buzzed chooses a title. */
  | "answering"
  /** They chose wrong or ran out of time; the others get ready to listen on. */
  | "wrong"
  /** One player after the other guesses artist and year. */
  | "bonus"
  /** All answers are in; the song's year is being made sure of. */
  | "scoring"
  | "reveal";

/** One song of a buzzer game as it is played. Players are numbered from 0. */
export type BuzzerRound = {
  phase: BuzzerPhase;
  playerCount: number;
  /** Which song of the game this is, counted from 0. */
  roundIndex: number;
  bonusRule: BonusRule;
  /** The players' points before this song. */
  totals: number[];
  correctTitle: string;
  /** How much of the song is played at most. */
  listenMs: number;
  /** Whether artist or year is asked after the title. */
  hasBonus: boolean;
  /** How much of the song had been played at the last buzz. */
  listenedMs: number;
  /** Who buzzed; null until someone does. */
  buzzer: number | null;
  /** Who answered wrong, and may not buzz again for this song. */
  lockedOut: number[];
  /** Titles chosen wrongly, no longer on offer. */
  struckTitles: string[];
  titleWinner: number | null;
  /** Each player's points from buzzing, penalties included. */
  titleScores: number[];
  /** The order in which the players give their bonus answers, settled once the title is. */
  bonusOrder: number[];
  /** The bonus answers given so far, in that order. */
  bonusAnswers: BonusAnswer[];
};

export type BuzzerAction =
  | { type: "start" }
  | { type: "buzz"; player: number; listenedMs: number }
  /** The buzzer's choice; null if their time ran out. */
  | { type: "answer"; title: string | null }
  /** After a wrong answer: on with the song, or with the bonus if nothing is left to hear. */
  | { type: "resume" }
  /** The song was played to its end without the right title. */
  | { type: "timeUp" }
  | { type: "bonus"; answer: BonusAnswer }
  | { type: "reveal" };

/**
 * How many players sit at the tablet's near edge: the first half, and the one more of an odd
 * number. The others sit opposite, and see the screen the other way up.
 */
export function nearSideCount(playerCount: number) {
  return Math.ceil(playerCount / 2);
}

/** Whether what is shown to this player alone has to be turned around for them. */
export function sitsOpposite(player: number, playerCount: number) {
  return player >= nearSideCount(playerCount);
}

export function hasBonus(round: Round) {
  return isAsked(round.artistOptions) || round.year !== null;
}

/** The start of song number `roundIndex`, for players with the given points so far. */
export function newBuzzerRound(
  round: Round,
  roundIndex: number,
  listenMs: number,
  bonusRule: BonusRule,
  totals: readonly number[]
): BuzzerRound {
  const playerCount = totals.length;
  return {
    phase: "ready",
    playerCount,
    roundIndex,
    bonusRule,
    totals: [...totals],
    correctTitle: round.track.title,
    listenMs,
    hasBonus: hasBonus(round),
    listenedMs: 0,
    buzzer: null,
    lockedOut: [],
    struckTitles: [],
    titleWinner: null,
    titleScores: Array.from({ length: playerCount }, () => 0),
    bonusOrder: rotation(playerCount, roundIndex),
    bonusAnswers: [],
  };
}

/** Whether the song goes on after a wrong answer: someone may still buzz, and there is song left. */
export function canResume(state: BuzzerRound) {
  return (
    state.lockedOut.length < state.playerCount &&
    state.listenMs - state.listenedMs >= MIN_REMAINING_MS
  );
}

/** Whose turn it is to give their bonus answer. */
export function bonusPlayer(state: BuzzerRound) {
  return state.bonusOrder[state.bonusAnswers.length];
}

function afterTitle(state: BuzzerRound): BuzzerRound {
  const points = state.totals.map((total, player) => total + state.titleScores[player]);
  return {
    ...state,
    phase: state.hasBonus ? "bonus" : "scoring",
    bonusOrder: bonusOrderFor(state.bonusRule, state.roundIndex, state.titleWinner, points),
  };
}

function withTitleScore(state: BuzzerRound, player: number, points: number) {
  return state.titleScores.map((score, i) => (i === player ? score + points : score));
}

function answered(state: BuzzerRound, title: string | null): BuzzerRound {
  const player = state.buzzer!;
  if (title === state.correctTitle) {
    const points = titlePoints(state.listenedMs, state.listenMs);
    return afterTitle({
      ...state,
      titleWinner: player,
      titleScores: withTitleScore(state, player, points),
    });
  }
  return {
    ...state,
    phase: "wrong",
    lockedOut: [...state.lockedOut, player],
    struckTitles: title === null ? state.struckTitles : [...state.struckTitles, title],
    titleScores: withTitleScore(state, player, WRONG_TITLE_POINTS),
  };
}

/** The round after `action`; unchanged if the action doesn't fit the phase (e.g. a late buzz). */
export function buzzerReducer(state: BuzzerRound, action: BuzzerAction): BuzzerRound {
  switch (action.type) {
    case "start":
      return state.phase === "ready" ? { ...state, phase: "listening" } : state;
    case "buzz":
      if (state.phase !== "listening" || state.lockedOut.includes(action.player)) {
        return state;
      }
      return { ...state, phase: "answering", buzzer: action.player, listenedMs: action.listenedMs };
    case "answer":
      return state.phase === "answering" ? answered(state, action.title) : state;
    case "resume":
      if (state.phase !== "wrong") {
        return state;
      }
      return canResume(state) ? { ...state, phase: "listening" } : afterTitle(state);
    case "timeUp":
      return state.phase === "listening" ? afterTitle(state) : state;
    case "bonus": {
      if (state.phase !== "bonus") {
        return state;
      }
      const bonusAnswers = [...state.bonusAnswers, action.answer];
      const allIn = bonusAnswers.length === state.playerCount;
      return { ...state, bonusAnswers, phase: allIn ? "scoring" : "bonus" };
    }
    case "reveal":
      return state.phase === "scoring" ? { ...state, phase: "reveal" } : state;
  }
}

/** A player's points for one song; artist and year are null where they weren't asked. */
export type BuzzerScore = {
  title: number;
  artist: number | null;
  year: number | null;
  answer: BonusAnswer | null;
  total: number;
};

/** Every player's points for the song, once its year is settled (`round.year`). */
export function buzzerScores(state: BuzzerRound, round: Round): BuzzerScore[] {
  return state.titleScores.map((title, player) => {
    const answer = state.bonusAnswers[state.bonusOrder.indexOf(player)] ?? null;
    const artist = !isAsked(round.artistOptions)
      ? null
      : answer?.artist === artistLabel(round.track)
        ? ARTIST_BONUS
        : 0;
    const year =
      round.year === null
        ? null
        : answer === null || answer.year === null
          ? 0
          : yearBonus(answer.year, round.year);
    return { title, artist, year, answer, total: title + (artist ?? 0) + (year ?? 0) };
  });
}
