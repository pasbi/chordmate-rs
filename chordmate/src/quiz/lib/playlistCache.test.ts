import { describe, it, expect, vi } from "vitest";
import type { QuizTrack } from "./game";
import { keepTracks, keptTracks, type SongStore } from "./playlistCache";

function memoryStore(): SongStore {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  };
}

function track(title: string): QuizTrack {
  return {
    uri: `spotify:track:${title}`,
    title,
    artists: ["Artist"],
    album: "Album",
    onProperAlbum: true,
    albumYear: 1985,
    coverUrl: null,
    durationMs: 200000,
    isrc: null,
  };
}

describe("the kept songs of playlists", () => {
  it("gives back a playlist's songs while it hasn't changed", () => {
    const store = memoryStore();
    keepTracks(store, "a", "snapshot 1", [track("one")]);
    expect(keptTracks(store, "a", "snapshot 1")).toEqual([track("one")]);
  });

  it("knows nothing of a changed or another playlist", () => {
    const store = memoryStore();
    keepTracks(store, "a", "snapshot 1", [track("one")]);
    expect(keptTracks(store, "a", "snapshot 2")).toBeNull();
    expect(keptTracks(store, "b", "snapshot 1")).toBeNull();
  });

  it("replaces a playlist's older state", () => {
    const store = memoryStore();
    keepTracks(store, "a", "snapshot 1", [track("one")]);
    keepTracks(store, "a", "snapshot 2", [track("two")]);
    expect(keptTracks(store, "a", "snapshot 1")).toBeNull();
    expect(keptTracks(store, "a", "snapshot 2")).toEqual([track("two")]);
  });

  it("keeps only the playlists played last", () => {
    const store = memoryStore();
    for (const id of ["a", "b", "c", "d"]) {
      keepTracks(store, id, "snapshot", [track(id)]);
    }
    expect(keptTracks(store, "a", "snapshot")).toBeNull();
    expect(keptTracks(store, "b", "snapshot")).toEqual([track("b")]);
    expect(keptTracks(store, "d", "snapshot")).toEqual([track("d")]);
  });

  it("does without a store that is broken or full", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const broken: SongStore = {
      getItem: () => "{not json",
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(keptTracks(broken, "a", "snapshot")).toBeNull();
    expect(() => keepTracks(broken, "a", "snapshot", [track("one")])).not.toThrow();
  });
});
