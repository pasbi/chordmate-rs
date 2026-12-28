/** The rules of the song quiz: what is asked about a song, and what an answer is worth. */

/** A song to guess, as read from a playlist (see playlist.ts). */
export type QuizTrack = {
  uri: string;
  /** Without additions about the recording (see titles.ts). */
  title: string;
  artists: string[];
  /** Cleaned like the title. */
  album: string;
  /**
   * Whether the track is on an album of its artist, rather than a single or a compilation
   * whose name and cover say nothing about the song.
   */
  onProperAlbum: boolean;
  /** The year of the release the track is on; often later than the song (remasters, compilations). */
  albumYear: number | null;
  coverUrl: string | null;
  durationMs: number;
  /** The recording's code, for looking up when it first came out. */
  isrc: string | null;
};

/** Returns a number in [0, 1), like Math.random; passed in so that tests can decide it. */
export type Random = () => number;

export function shuffled<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** The part of a song a snippet starts in: after most intros, before the long fade-outs. */
const SNIPPET_WINDOW = { from: 0.2, to: 0.6 };
/** A snippet ends at least this long before the song does, so that it never runs into the next. */
const SNIPPET_END_MARGIN_MS = 2000;

/** Where a snippet of `lengthMs` starts in a song: at random within the window above. */
export function snippetStart(durationMs: number, lengthMs: number, random: Random) {
  const { from, to } = SNIPPET_WINDOW;
  const start = durationMs * (from + random() * (to - from));
  const latest = Math.max(durationMs - lengthMs - SNIPPET_END_MARGIN_MS, 0);
  return Math.round(Math.min(start, latest));
}

/** How many answers a multiple-choice question offers, the right one included. */
export const OPTION_COUNT = 4;
export const CHOICE_POINTS = 10;
/** Points for the year by how many years off the guess is; further off, none. */
const YEAR_POINTS = [10, 8, 5, 3, 3, 3];
export const MAX_YEAR_POINTS = YEAR_POINTS[0];

export function yearPoints(guess: number, actual: number) {
  return YEAR_POINTS[Math.abs(guess - actual)] ?? 0;
}

function sameText(a: string, b: string) {
  return a.localeCompare(b, undefined, { sensitivity: "base" }) === 0;
}

/**
 * The right answer among wrong ones drawn from `candidates`, in random order. Fewer than
 * OPTION_COUNT if there aren't enough different candidates.
 */
export function choiceOptions(correct: string, candidates: readonly string[], random: Random) {
  const wrong: string[] = [];
  for (const candidate of shuffled(candidates, random)) {
    if (wrong.length === OPTION_COUNT - 1) {
      break;
    }
    if (!sameText(candidate, correct) && !wrong.some((chosen) => sameText(chosen, candidate))) {
      wrong.push(candidate);
    }
  }
  return shuffled([correct, ...wrong], random);
}

export function artistLabel(track: QuizTrack) {
  return track.artists.join(", ");
}

function sharesAnArtist(a: QuizTrack, b: QuizTrack) {
  return a.artists.some((artist) => b.artists.some((other) => sameText(artist, other)));
}

/**
 * When the song came out: the earlier of the recording's first release (`lookedUpYear`, from
 * MusicBrainz) and the year of the release Spotify has it on. Either can be missing.
 */
export function songYear(track: QuizTrack, lookedUpYear: number | null) {
  const years = [lookedUpYear, track.albumYear].filter((year) => year !== null);
  return years.length === 0 ? null : Math.min(...years);
}

/** One song of a game with everything asked about it. */
export type Round = {
  track: QuizTrack;
  /** Null if unknown; then the year isn't asked. */
  year: number | null;
  snippetStartMs: number;
  /** Titles to choose from. A question with fewer than two options isn't asked. */
  titleOptions: string[];
  artistOptions: string[];
};

/**
 * The round for `track`, with wrong answers taken from the other songs of the playlist: they
 * are plausible, being of the same kind of music.
 */
export function buildRound(
  track: QuizTrack,
  playlist: readonly QuizTrack[],
  year: number | null,
  snippetLengthMs: number,
  random: Random
): Round {
  const others = playlist.filter((other) => other.uri !== track.uri);
  const otherArtists = others.filter((other) => !sharesAnArtist(other, track)).map(artistLabel);
  return {
    track,
    year,
    snippetStartMs: snippetStart(track.durationMs, snippetLengthMs, random),
    titleOptions: choiceOptions(
      track.title,
      others.map((other) => other.title),
      random
    ),
    artistOptions: choiceOptions(artistLabel(track), otherArtists, random),
  };
}

export function isAsked(options: readonly string[]) {
  return options.length >= 2;
}

/** A player's answers to a round; null where nothing was asked or chosen. */
export type Answer = { title: string | null; artist: string | null; year: number | null };

/** Points per question, null where it wasn't asked. */
export type RoundScore = {
  title: number | null;
  artist: number | null;
  year: number | null;
  total: number;
  /** What a perfect answer to the questions asked would have scored. */
  max: number;
};

function choicePoints(options: readonly string[], chosen: string | null, correct: string) {
  if (!isAsked(options)) {
    return null;
  }
  return chosen === correct ? CHOICE_POINTS : 0;
}

export function scoreRound(round: Round, answer: Answer): RoundScore {
  const title = choicePoints(round.titleOptions, answer.title, round.track.title);
  const artist = choicePoints(round.artistOptions, answer.artist, artistLabel(round.track));
  const year =
    round.year === null ? null : answer.year === null ? 0 : yearPoints(answer.year, round.year);
  return {
    title,
    artist,
    year,
    total: (title ?? 0) + (artist ?? 0) + (year ?? 0),
    max:
      (title === null ? 0 : CHOICE_POINTS) +
      (artist === null ? 0 : CHOICE_POINTS) +
      (year === null ? 0 : MAX_YEAR_POINTS),
  };
}

/** Whether every question of the round has an answer. */
export function isComplete(round: Round, answer: Answer) {
  return (
    (!isAsked(round.titleOptions) || answer.title !== null) &&
    (!isAsked(round.artistOptions) || answer.artist !== null) &&
    (round.year === null || answer.year !== null)
  );
}
