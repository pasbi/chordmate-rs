import type { QuizTrack } from "./game";

/** Where the songs of the playlists played last are kept, e.g. the browser's localStorage. */
export type SongStore = Pick<Storage, "getItem" | "setItem">;

const STORE_KEY = "songquiz.playlistSongs";
/** Counted up whenever a kept song's fields change, so that older entries are dropped. */
const FORMAT = 1;
/** The songs of this many playlists are kept: enough to play the same few again and again. */
const KEPT_PLAYLISTS = 3;

type KeptPlaylist = { id: string; snapshot: string; tracks: QuizTrack[] };
type Kept = { format: number; playlists: KeptPlaylist[] };

function keptPlaylists(store: SongStore): KeptPlaylist[] {
  try {
    const kept: Kept | null = JSON.parse(store.getItem(STORE_KEY) ?? "null");
    return kept?.format === FORMAT ? kept.playlists : [];
  } catch {
    return [];
  }
}

/**
 * The playlist's songs as kept from an earlier game, or null if they aren't kept or the
 * playlist has changed since (Spotify gives every state of a playlist its own `snapshot`).
 */
export function keptTracks(store: SongStore, id: string, snapshot: string): QuizTrack[] | null {
  const kept = keptPlaylists(store).find((playlist) => playlist.id === id);
  return kept?.snapshot === snapshot ? kept.tracks : null;
}

/** Keeps the playlist's songs for its next game, in place of its older state if there is one. */
export function keepTracks(store: SongStore, id: string, snapshot: string, tracks: QuizTrack[]) {
  const others = keptPlaylists(store).filter((playlist) => playlist.id !== id);
  const kept: Kept = {
    format: FORMAT,
    playlists: [{ id, snapshot, tracks }, ...others].slice(0, KEPT_PLAYLISTS),
  };
  try {
    store.setItem(STORE_KEY, JSON.stringify(kept));
  } catch (err) {
    // A full or forbidden store only costs the next game's quick start.
    console.warn("The playlist's songs could not be kept.", err);
  }
}
