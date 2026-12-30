import { useCallback, useEffect, useRef, useState } from "react";
import { type AccessTokenStatus, useAccessToken } from "../hooks/useAccessToken";
import { useKeepScreenOn } from "../hooks/useKeepScreenOn";
import { usePlayback } from "../hooks/usePlayback";
import { usePlaybackDevice } from "../hooks/usePlaybackDevice";
import { usePlayerVolume } from "../hooks/usePlayerVolume";
import { CHORDMATE_PLAYER_NAME_PREFIX } from "../hooks/useSpotifyPlayer";
import { describeSpotifyFailure, SpotifyApiError } from "../lib/spotifyApi";
import { BuzzerCategoryGame } from "./components/BuzzerCategoryGame";
import { BuzzerGame } from "./components/BuzzerGame";
import { Scoreboard, type Standing } from "./components/Scoreboard";
import { SetupScreen } from "./components/SetupScreen";
import { Celebration } from "./components/Celebration";
import { QuizButton } from "./components/ui";
import { useFitToScreen } from "./hooks/useFitToScreen";
import { useFullScreen } from "./hooks/useFullScreen";
import { type QuizSettings, useQuizSettings } from "./hooks/useQuizSettings";
import { useSnippet } from "./hooks/useSnippet";
import { TurnContext } from "./hooks/useTurn";
import {
  buildRound,
  type QuizTrack,
  type Random,
  type Round,
  shuffled,
  songYear,
} from "./lib/game";
import {
  availableCategories,
  CATEGORIES,
  type Category,
  type CategoryRound,
  planCategoryGame,
  plannedTracks,
} from "./lib/categories";
import { playerColors, winnersOf } from "./lib/players";
import { fetchPlaylist, type Playlist, songsOf } from "./lib/playlist";
import { addressWithSeed, newSeed, seededRandom, seedOfAddress, tidySeed } from "./lib/random";
import {
  fetchReleaseYear,
  lookUpYearsAhead,
  withTimeout,
  type YearLookups,
} from "./lib/releaseYears";

/** A game needs wrong answers to offer, so a playlist must have at least this many songs. */
const MIN_PLAYLIST_SONGS = 4;
/**
 * How long locking in waits for a song's year that is still being looked up. Lookups run ahead
 * of the game, so this only matters while MusicBrainz is slow; after it, the album's year counts.
 */
const YEAR_WAIT_MS = 8000;

type Game = {
  players: string[];
  rounds: Round[];
  snippetLengthMs: number;
  /** How long the choices can be read before a song starts. */
  readingMs: number;
};

/** A game with categories: its rounds, and what is on the wheel. */
type CategoryPlan = {
  players: string[];
  plan: CategoryRound[];
  categories: Category[];
  snippetLengthMs: number;
  /** How much of a song the category "Just a moment" plays at first. */
  shortestMs: number;
  /** How long the choices can be read before a question starts. */
  readingMs: number;
};

type Stage =
  | { kind: "setup" }
  /** A game that asks every song's title, artist and year (see BuzzerGame). */
  | { kind: "buzzer"; game: Game }
  /** A game with categories (see BuzzerCategoryGame). */
  | { kind: "categories"; game: CategoryPlan }
  | { kind: "done"; standings: Standing[] };

/** Shows the seed in the page's address, so that the link leads to the same game; null: none. */
function showSeedInAddress(seed: string | null) {
  window.history.replaceState(null, "", addressWithSeed(window.location.href, seed));
}

function namedPlayers(players: string[]) {
  return players.map((name, index) => (name.trim() === "" ? `Spieler ${index + 1}` : name.trim()));
}

function playsCategories(settings: QuizSettings) {
  return settings.questions === "categories";
}

/** The songs of the chosen playlists together, if they are enough for a game. */
async function fetchSongs(accessToken: string, settings: QuizSettings) {
  if (settings.playlists.length === 0) {
    throw new Error("Wähle zuerst eine Playlist.");
  }
  // One after the other, in the order chosen: the same seed then gives the same game.
  const playlists: Playlist[] = [];
  for (const { id } of settings.playlists) {
    playlists.push(await fetchPlaylist(accessToken, id, localStorage));
  }
  const songs = songsOf(playlists);
  if (songs.length < MIN_PLAYLIST_SONGS) {
    const names = playlists.map((playlist) => `„${playlist.name}“`).join(", ");
    throw new Error(
      playlists.length === 1
        ? `${names} hat zu wenige abspielbare Songs (${songs.length}).`
        : `${names} haben zusammen zu wenige abspielbare Songs (${songs.length}).`
    );
  }
  return songs;
}

function prepareCategoryGame(
  tracks: QuizTrack[],
  settings: QuizSettings,
  random: Random
): CategoryPlan {
  const players = namedPlayers(settings.players);
  const snippetLengthMs = settings.snippetSeconds * 1000;
  const shortestMs = settings.shortestSeconds * 1000;
  const plan = planCategoryGame(
    tracks,
    players.length * settings.songsPerPlayer,
    snippetLengthMs,
    shortestMs,
    settings.categories,
    random
  );
  const available = availableCategories(tracks, settings.categories);
  // A round whose category ran out of songs asks for the title instead, which then has to be
  // on the wheel too, chosen or not.
  const categories = CATEGORIES.filter(
    (category) => available.includes(category) || plan.some((round) => round.category === category)
  );
  const readingMs = settings.readingSeconds * 1000;
  return { players, snippetLengthMs, shortestMs, readingMs, categories, plan };
}

function prepareGame(tracks: QuizTrack[], settings: QuizSettings, random: Random): Game {
  const players = namedPlayers(settings.players);
  const snippetLengthMs = settings.snippetSeconds * 1000;
  const chosen = shuffled(tracks, random).slice(0, players.length * settings.songsPerPlayer);
  return {
    players,
    snippetLengthMs,
    readingMs: settings.readingSeconds * 1000,
    rounds: chosen.map((track) =>
      // The album's year for now; when the song first came out is looked up during the game.
      buildRound(track, tracks, track.albumYear, snippetLengthMs, random)
    ),
  };
}

function describePreparationFailure(err: unknown) {
  if (err instanceof SpotifyApiError && err.status === 404) {
    return "Spotify kennt diese Playlist nicht oder gibt sie nicht heraus (privat oder von Spotify selbst erstellt).";
  }
  return describeSpotifyFailure(err);
}

function tokenProblem(status: AccessTokenStatus) {
  switch (status) {
    case "waitingForLogin":
      return "Noch ist niemand bei Spotify angemeldet. Öffne das Quiz einmal dort, wo es über HTTPS läuft, oder auf dem Computer, auf dem es läuft.";
    case "serverUnreachable":
      return "Der Server ist nicht erreichbar. Neuer Versuch…";
    default:
      return null;
  }
}

/**
 * Polka dots in a player's color over the page's background: a faint hint at whose turn it is.
 * They fade in and out, and lie under everything else.
 */
function TurnDots({ color, shown }: { color: string; shown: boolean }) {
  const dot = `radial-gradient(circle, ${color} 0 7px, transparent 8px)`;
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 transition-opacity duration-500 ${
        shown ? "opacity-40" : "opacity-0"
      }`}
      style={{
        // Two grids of dots, one set off by half a step, make the staggered pattern.
        backgroundImage: `${dot}, ${dot}`,
        backgroundSize: "56px 56px",
        // Centered, so that the pattern is the same on both sides of the page's column.
        backgroundPosition: "calc(50% - 14px) 0, calc(50% + 14px) 28px",
      }}
    />
  );
}

/** Corners pointing outward for "fill the screen", inward for "leave full screen". */
function FullScreenIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-5 h-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path
        d={
          active
            ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"
            : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"
        }
      />
    </svg>
  );
}

export default function QuizApp() {
  const { settings, setSettings } = useQuizSettings();
  const { accessToken, status: accessTokenStatus } = useAccessToken();
  const device = usePlaybackDevice(accessToken);
  const { playback, error: playerError } = usePlayback(
    accessToken,
    device.remote,
    device.targetDeviceId
  );
  const snippet = useSnippet(playback);
  const { volume } = usePlayerVolume();
  const [stage, setStage] = useState<Stage>({ kind: "setup" });
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // What the next game's randomness follows from (see lib/random.ts): as the page's address
  // names it, or new with every loading of the page.
  const [seed, setSeed] = useState(
    () => seedOfAddress(window.location.search) ?? newSeed(Math.random)
  );
  // The seed of the game being played or last played, to play it again.
  const [playedSeed, setPlayedSeed] = useState<string | null>(null);
  // Whose turn a game says it is; null while it is everyone's or nobody's.
  const [reportedTurn, setReportedTurn] = useState<number | null>(null);
  // Whose color the background's dots have: the player whose turn it is, or last was.
  const [dottedTurn, setDottedTurn] = useState(0);

  /** A seed somebody chose stays in the address; reloading the page then keeps it. */
  const chooseSeed = (chosen: string) => {
    setSeed(chosen);
    showSeedInAddress(tidySeed(chosen) === "" ? null : tidySeed(chosen));
  };
  /** A seed of its own for the next game, and for every reloading of the page. */
  const renewSeed = () => {
    setSeed(newSeed(Math.random));
    showSeedInAddress(null);
  };
  // The current game's year lookups; null outside a game.
  const yearLookups = useRef<YearLookups | null>(null);
  useKeepScreenOn(stage.kind !== "setup");

  // This browser's player starts at full volume; use the one set in ChordMate on this device.
  useEffect(() => {
    if (playback?.restoresVolume) {
      playback.setVolume(volume / 100).catch(console.error);
    }
  }, [playback, volume]);

  const start = async () => {
    if (accessToken === null) {
      return;
    }
    setPreparing(true);
    setProblem(null);
    try {
      const tracks = await fetchSongs(accessToken, settings);
      const gameSeed = tidySeed(seed) === "" ? newSeed(Math.random) : tidySeed(seed);
      const random = seededRandom(gameSeed);
      setPlayedSeed(gameSeed);
      // While the game runs, the address leads to it; a reload offers the same game again.
      setSeed(gameSeed);
      showSeedInAddress(gameSeed);
      if (playsCategories(settings)) {
        const game = prepareCategoryGame(tracks, settings, random);
        yearLookups.current = lookUpYearsAhead(plannedTracks(game.plan), fetchReleaseYear);
        setStage({ kind: "categories", game });
        return;
      }
      const game = prepareGame(tracks, settings, random);
      yearLookups.current = lookUpYearsAhead(
        game.rounds.map((round) => round.track),
        fetchReleaseYear
      );
      setStage({ kind: "buzzer", game });
    } catch (err) {
      console.error(err);
      setProblem(describePreparationFailure(err));
    } finally {
      setPreparing(false);
    }
  };

  const stopYearLookups = () => {
    yearLookups.current?.stop();
    yearLookups.current = null;
  };

  /**
   * The round with the year its song first came out, waiting a while if that is still being
   * looked up. Null if the game was ended meanwhile.
   */
  const settleYear = useCallback(async (asked: Round): Promise<Round | null> => {
    const lookups = yearLookups.current;
    if (lookups === null) {
      return null;
    }
    const lookedUpYear = await withTimeout(lookups.yearOf(asked.track), YEAR_WAIT_MS, null);
    if (yearLookups.current !== lookups) {
      return null;
    }
    // A year that wasn't asked for stays out of the score.
    return asked.year === null ? asked : { ...asked, year: songYear(asked.track, lookedUpYear) };
  }, []);

  /** Whether the round's song has its year looked up by now (or nothing looks it up). */
  const yearKnown = useCallback(
    (round: Round) => yearLookups.current?.isKnown(round.track) ?? true,
    []
  );

  const finish = (standings: Standing[]) => {
    playback?.pause().catch(console.error);
    stopYearLookups();
    renewSeed();
    setStage({ kind: "done", standings });
  };

  const endGame = () => {
    snippet.cancel();
    playback?.pause().catch(console.error);
    stopYearLookups();
    renewSeed();
    setStage({ kind: "setup" });
  };

  const setupProblem =
    problem ??
    tokenProblem(accessTokenStatus) ??
    device.problem ??
    playerError ??
    (playback === null && accessToken !== null ? "Verbinde mit Spotify…" : null);

  const playing = stage.kind === "buzzer" || stage.kind === "categories";
  const fullScreen = useFullScreen();
  const fitted = useFitToScreen<HTMLDivElement, HTMLDivElement>(stage.kind !== "setup");
  // Whose turn the page shows by its color, as the game reports it (see hooks/useTurn.ts).
  const turn = playing ? reportedTurn : null;
  // The dots keep their color while they fade out after a turn.
  if (turn !== null && turn !== dottedTurn) {
    setDottedTurn(turn);
  }

  return (
    <TurnContext value={setReportedTurn}>
      {/* The page itself never scrolls: this box is as large as what the browser shows and
          scrolls within itself, and only if what it holds is taller. A page that scrolls makes a
          phone's browser slide its address bar in and out, which shifts the game under the
          fingers and turns taps into scrolling. Only the setup page is meant to be taller: a
          page of the game is drawn smaller until it fits (see useFitToScreen). */}
      <div
        ref={fitted.box}
        className="fixed inset-0 overflow-y-auto overscroll-none bg-indigo-950 text-indigo-50"
      >
        <TurnDots color={playerColors(dottedTurn).dots} shown={turn !== null} />
        {/* A game has the whole screen, for its questions to be as large as can be. */}
        <div
          ref={fitted.content}
          className={`relative mx-auto flex flex-col gap-4 px-4 py-6 ${
            playing ? "max-w-[96rem] min-h-full" : "max-w-4xl"
          }`}
        >
          <header className="flex items-center gap-3">
            <h1 className="flex-1 text-2xl font-extrabold tracking-tight">
              <span className="text-fuchsia-400">♪</span> Song-Quiz
            </h1>
            {fullScreen.supported && (
              <QuizButton
                variant="quiet"
                aria-label={fullScreen.active ? "Vollbild verlassen" : "Vollbild"}
                aria-pressed={fullScreen.active}
                onClick={fullScreen.toggle}
              >
                <FullScreenIcon active={fullScreen.active} />
              </QuizButton>
            )}
            {playing && (
              <QuizButton variant="quiet" aria-label="Spiel beenden" onClick={endGame}>
                ✕
              </QuizButton>
            )}
          </header>

          {stage.kind === "setup" && (
            <SetupScreen
              settings={settings}
              onChange={setSettings}
              seed={seed}
              playedSeed={playedSeed}
              onSeedChange={chooseSeed}
              onNewSeed={renewSeed}
              device={{
                devices:
                  device.devices?.filter(
                    (listed) =>
                      !listed.name.startsWith(CHORDMATE_PLAYER_NAME_PREFIX) &&
                      listed.id !== device.ownApp?.id
                  ) ?? null,
                targetName: device.targetName,
                thisDeviceDetail: device.browserCanPlay ? "dieser Browser" : "seine Spotify-App",
                onSelect: device.setTargetName,
                onRefresh: () => void device.refreshDevices(),
              }}
              problem={setupProblem}
              loading={preparing}
              accessToken={accessToken}
              canStart={playback !== null && settings.playlists.length > 0}
              onStart={() => void start()}
            />
          )}

          {stage.kind === "buzzer" && playback !== null && (
            <BuzzerGame
              players={stage.game.players}
              rounds={stage.game.rounds}
              listenMs={stage.game.snippetLengthMs}
              readingMs={stage.game.readingMs}
              playback={playback}
              snippet={snippet}
              settleYear={settleYear}
              onDone={finish}
            />
          )}

          {stage.kind === "categories" && playback !== null && (
            <BuzzerCategoryGame
              plan={stage.game.plan}
              players={stage.game.players}
              categories={stage.game.categories}
              listenMs={stage.game.snippetLengthMs}
              readingMs={stage.game.readingMs}
              playback={playback}
              snippet={snippet}
              shortestMs={stage.game.shortestMs}
              settleYear={settleYear}
              yearKnown={yearKnown}
              onDone={finish}
            />
          )}

          {stage.kind === "done" && (
            <>
              <Scoreboard title="Ergebnis" standings={stage.standings} />
              <Celebration
                players={winnersOf(stage.standings.map((standing) => standing.points))}
                glad
                // The players sit on both sides of the tablet.
                fromEverySide={stage.standings.length > 1}
                replayable
              />
              {playedSeed !== null && (
                <p className="text-sm text-indigo-300">
                  Der Seed dieses Spiels war{" "}
                  <span className="font-mono text-indigo-100">{playedSeed}</span>. Mit denselben
                  Playlists und denselben Einstellungen ergibt er wieder dasselbe Spiel.
                </p>
              )}
              <QuizButton
                variant="primary"
                onClick={() => setStage({ kind: "setup" })}
                className="text-lg"
              >
                Neues Spiel
              </QuizButton>
            </>
          )}
        </div>
      </div>
    </TurnContext>
  );
}
