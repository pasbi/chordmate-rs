import { describe, it, expect } from "vitest";
import type { Round } from "./game";
import {
  currentWorth,
  fitsAt,
  newTimeline,
  placementPoints,
  type Timeline,
  type TimelineAction,
  timelineReducer,
} from "./timeline";

function song(title: string, year: number): Round {
  return {
    track: {
      uri: `spotify:track:${title}`,
      title,
      artists: ["Someone"],
      album: "",
      onProperAlbum: true,
      albumYear: year,
      coverUrl: null,
      durationMs: 200000,
      isrc: null,
    },
    year,
    snippetStartMs: 60000,
    titleOptions: [],
    artistOptions: [],
  };
}

const SONGS = [song("c", 1980), song("a", 1970), song("e", 1990), song("b", 1975), song("d", 1985)];

function play(actions: TimelineAction[], from: Timeline = newTimeline(SONGS, 2)) {
  return actions.reduce(timelineReducer, from);
}

function titles(timeline: Timeline) {
  return timeline.placed.map((placed) => placed.track.title);
}

describe("placementPoints", () => {
  it("rises with each placement and sums to the category's points", () => {
    expect([0, 1, 2, 3].map((index) => placementPoints(index, 4))).toEqual([1, 2, 3, 4]);
    const ofThree = [0, 1, 2].map((index) => placementPoints(index, 3));
    expect(ofThree.reduce((sum, points) => sum + points)).toBe(10);
    expect(ofThree).toEqual([...ofThree].sort((a, b) => a - b));
  });
});

describe("fitsAt", () => {
  const placed = [song("a", 1970), song("c", 1980)];

  it("accepts the gap between the songs before and after", () => {
    expect(fitsAt(placed, 1975, 1)).toBe(true);
    expect(fitsAt(placed, 1975, 0)).toBe(false);
    expect(fitsAt(placed, 1975, 2)).toBe(false);
    expect(fitsAt(placed, 1960, 0)).toBe(true);
    expect(fitsAt(placed, 1999, 2)).toBe(true);
  });

  it("accepts either side of a song of the same year", () => {
    expect(fitsAt(placed, 1980, 1)).toBe(true);
    expect(fitsAt(placed, 1980, 2)).toBe(true);
    expect(fitsAt(placed, 1980, 0)).toBe(false);
  });
});

describe("timelineReducer", () => {
  it("starts with one song and plays the next", () => {
    const start = newTimeline(SONGS, 2);
    expect(start.phase).toBe("listening");
    expect(titles(start)).toEqual(["c"]);
    expect(currentWorth(start)).toBe(1);
  });

  it("gives the buzzer the placement's points for the right place", () => {
    const state = play([
      { type: "buzz", player: 1 },
      { type: "place", gap: 0 },
    ]);
    expect(state.phase).toBe("placed");
    expect(titles(state)).toEqual(["a", "c"]);
    expect(state.scores).toEqual([0, 1]);
    expect(state.outcomes.at(-1)).toMatchObject({ player: 1, right: true, points: 1 });
  });

  it("takes as much for a wrong place, and puts the song where it belongs", () => {
    const state = play([
      { type: "buzz", player: 0 },
      { type: "place", gap: 0 },
      { type: "next" },
      { type: "buzz", player: 0 },
      { type: "place", gap: 0 },
    ]);
    expect(titles(state)).toEqual(["a", "c", "e"]);
    expect(state.scores).toEqual([1 - 2, 0]);
    expect(state.outcomes.at(-1)).toMatchObject({ player: 0, right: false, points: -2 });
  });

  it("counts running out of time as a wrong place", () => {
    const state = play([
      { type: "buzz", player: 1 },
      { type: "place", gap: null },
    ]);
    expect(state.scores).toEqual([0, -1]);
    expect(titles(state)).toEqual(["a", "c"]);
  });

  it("places a song nobody buzzed for, for nothing", () => {
    const state = play([{ type: "giveUp", uri: SONGS[1].track.uri }]);
    expect(state.phase).toBe("placed");
    expect(titles(state)).toEqual(["a", "c"]);
    expect(state.scores).toEqual([0, 0]);
    expect(state.outcomes.at(-1)).toMatchObject({ player: null, points: 0 });
  });

  it("ignores the end of a song that is no longer the one playing", () => {
    const state = play([{ type: "giveUp", uri: SONGS[0].track.uri }]);
    expect(state.phase).toBe("listening");
  });

  it("ignores a buzz while someone places, and a second one", () => {
    const state = play([
      { type: "buzz", player: 0 },
      { type: "buzz", player: 1 },
    ]);
    expect(state.buzzer).toBe(0);
  });

  it("is done once every song is on the timeline, worth ten points in all", () => {
    const state = play([
      { type: "buzz", player: 0 },
      { type: "place", gap: 0 },
      { type: "next" },
      { type: "buzz", player: 0 },
      { type: "place", gap: 2 },
      { type: "next" },
      { type: "buzz", player: 0 },
      { type: "place", gap: 1 },
      { type: "next" },
      { type: "buzz", player: 0 },
      { type: "place", gap: 3 },
      { type: "next" },
    ]);
    expect(state.phase).toBe("done");
    expect(titles(state)).toEqual(["a", "b", "c", "d", "e"]);
    expect(state.scores).toEqual([10, 0]);
    expect(state.outcomes.map((outcome) => outcome.points)).toEqual([1, 2, 3, 4]);
  });
});
