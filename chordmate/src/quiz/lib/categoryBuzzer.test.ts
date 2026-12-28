import { describe, it, expect } from "vitest";
import {
  anyoneLeft,
  closestGuessScores,
  newRace,
  type RaceAction,
  raceReducer,
  WRONG_ANSWER_POINTS,
} from "./categoryBuzzer";

function run(actions: RaceAction[], playerCount = 3) {
  return actions.reduce(raceReducer, newRace(playerCount));
}

const buzz = (player: number, worth = 8): RaceAction => ({
  type: "buzz",
  player,
  worth,
  elapsedMs: 4000,
});
const right: RaceAction = { type: "answer", right: true, struck: null };
const wrong = (struck: string | null): RaceAction => ({ type: "answer", right: false, struck });

describe("raceReducer", () => {
  it("gives the first to buzz what the answer was worth then", () => {
    const race = run([buzz(1, 8), right]);
    expect(race.phase).toBe("scoring");
    expect(race.winner).toBe(1);
    expect(race.scores).toEqual([0, 8, 0]);
  });

  it("ignores a buzz while someone answers", () => {
    const race = run([buzz(1), buzz(2)]);
    expect(race.buzzer).toBe(1);
  });

  it("takes points for a wrong answer, locks the player out and strikes the answer", () => {
    const race = run([buzz(0), wrong("Heroes")]);
    expect(race.phase).toBe("wrong");
    expect(race.scores).toEqual([WRONG_ANSWER_POINTS, 0, 0]);
    expect(race.lockedOut).toEqual([0]);
    expect(race.struck).toEqual(["Heroes"]);
  });

  it("lets the others race on, but not the one locked out", () => {
    const race = run([buzz(0), wrong(null), { type: "resume" }, buzz(0), buzz(2, 6), right]);
    expect(race.winner).toBe(2);
    expect(race.scores).toEqual([WRONG_ANSWER_POINTS, 0, 6]);
  });

  it("ends the round once everyone is out", () => {
    const race = run([buzz(0), wrong(null), { type: "resume" }, buzz(1), wrong(null)], 2);
    expect(anyoneLeft(race)).toBe(false);
    expect(raceReducer(race, { type: "resume" }).phase).toBe("scoring");
  });

  it("can be skipped while racing, with nobody winning", () => {
    const race = run([{ type: "giveUp" }, { type: "reveal" }]);
    expect(race.phase).toBe("reveal");
    expect(race.winner).toBeNull();
    expect(race.scores).toEqual([0, 0, 0]);
  });

  it("can't be skipped while someone answers", () => {
    expect(run([buzz(1), { type: "giveUp" }]).phase).toBe("answering");
  });
});

describe("closestGuessScores", () => {
  it("gives the points to the nearest guess", () => {
    expect(closestGuessScores([1990, 1984, 1970], 1985)).toEqual([0, 10, 0]);
  });

  it("gives them to every guess that is just as near", () => {
    expect(closestGuessScores([1983, 1987, 1999], 1985)).toEqual([10, 10, 0]);
  });
});
