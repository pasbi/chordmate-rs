import { spotifyGet } from "../../lib/spotifyApi";
import type { QuizTrack } from "./game";
import { keepTracks, keptTracks, type SongStore } from "./playlistCache";
import { cleanTitle } from "./titles";

/**
 * The id in a playlist's link (https://open.spotify.com/playlist/<id>?si=…, also with a
 * language such as /intl-de/ before it), its Spotify URI (spotify:playlist:<id>), or the id
 * itself. Null for anything else.
 */
export function playlistIdOf(input: string) {
  const text = input.trim();
  const linked = /(?:playlist[/:])([A-Za-z0-9]{22})(?:[/?#]|$)/.exec(text);
  if (linked) {
    return linked[1];
  }
  return /^[A-Za-z0-9]{22}$/.test(text) ? text : null;
}

/** A track as Spotify lists it in a playlist, reduced to the fields asked for below. */
export type PlaylistTrack = {
  type: string;
  uri: string;
  name: string;
  duration_ms: number;
  is_local: boolean;
  /** Only reported when asked with a market; false if the track can't be played there. */
  is_playable?: boolean;
  external_ids?: { isrc?: string };
  artists: { name: string }[];
  album: {
    name: string;
    /** "album", "single" or "compilation". */
    album_type?: string;
    release_date: string | null;
    images: { url: string }[];
  } | null;
};

/** `item` since Spotify's changes of February 2026, `track` before them. */
type PlaylistEntry = { item?: PlaylistTrack | null; track?: PlaylistTrack | null };
type PlaylistPage = { items: PlaylistEntry[]; next: string | null };
type PlaylistInfo = {
  name: string;
  owner: { display_name: string | null };
  /** Changes whenever the playlist does. */
  snapshot_id: string;
  /** How many entries it has: `items` since Spotify's changes of February 2026, else `tracks`. */
  items?: { total: number } | null;
  tracks?: { total: number } | null;
};
const INFO_FIELDS = "name,owner(display_name),snapshot_id,items(total),tracks(total)";

const TRACK_FIELDS =
  "type,uri,name,duration_ms,is_local,is_playable,external_ids(isrc),artists(name)," +
  "album(name,album_type,release_date,images(url))";
const PAGE_FIELDS = `next,items(item(${TRACK_FIELDS}),track(${TRACK_FIELDS}))`;
const PAGE_SIZE = 50;
/** Enough songs for any game; a longer playlist is read up to here. */
const MAX_TRACKS = 1000;

function yearOf(date: string | null) {
  const year = Number(date?.slice(0, 4));
  return Number.isInteger(year) && year > 0 ? year : null;
}

/**
 * The song to guess for a playlist entry; null for what can't be one: podcast episodes, the
 * owner's local files, and tracks that can't be played in the user's country.
 */
export function quizTrackOf(entry: PlaylistEntry): QuizTrack | null {
  const track = entry.item ?? entry.track ?? null;
  if (
    track === null ||
    track.type !== "track" ||
    track.is_local ||
    track.is_playable === false ||
    track.artists.length === 0
  ) {
    return null;
  }
  return {
    uri: track.uri,
    title: cleanTitle(track.name),
    artists: track.artists.map((artist) => artist.name),
    album: cleanTitle(track.album?.name ?? ""),
    onProperAlbum: track.album?.album_type === "album",
    albumYear: yearOf(track.album?.release_date ?? null),
    coverUrl: track.album?.images[0]?.url ?? null,
    durationMs: track.duration_ms,
    isrc: track.external_ids?.isrc ?? null,
  };
}

function withoutRepeats(tracks: QuizTrack[]) {
  return [...new Map(tracks.map((track) => [track.uri, track])).values()];
}

export type Playlist = { id: string; name: string; owner: string; tracks: QuizTrack[] };

/**
 * The songs of several playlists together: each once, however many of the playlists it is on,
 * in the playlists' order.
 */
export function songsOf(playlists: readonly Playlist[]) {
  return withoutRepeats(playlists.flatMap((playlist) => playlist.tracks));
}

function fetchPage(accessToken: string, id: string, offset: number) {
  const query = `market=from_token&limit=${PAGE_SIZE}&offset=${offset}&fields=${encodeURIComponent(PAGE_FIELDS)}`;
  return spotifyGet<PlaylistPage>(accessToken, `/playlists/${id}/items?${query}`);
}

/** Where each page of a playlist with `total` entries begins, up to MAX_TRACKS. */
export function pageOffsets(total: number) {
  const pageCount = Math.ceil(Math.min(total, MAX_TRACKS) / PAGE_SIZE);
  return Array.from({ length: pageCount }, (_, page) => page * PAGE_SIZE);
}

/** All songs of a playlist with `total` entries, its pages asked for at the same time. */
async function fetchTracks(accessToken: string, id: string, total: number) {
  const pages = await Promise.all(
    pageOffsets(total).map((offset) => fetchPage(accessToken, id, offset))
  );
  return withoutRepeats(
    pages.flatMap((page) => page.items).flatMap((entry) => quizTrackOf(entry) ?? [])
  );
}

/**
 * A playlist's songs. Works for the user's own playlists and other users' public ones; not for
 * playlists made by Spotify itself, which Spotify doesn't hand to apps like this one.
 *
 * The songs are kept in `store`: as long as the playlist doesn't change, its next game starts
 * after one small request instead of one per 50 songs.
 */
export async function fetchPlaylist(
  accessToken: string,
  id: string,
  store: SongStore
): Promise<Playlist> {
  const info = await spotifyGet<PlaylistInfo>(
    accessToken,
    `/playlists/${id}?fields=${encodeURIComponent(INFO_FIELDS)}`
  );
  const playlist = { id, name: info.name, owner: info.owner.display_name ?? "" };
  const kept = keptTracks(store, id, info.snapshot_id);
  if (kept !== null) {
    return { ...playlist, tracks: kept };
  }
  const total = info.items?.total ?? info.tracks?.total ?? MAX_TRACKS;
  const tracks = await fetchTracks(accessToken, id, total);
  keepTracks(store, id, info.snapshot_id, tracks);
  return { ...playlist, tracks };
}

/** A playlist as shown for choosing one, without its songs. */
export type PlaylistSummary = {
  id: string;
  name: string;
  owner: string;
  /** How many entries it has, songs or not; null if Spotify didn't say. */
  songCount: number | null;
  coverUrl: string | null;
};

/** A playlist as Spotify lists it in search results and among the user's playlists. */
export type ListedPlaylist = {
  id: string;
  name: string;
  owner: { display_name: string | null } | null;
  images: { url: string }[] | null;
  /** `items` since Spotify's changes of February 2026, `tracks` before them. */
  items?: { total: number } | null;
  tracks?: { total: number } | null;
};

type ListedPage = { items: (ListedPlaylist | null)[]; next: string | null };

/**
 * The playlist to choose for a listed one; null for the gaps Spotify leaves in search results
 * where a playlist of its own would be, which apps can't read.
 */
export function playlistSummaryOf(listed: ListedPlaylist | null): PlaylistSummary | null {
  if (listed === null) {
    return null;
  }
  return {
    id: listed.id,
    name: listed.name,
    owner: listed.owner?.display_name ?? "",
    songCount: listed.items?.total ?? listed.tracks?.total ?? null,
    coverUrl: listed.images?.[0]?.url ?? null,
  };
}

function summariesOf(page: ListedPage) {
  return page.items.flatMap((listed) => playlistSummaryOf(listed) ?? []);
}

const SEARCH_PAGE_SIZE = 20;

/**
 * Playlists matching `query`, from the `offset`-th match on. `nextOffset` is where the next
 * part starts, null after the last one.
 */
export async function searchPlaylists(accessToken: string, query: string, offset: number) {
  const parameters = `q=${encodeURIComponent(query)}&type=playlist&limit=${SEARCH_PAGE_SIZE}&offset=${offset}`;
  const { playlists } = await spotifyGet<{ playlists: ListedPage }>(
    accessToken,
    `/search?${parameters}`
  );
  return {
    playlists: summariesOf(playlists),
    nextOffset: playlists.next === null ? null : offset + SEARCH_PAGE_SIZE,
  };
}

const OWN_PAGE_SIZE = 50;
const MAX_OWN_PLAYLISTS = 500;

/**
 * The playlists in the user's library: their own and those of others they saved. Private ones
 * are included only if the login asked for them (see spotifyoauth.ts).
 */
export async function fetchOwnPlaylists(accessToken: string) {
  const playlists: PlaylistSummary[] = [];
  for (let offset = 0; offset < MAX_OWN_PLAYLISTS; offset += OWN_PAGE_SIZE) {
    const page = await spotifyGet<ListedPage>(
      accessToken,
      `/me/playlists?limit=${OWN_PAGE_SIZE}&offset=${offset}`
    );
    playlists.push(...summariesOf(page));
    if (page.next === null) {
      break;
    }
  }
  return playlists;
}

/** The playlist with this id, e.g. from a pasted link. */
export async function fetchPlaylistSummary(accessToken: string, id: string) {
  const fields = encodeURIComponent(
    "id,name,owner(display_name),images(url),items(total),tracks(total)"
  );
  const listed = await spotifyGet<ListedPlaylist>(accessToken, `/playlists/${id}?fields=${fields}`);
  return playlistSummaryOf(listed)!;
}
