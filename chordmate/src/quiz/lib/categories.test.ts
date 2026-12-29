import { describe, it, expect } from "vitest";
import {
  albumLabel,
  availableCategories,
  CATEGORIES,
  choiceParts,
  coverPoints,
  moved,
  needsYears,
  planCategoryGame,
  plannedTracks,
  roundsOf,
  SORT_SIZE,
  roundLabel,
  sortPoints,
  withPlayableRound,
  wrongPairs,
} from "./categories";
import type { QuizTrack, Random } from "./game";

function seededRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function track(number: number, changes: Partial<QuizTrack> = {}): QuizTrack {
  return {
    uri: `spotify:track:${number}`,
    title: `Song ${number}`,
    artists: [`Artist ${number}`],
    album: `Album ${number}`,
    onProperAlbum: true,
    albumYear: 1970 + number,
    coverUrl: `https://example.org/${number}.jpg`,
    durationMs: 200000,
    isrc: null,
    ...changes,
  };
}

const PLAYLIST = Array.from({ length: 12 }, (_, number) => track(number));

describe("coverPoints", () => {
  it("gives more the less of the cover was to be seen", () => {
    expect(coverPoints(0)).toBe(10);
    expect(coverPoints(10000)).toBe(7);
    expect(coverPoints(20000)).toBe(4);
    expect(coverPoints(60000)).toBe(4);
  });
});

describe("sortPoints", () => {
  it("gives the share of pairs that stand the right way round", () => {
    expect(sortPoints([1970, 1980, 1990, 2000])).toBe(10);
    expect(sortPoints([1980, 1970, 1990, 2000])).toBe(8);
    expect(sortPoints([2000, 1990, 1980, 1970])).toBe(0);
  });

  it("accepts songs of the same year either way round", () => {
    expect(sortPoints([1970, 1980, 1980, 1990])).toBe(10);
  });
});

describe("moved", () => {
  it("moves one element and keeps the others in order", () => {
    expect(moved(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moved(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(moved(["a", "b", "c", "d"], 1, 1)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("availableCategories", () => {
  it("offers all of them for a varied playlist", () => {
    expect(availableCategories(PLAYLIST, CATEGORIES)).toEqual([
      "title",
      "artist",
      "year",
      "shortest",
      "sort",
      "cover",
    ]);
  });

  it("leaves out what the songs don't allow", () => {
    const sameArtistAndYear = PLAYLIST.map((song) => ({
      ...song,
      artists: ["One Artist"],
      albumYear: 1985,
    }));
    expect(availableCategories(sameArtistAndYear, CATEGORIES)).toEqual([
      "title",
      "year",
      "shortest",
      "cover",
    ]);

    const compilations = PLAYLIST.map((song) => ({ ...song, onProperAlbum: false }));
    expect(availableCategories(compilations, CATEGORIES)).not.toContain("cover");
  });
});

describe("planCategoryGame", () => {
  const plan = planCategoryGame(PLAYLIST, 40, 20000, 1000, CATEGORIES, seededRandom(5));

  it("plans the rounds asked for, never the same category twice in a row", () => {
    expect(plan).toHaveLength(40);
    plan.slice(1).forEach((round, i) => expect(round.category).not.toBe(plan[i].category));
  });

  it("sorts songs of different years", () => {
    const sorting = plan.filter((round) => round.category === "sort");
    expect(sorting.length).toBeGreaterThan(0);
    for (const round of sorting) {
      const years = roundsOf(round).map((song) => song.year);
      expect(years).toHaveLength(SORT_SIZE);
      expect(new Set(years).size).toBe(SORT_SIZE);
    }
  });

  it("asks for a cover's album among other albums", () => {
    const covers = plan.filter((round) => round.category === "cover");
    expect(covers.length).toBeGreaterThan(0);
    for (const round of covers) {
      expect(round.albumOptions).toHaveLength(4);
      expect(round.albumOptions).toContain(albumLabel(round.round.track));
    }
  });

  it("uses every song before one comes up again", () => {
    const short = planCategoryGame(PLAYLIST, 6, 20000, 1000, CATEGORIES, seededRandom(9));
    const uris = plannedTracks(short).map((song) => song.uri);
    expect(new Set(uris).size).toBe(uris.length);
  });

  it("asks no song twice in a category before all of its songs were asked there", () => {
    const long = planCategoryGame(PLAYLIST, 80, 20000, 1000, CATEGORIES, seededRandom(4));
    for (const category of ["title", "artist", "year", "shortest", "cover"]) {
      const uris = long
        .filter((round) => round.category === category)
        .flatMap(roundsOf)
        .map((song) => song.track.uri)
        .slice(0, PLAYLIST.length);
      expect(new Set(uris).size).toBe(uris.length);
    }
  });

  it("brings songs up equally often over a long game", () => {
    const long = planCategoryGame(PLAYLIST, 80, 20000, 1000, CATEGORIES, seededRandom(4));
    const counts = new Map<string, number>();
    for (const song of plannedTracks(long)) {
      counts.set(song.uri, (counts.get(song.uri) ?? 0) + 1);
    }
    const times = [...counts.values()];
    expect(Math.max(...times) - Math.min(...times)).toBeLessThanOrEqual(2);
  });

  it("shows covers only of songs that have one, again once those are used up", () => {
    const fewCovers = PLAYLIST.map((song, i) => ({
      ...song,
      coverUrl: i < 4 ? song.coverUrl : null,
    }));
    const covers = planCategoryGame(fewCovers, 60, 20000, 1000, CATEGORIES, seededRandom(2)).filter(
      (round) => round.category === "cover"
    );
    expect(covers.length).toBeGreaterThan(4);
    covers.forEach((round) => expect(round.round.track.coverUrl).not.toBeNull());
  });
});

describe("the order of a game's year lookups and rounds", () => {
  const plan = planCategoryGame(PLAYLIST, 20, 20000, 1000, CATEGORIES, seededRandom(5));
  const categories = (rounds: typeof plan) => rounds.map((round) => round.category);

  it("looks up the songs of rounds scored by years first", () => {
    const scored = plan.filter(needsYears).flatMap(roundsOf);
    const first = plannedTracks(plan).slice(0, scored.length);
    expect(first.map((song) => song.uri)).toEqual(scored.map((round) => round.track.uri));
    expect(plannedTracks(plan)).toHaveLength(plan.flatMap(roundsOf).length);
  });

  it("leaves the plan alone once all years are known", () => {
    expect(withPlayableRound(plan, 0, () => true)).toEqual(plan);
  });

  it("holds back a round scored by years until they are known", () => {
    const index = plan.findIndex(needsYears);
    const held = withPlayableRound(plan, index, () => false);
    expect(needsYears(held[index])).toBe(false);
    // The same rounds, in another order.
    expect(categories(held).sort()).toEqual(categories(plan).sort());
    expect(held.slice(0, index)).toEqual(plan.slice(0, index));
  });

  it("plays a round scored by years if nothing else is left", () => {
    const onlyYears = plan.filter(needsYears);
    expect(withPlayableRound(onlyYears, 0, () => false)).toEqual(onlyYears);
  });
});

describe("a game with chosen categories", () => {
  it("puts only those on the wheel, in the usual order", () => {
    expect(availableCategories(PLAYLIST, ["sort", "artist"])).toEqual(["artist", "sort"]);
  });

  it("asks nothing else, even the same thing every time", () => {
    const plan = planCategoryGame(PLAYLIST, 8, 20000, 1000, ["sort"], seededRandom(3));
    expect(new Set(plan.map((round) => round.category))).toEqual(new Set(["sort"]));
  });

  it("asks for the title if the playlist can fill none of them", () => {
    expect(availableCategories([], ["sort"])).toEqual(["title"]);
  });
});

describe("roundLabel", () => {
  it("counts a round per go of every player", () => {
    expect(roundLabel(0, 40, 2)).toBe("Runde 1 von 20");
    expect(roundLabel(1, 40, 2)).toBe("Runde 1 von 20");
    expect(roundLabel(2, 40, 2)).toBe("Runde 2 von 20");
    expect(roundLabel(39, 40, 2)).toBe("Runde 20 von 20");
    expect(roundLabel(4, 5, 1)).toBe("Runde 5 von 5");
  });
});

describe("wrongPairs", () => {
  it("finds none in a right order, songs of the same year included", () => {
    expect(wrongPairs([1970, 1985, 1985, 1999])).toEqual([]);
  });

  it("names the upper and the lower place of each pair the wrong way round", () => {
    expect(wrongPairs([1970, 1999, 1985])).toEqual([{ upper: 1, lower: 2 }]);
    expect(wrongPairs([1999, 1985, 1970])).toHaveLength(3);
  });

  it("agrees with the points", () => {
    // One of six pairs is wrong: five sixths of ten points, rounded.
    expect(wrongPairs([1970, 1999, 1985, 2005])).toHaveLength(1);
    expect(sortPoints([1970, 1999, 1985, 2005])).toBe(8);
  });
});

describe("choiceParts", () => {
  it("takes a choice without a detail whole", () => {
    expect(choiceParts("Africa")).toEqual({ main: "Africa", detail: null });
  });
  it("splits an album from its artist at the last separator", () => {
    expect(choiceParts("A · B · Toto")).toEqual({ main: "A · B", detail: "Toto" });
  });
});
