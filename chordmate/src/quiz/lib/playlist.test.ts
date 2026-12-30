import { describe, it, expect } from "vitest";
import {
  pageOffsets,
  playlistIdOf,
  playlistSummaryOf,
  type PlaylistTrack,
  quizTrackOf,
  songsOf,
} from "./playlist";

const ID = "70N5mgNl3QBQB09zXoa72h";

describe("playlistIdOf", () => {
  it.each([
    `https://open.spotify.com/playlist/${ID}`,
    `https://open.spotify.com/playlist/${ID}?si=abc123`,
    `https://open.spotify.com/intl-de/playlist/${ID}?si=abc123`,
    `spotify:playlist:${ID}`,
    `  ${ID}  `,
  ])("finds the id in %s", (input) => {
    expect(playlistIdOf(input)).toBe(ID);
  });

  it.each(["", "80s hits", `https://open.spotify.com/album/${ID}`, `${ID}x`])(
    "finds none in %s",
    (input) => {
      expect(playlistIdOf(input)).toBeNull();
    }
  );
});

const TRACK: PlaylistTrack = {
  type: "track",
  uri: "spotify:track:2WfaOiMkCvy7F5fcp2zZ8L",
  name: "Take on Me - 2015 Remaster",
  duration_ms: 225280,
  is_local: false,
  is_playable: true,
  external_ids: { isrc: "USWB19901214" },
  artists: [{ name: "a-ha" }],
  album: {
    name: "Hunting High and Low (2015 Remaster)",
    album_type: "album",
    release_date: "1985-06-01",
    images: [{ url: "https://example.org/cover.jpg" }],
  },
};

describe("quizTrackOf", () => {
  it("reads a song, with its title cleaned", () => {
    expect(quizTrackOf({ item: TRACK })).toEqual({
      uri: "spotify:track:2WfaOiMkCvy7F5fcp2zZ8L",
      title: "Take on Me",
      artists: ["a-ha"],
      album: "Hunting High and Low",
      onProperAlbum: true,
      albumYear: 1985,
      coverUrl: "https://example.org/cover.jpg",
      durationMs: 225280,
      isrc: "USWB19901214",
    });
  });

  it("reads the entry's older form too", () => {
    expect(quizTrackOf({ track: TRACK })?.title).toBe("Take on Me");
  });

  it("reads an album year given without month and day", () => {
    const album = { ...TRACK.album!, release_date: "1985" };
    expect(quizTrackOf({ item: { ...TRACK, album } })?.albumYear).toBe(1985);
  });

  it.each([
    ["a removed track", null],
    ["a podcast episode", { ...TRACK, type: "episode" }],
    ["a local file", { ...TRACK, is_local: true }],
    ["a track that can't be played here", { ...TRACK, is_playable: false }],
  ])("skips %s", (_what, item) => {
    expect(quizTrackOf({ item })).toBeNull();
  });
});

describe("playlistSummaryOf", () => {
  const listed = {
    id: ID,
    name: "80s Hits",
    owner: { display_name: "Crystal Music" },
    images: [{ url: "https://example.org/large.jpg" }, { url: "https://example.org/small.jpg" }],
    items: { total: 81 },
  };

  it("reads a listed playlist", () => {
    expect(playlistSummaryOf(listed)).toEqual({
      id: ID,
      name: "80s Hits",
      owner: "Crystal Music",
      songCount: 81,
      coverUrl: "https://example.org/large.jpg",
    });
  });

  it("reads the count's older form, and does without cover and owner name", () => {
    const older = { ...listed, items: undefined, tracks: { total: 5 }, images: null, owner: null };
    expect(playlistSummaryOf(older)).toMatchObject({ songCount: 5, coverUrl: null, owner: "" });
  });

  it("skips the gaps Spotify leaves for its own playlists", () => {
    expect(playlistSummaryOf(null)).toBeNull();
  });
});

describe("pageOffsets", () => {
  it("covers every entry with pages of 50", () => {
    expect(pageOffsets(0)).toEqual([]);
    expect(pageOffsets(37)).toEqual([0]);
    expect(pageOffsets(50)).toEqual([0]);
    expect(pageOffsets(120)).toEqual([0, 50, 100]);
  });

  it("stops at a thousand songs", () => {
    expect(pageOffsets(5000)).toHaveLength(20);
  });
});

describe("songsOf", () => {
  it("joins playlists in their order and keeps a song on several of them once", () => {
    const song = (uri: string) => ({ ...quizTrackOf({ item: TRACK })!, uri });
    const list = (id: string, uris: string[]) => ({
      id,
      name: id,
      owner: "",
      tracks: uris.map(song),
    });
    const songs = songsOf([list("one", ["a", "b"]), list("two", ["b", "c"])]);
    expect(songs.map((track) => track.uri)).toEqual(["a", "b", "c"]);
  });
});
