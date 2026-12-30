import { useCallback, useState } from "react";
import { CATEGORIES, type Category } from "../lib/categories";
import type { PlaylistSummary } from "../lib/playlist";

/** The numbers from `from` to `to`, `step` apart. */
function steps(from: number, to: number, step: number) {
  return Array.from(
    { length: Math.round((to - from) / step) + 1 },
    (_, index) => from + index * step
  );
}

// Many small steps: a slider with a few far apart seems stuck until it is dragged a long way.
export const SNIPPET_SECONDS: readonly number[] = steps(5, 30, 1);
/** How much is heard at first in the category "Just a moment" (see lib/categories.ts). */
export const SHORTEST_SECONDS: readonly number[] = steps(1, 5, 0.5);
/** How long the choices can be read before a question starts; 0: it starts at once. */
export const READING_SECONDS: readonly number[] = steps(0, 10, 1);
export const MAX_PLAYERS = 8;
export const MAX_SONGS_PER_PLAYER = 20;
/**
 * What is asked: `classic` asks every song's title, artist and year; with `categories`, a wheel
 * decides each round's question (see lib/categories.ts).
 */
export const QUESTION_SETS = ["classic", "categories"] as const;
export type QuestionSet = (typeof QUESTION_SETS)[number];

export type QuizSettings = {
  /** The playlists to take the songs from, all together; none until one is chosen. */
  playlists: PlaylistSummary[];
  /** What is asked. */
  questions: QuestionSet;
  players: string[];
  songsPerPlayer: number;
  snippetSeconds: number;
  shortestSeconds: number;
  readingSeconds: number;
  /** The categories on the wheel; at least one. */
  categories: Category[];
};

const DEFAULTS: QuizSettings = {
  playlists: [],
  questions: "classic",
  players: ["Spieler 1"],
  songsPerPlayer: 5,
  snippetSeconds: 20,
  shortestSeconds: 2,
  readingSeconds: 3,
  categories: [...CATEGORIES],
};

const STORAGE_KEY = "songquiz.settings";

function validPlaylist(stored: unknown): PlaylistSummary | null {
  const { id, name, owner, songCount, coverUrl } = (stored ?? {}) as Record<string, unknown>;
  if (typeof id !== "string" || typeof name !== "string") {
    return null;
  }
  return {
    id,
    name,
    owner: typeof owner === "string" ? owner : "",
    songCount: typeof songCount === "number" ? songCount : null,
    coverUrl: typeof coverUrl === "string" ? coverUrl : null,
  };
}

/** What was stored, as far as it is still valid; the defaults for the rest. */
function validSettings(stored: unknown): QuizSettings {
  const {
    playlist,
    playlists,
    questions,
    players,
    songsPerPlayer,
    snippetSeconds,
    shortestSeconds,
    readingSeconds,
    categories,
  } = (stored ?? {}) as Record<string, unknown>;
  const names = Array.isArray(players)
    ? players.filter((name) => typeof name === "string").slice(0, MAX_PLAYERS)
    : [];
  const songs = Number(songsPerPlayer);
  const chosen = CATEGORIES.filter(
    (category) => Array.isArray(categories) && categories.includes(category)
  );
  return {
    // Settings stored before several could be chosen have one `playlist`.
    playlists: (Array.isArray(playlists) ? playlists : [playlist]).flatMap(
      (stored) => validPlaylist(stored) ?? []
    ),
    questions: QUESTION_SETS.find((known) => known === questions) ?? DEFAULTS.questions,
    players: names.length === 0 ? DEFAULTS.players : names,
    songsPerPlayer:
      Number.isInteger(songs) && songs >= 1 && songs <= MAX_SONGS_PER_PLAYER
        ? songs
        : DEFAULTS.songsPerPlayer,
    snippetSeconds:
      SNIPPET_SECONDS.find((seconds) => seconds === snippetSeconds) ?? DEFAULTS.snippetSeconds,
    shortestSeconds:
      SHORTEST_SECONDS.find((seconds) => seconds === shortestSeconds) ?? DEFAULTS.shortestSeconds,
    readingSeconds:
      READING_SECONDS.find((seconds) => seconds === readingSeconds) ?? DEFAULTS.readingSeconds,
    categories: chosen.length === 0 ? DEFAULTS.categories : chosen,
  };
}

function readStored() {
  try {
    return validSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
  } catch {
    return DEFAULTS;
  }
}

/** How the game is set up, remembered in this browser so that the next game starts the same. */
export function useQuizSettings() {
  const [settings, setSettingsState] = useState(readStored);
  const setSettings = useCallback((changes: Partial<QuizSettings>) => {
    setSettingsState((current) => {
      const next = { ...current, ...changes };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Not remembered, but still used for this game.
      }
      return next;
    });
  }, []);
  return { settings, setSettings };
}
