import { describe, it, expect } from "vitest";
import { scorersOf, winnersOf } from "./players";

describe("winnersOf", () => {
  it("names the player with the most points", () => {
    expect(winnersOf([3, 12, 7])).toEqual([1]);
  });

  it("names all who are level at the top", () => {
    expect(winnersOf([12, -5, 12])).toEqual([0, 2]);
  });

  it("names nobody without players", () => {
    expect(winnersOf([])).toEqual([]);
  });
});

describe("scorersOf", () => {
  it("names who made the most points with a question", () => {
    expect(scorersOf([0, 8, 3])).toEqual([1]);
    expect(scorersOf([5, -5, 5])).toEqual([0, 2]);
  });

  it("names nobody if nobody made any", () => {
    expect(scorersOf([0, 0])).toEqual([]);
    expect(scorersOf([-5, 0])).toEqual([]);
  });
});
