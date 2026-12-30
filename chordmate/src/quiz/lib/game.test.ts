import { describe, it, expect } from "vitest";
import {
  buildRound,
  choiceOptions,
  type QuizTrack,
  type Random,
  shuffled,
  snippetStart,
  songYear,
} from "./game";

/** A repeatable stand-in for Math.random. */
function seededRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function track(title: string, artists: string[], albumYear: number | null = 1985): QuizTrack {
  return {
    uri: `spotify:track:${title}`,
    title,
    artists,
    album: "Album",
    onProperAlbum: true,
    albumYear,
    coverUrl: null,
    durationMs: 200000,
    isrc: null,
  };
}

const PLAYLIST = [
  track("Take on Me", ["a-ha"]),
  track("Africa", ["Toto"]),
  track("Rosanna", ["Toto"]),
  track("Under Pressure", ["Queen", "David Bowie"]),
  track("Heroes", ["David Bowie"]),
  track("Jump", ["Van Halen"]),
  track("Maniac", ["Michael Sembello"]),
];

describe("shuffled", () => {
  it("keeps every item and leaves the input alone", () => {
    const items = [1, 2, 3, 4, 5];
    expect(shuffled(items, seededRandom(1)).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("snippetStart", () => {
  it("starts between 20 % and 60 % of the song", () => {
    expect(snippetStart(200000, 15000, () => 0)).toBe(40000);
    expect(snippetStart(200000, 15000, () => 0.999999)).toBeCloseTo(120000, -2);
  });

  it("leaves room for the whole snippet in a short song", () => {
    expect(snippetStart(30000, 20000, () => 0.9)).toBe(8000);
    expect(snippetStart(10000, 20000, () => 0.9)).toBe(0);
  });
});

describe("choiceOptions", () => {
  it("offers the right answer among three different wrong ones", () => {
    const options = choiceOptions(
      "Africa",
      ["Jump", "jump", "Africa", "Heroes", "Maniac"],
      seededRandom(3)
    );
    expect(options).toHaveLength(4);
    expect(options).toContain("Africa");
    expect(new Set(options.map((option) => option.toLowerCase())).size).toBe(4);
  });

  it("offers fewer when there aren't enough candidates", () => {
    expect(choiceOptions("Africa", ["Africa", "Jump"], seededRandom(3)).sort()).toEqual([
      "Africa",
      "Jump",
    ]);
  });
});

describe("songYear", () => {
  it("takes the earlier of the looked-up year and the album's", () => {
    expect(songYear(track("Heroes", ["David Bowie"], 2017), 1977)).toBe(1977);
    expect(songYear(track("Heroes", ["David Bowie"], 1977), 2024)).toBe(1977);
    expect(songYear(track("Heroes", ["David Bowie"], 1977), null)).toBe(1977);
    expect(songYear(track("Heroes", ["David Bowie"], null), null)).toBeNull();
  });
});

describe("buildRound", () => {
  const bowie = PLAYLIST[4];
  const round = buildRound(bowie, PLAYLIST, 1977, 15000, seededRandom(7));

  it("never offers an artist of the song as a wrong answer", () => {
    expect(round.artistOptions).toContain("David Bowie");
    expect(round.artistOptions).not.toContain("Queen, David Bowie");
  });

  it("offers the song's title among those of other songs", () => {
    expect(round.titleOptions).toHaveLength(4);
    expect(round.titleOptions).toContain("Heroes");
  });
});
