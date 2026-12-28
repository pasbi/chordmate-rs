import type { QuizTrack } from "./game";

type ReleaseYearsResponse = {
  data?: { releaseYears: { isrc: string; year: number | null }[] };
  errors?: { message: string }[];
};

const QUERY =
  "query ($recordings: [RecordingQuery!]!) { releaseYears(recordings: $recordings) { year } }";

/**
 * The year the track's recording first came out, or null if it isn't known. The backend looks
 * it up at MusicBrainz, by the track's ISRC code and by title and artist, and remembers it;
 * a new track takes a second or two, more while MusicBrainz is busy.
 */
export async function fetchReleaseYear(track: QuizTrack): Promise<number | null> {
  if (track.isrc === null) {
    return null;
  }
  const recording = {
    isrc: track.isrc,
    title: track.title,
    artist: track.artists[0],
    latestYear: track.albumYear,
  };
  const response = await fetch("/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { recordings: [recording] } }),
  });
  const { data, errors }: ReleaseYearsResponse = await response.json();
  if (!data) {
    throw new Error(
      errors?.[0]?.message ?? `Looking up the release year failed (${response.status})`
    );
  }
  return data.releaseYears[0]?.year ?? null;
}

export type YearLookups = {
  /** The track's looked-up year, once its turn has come; null if unknown or failed. */
  yearOf(track: QuizTrack): Promise<number | null>;
  /** Whether the track's lookup is over (whatever it found), so that `yearOf` won't wait. */
  isKnown(track: QuizTrack): boolean;
  /** Skips the lookups not yet started, e.g. when the game ends early. */
  stop(): void;
};

/**
 * Looks up the years of a game's songs one after the other, in the order given, so that the
 * game can start at once and each year is there by the time its song is solved.
 */
export function lookUpYearsAhead(
  tracks: readonly QuizTrack[],
  fetchYear: (track: QuizTrack) => Promise<number | null>
): YearLookups {
  const lookups = new Map<string, Promise<number | null>>();
  const known = new Set<string>();
  let stopped = false;
  let previous: Promise<unknown> = Promise.resolve();
  for (const track of tracks) {
    const lookup = previous
      .then(() => (stopped ? null : fetchYear(track)))
      .catch((err: unknown) => {
        console.warn(`The release year of “${track.title}” could not be looked up.`, err);
        return null;
      });
    void lookup.then(() => known.add(track.uri));
    lookups.set(track.uri, lookup);
    previous = lookup;
  }
  return {
    yearOf: (track) => lookups.get(track.uri) ?? Promise.resolve(null),
    isKnown: (track) => known.has(track.uri) || !lookups.has(track.uri),
    stop: () => {
      stopped = true;
    },
  };
}

/** `promise`'s value, or `fallback` if it takes longer than `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}
