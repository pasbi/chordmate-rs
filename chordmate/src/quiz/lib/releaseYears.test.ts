import { describe, it, expect, vi } from "vitest";
import type { QuizTrack } from "./game";
import { lookUpYearsAhead, withTimeout } from "./releaseYears";

function track(title: string): QuizTrack {
  return {
    uri: `spotify:track:${title}`,
    title,
    artists: ["Artist"],
    album: "Album",
    onProperAlbum: true,
    albumYear: 2013,
    coverUrl: null,
    durationMs: 200000,
    isrc: "GBAAA8500001",
  };
}

describe("lookUpYearsAhead", () => {
  it("looks up one song after the other, in order", async () => {
    const started: string[] = [];
    const lookups = lookUpYearsAhead([track("a"), track("b")], async (asked) => {
      started.push(asked.title);
      return asked.title === "a" ? 1985 : null;
    });
    expect(started).toEqual([]);
    expect(await lookups.yearOf(track("a"))).toBe(1985);
    expect(await lookups.yearOf(track("b"))).toBeNull();
    expect(started).toEqual(["a", "b"]);
  });

  it("looks up a song at once when its year is asked for before its turn", async () => {
    const started: string[] = [];
    let finishFirst: (year: number) => void = () => {};
    const first = new Promise<number>((resolve) => (finishFirst = resolve));
    const lookups = lookUpYearsAhead([track("a"), track("b"), track("c")], (asked) => {
      started.push(asked.title);
      return asked.title === "a" ? first : Promise.resolve(1990);
    });
    // "a" is still being looked up, and "b" would be next.
    expect(await lookups.yearOf(track("c"))).toBe(1990);
    expect(started).toEqual(["a", "c"]);
    finishFirst(1985);
    expect(await lookups.yearOf(track("b"))).toBe(1990);
    // "c" isn't looked up again when its turn comes.
    expect(started).toEqual(["a", "c", "b"]);
  });

  it("goes on after a failed lookup, which counts as unknown", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const lookups = lookUpYearsAhead([track("a"), track("b")], async (asked) => {
      if (asked.title === "a") {
        throw new Error("busy");
      }
      return 1990;
    });
    expect(await lookups.yearOf(track("a"))).toBeNull();
    expect(await lookups.yearOf(track("b"))).toBe(1990);
  });

  it("skips what hasn't started when stopped", async () => {
    const fetchYear = vi.fn(async () => 1985);
    const lookups = lookUpYearsAhead([track("a"), track("b")], fetchYear);
    lookups.stop();
    expect(await lookups.yearOf(track("b"))).toBeNull();
    expect(fetchYear).not.toHaveBeenCalled();
  });

  it("tells whether a song's lookup is over", async () => {
    let finish: (year: number) => void = () => {};
    const lookups = lookUpYearsAhead(
      [track("a")],
      () => new Promise<number>((resolve) => (finish = resolve))
    );

    expect(lookups.isKnown(track("a"))).toBe(false);
    // The lookup starts a moment after it was asked for.
    await Promise.resolve();
    finish(1985);
    await lookups.yearOf(track("a"));
    expect(lookups.isKnown(track("a"))).toBe(true);
    // Nothing is being looked up for a song it wasn't given.
    expect(lookups.isKnown(track("b"))).toBe(true);
  });

  it("knows nothing about songs it wasn't given", async () => {
    expect(await lookUpYearsAhead([], async () => 1985).yearOf(track("a"))).toBeNull();
  });
});

describe("withTimeout", () => {
  it("falls back when the value takes too long", async () => {
    vi.useFakeTimers();
    const never = new Promise<number>(() => {});
    const result = withTimeout(never, 1000, -1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toBe(-1);
    vi.useRealTimers();
  });

  it("returns a value that arrives in time", async () => {
    expect(await withTimeout(Promise.resolve(1985), 1000, -1)).toBe(1985);
  });
});
