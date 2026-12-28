/**
 * Categories played with buzzers (see lib/categories.ts for the categories). All but the year
 * are a race: something unfolds, and whoever buzzes first answers. Right: the points it was
 * worth at the buzz. Wrong: a penalty, the player is out for the round, and the others go on.
 * The year has no buzz: everyone guesses, and the nearest guess wins.
 */
import { CATEGORY_POINTS } from "./categories";

/** How long the player who buzzed has to put the songs in order; other answers are a tap. */
export const SORT_ANSWER_TIME_MS = 30000;
export const WRONG_ANSWER_POINTS = -5;

export type RacePhase =
  /** Anyone not locked out may buzz. */
  | "racing"
  /** The player who buzzed answers. */
  | "answering"
  /** They answered wrong or ran out of time. */
  | "wrong"
  /** The round is decided; the songs' years are being made sure of. */
  | "scoring"
  | "reveal";

/** One race as it is run. Players are numbered from 0. */
export type Race = {
  phase: RacePhase;
  playerCount: number;
  /** Who buzzed last; null until someone does. */
  buzzer: number | null;
  /** What the right answer was worth at that buzz. */
  worth: number;
  /** How far the round had run at that buzz (song heard, or cover sharpened). */
  elapsedMs: number;
  /** Who answered wrong, and may not buzz again in this round. */
  lockedOut: number[];
  /** Answers chosen wrongly, no longer on offer. */
  struck: string[];
  winner: number | null;
  /** Each player's points from this round, penalties included. */
  scores: number[];
};

export type RaceAction =
  | { type: "buzz"; player: number; worth: number; elapsedMs: number }
  /** The buzzer's answer; `struck` is a wrong choice to take off the offer, if it was one. */
  | { type: "answer"; right: boolean; struck: string | null }
  /** After a wrong answer: on with the race, if anyone is left to buzz. */
  | { type: "resume" }
  /** Nobody answers anymore: skipped, or there is nothing left to hear. */
  | { type: "giveUp" }
  | { type: "reveal" };

export function newRace(playerCount: number): Race {
  return {
    phase: "racing",
    playerCount,
    buzzer: null,
    worth: 0,
    elapsedMs: 0,
    lockedOut: [],
    struck: [],
    winner: null,
    scores: Array.from({ length: playerCount }, () => 0),
  };
}

/** Whether anyone may still buzz. */
export function anyoneLeft(race: Race) {
  return race.lockedOut.length < race.playerCount;
}

function withScore(race: Race, player: number, points: number) {
  return race.scores.map((score, i) => (i === player ? score + points : score));
}

function answered(race: Race, right: boolean, struck: string | null): Race {
  const player = race.buzzer!;
  if (right) {
    return {
      ...race,
      phase: "scoring",
      winner: player,
      scores: withScore(race, player, race.worth),
    };
  }
  return {
    ...race,
    phase: "wrong",
    lockedOut: [...race.lockedOut, player],
    struck: struck === null ? race.struck : [...race.struck, struck],
    scores: withScore(race, player, WRONG_ANSWER_POINTS),
  };
}

/** The race after `action`; unchanged if the action doesn't fit the phase (e.g. a late buzz). */
export function raceReducer(race: Race, action: RaceAction): Race {
  switch (action.type) {
    case "buzz":
      if (race.phase !== "racing" || race.lockedOut.includes(action.player)) {
        return race;
      }
      return {
        ...race,
        phase: "answering",
        buzzer: action.player,
        worth: action.worth,
        elapsedMs: action.elapsedMs,
      };
    case "answer":
      return race.phase === "answering" ? answered(race, action.right, action.struck) : race;
    case "resume":
      if (race.phase !== "wrong") {
        return race;
      }
      return { ...race, phase: anyoneLeft(race) ? "racing" : "scoring" };
    case "giveUp":
      return race.phase === "racing" || race.phase === "wrong"
        ? { ...race, phase: "scoring" }
        : race;
    case "reveal":
      return race.phase === "scoring" ? { ...race, phase: "reveal" } : race;
  }
}

/**
 * Each player's points for their guess of the year: the nearest guess wins the round's points,
 * and so does every other guess just as near.
 */
export function closestGuessScores(guesses: readonly number[], year: number) {
  const nearest = Math.min(...guesses.map((guess) => Math.abs(guess - year)));
  return guesses.map((guess) => (Math.abs(guess - year) === nearest ? CATEGORY_POINTS : 0));
}
