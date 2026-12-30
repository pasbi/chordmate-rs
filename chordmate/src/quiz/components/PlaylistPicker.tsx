import { useEffect, useState } from "react";
import { useDebounce } from "../../hooks/useDebounce";
import { describeSpotifyFailure } from "../../lib/spotifyApi";
import {
  fetchOwnPlaylists,
  fetchPlaylistSummary,
  playlistIdOf,
  type PlaylistSummary,
  searchPlaylists,
} from "../lib/playlist";
import { INPUT_CLASSES, QuizButton } from "./ui";

const SEARCH_DELAY_MS = 400;

function PlaylistDetails({ playlist }: { playlist: PlaylistSummary }) {
  const details = [
    playlist.owner === "" ? null : `von ${playlist.owner}`,
    playlist.songCount === null ? null : `${playlist.songCount} Songs`,
  ].filter((detail) => detail !== null);
  return (
    <>
      {playlist.coverUrl === null ? (
        <span className="w-12 h-12 rounded-lg shrink-0 bg-indigo-800" />
      ) : (
        <img
          src={playlist.coverUrl}
          alt=""
          loading="lazy"
          className="w-12 h-12 rounded-lg shrink-0 object-cover"
        />
      )}
      <span className="flex-1 flex flex-col min-w-0 text-left leading-tight">
        <span className="font-semibold break-words">{playlist.name}</span>
        <span className="text-sm text-indigo-300 break-words">{details.join(" · ")}</span>
      </span>
    </>
  );
}

function PlaylistList({
  playlists,
  onChoose,
}: {
  playlists: PlaylistSummary[];
  onChoose: (playlist: PlaylistSummary) => void;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {playlists.map((playlist) => (
        <li key={playlist.id}>
          <button
            type="button"
            onClick={() => onChoose(playlist)}
            className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-fuchsia-300"
          >
            <PlaylistDetails playlist={playlist} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Note({ children }: { children: string }) {
  return <p className="text-sm text-indigo-300">{children}</p>;
}

/** What a search returned; kept with its query to tell whether it is the current one's. */
type Found = {
  query: string;
  playlists: PlaylistSummary[];
  nextOffset: number | null;
  error: string | null;
};

/** Finds playlists by name; a pasted playlist link is chosen directly. */
function PlaylistSearch({
  accessToken,
  onChoose,
}: {
  accessToken: string;
  onChoose: (playlist: PlaylistSummary) => void;
}) {
  const [text, setText] = useState("");
  const query = useDebounce(text.trim(), SEARCH_DELAY_MS);
  const [found, setFound] = useState<Found | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (query === "") {
      return;
    }
    let superseded = false;
    const failed = (err: unknown) => {
      console.error(err);
      if (!superseded) {
        setFound({ query, playlists: [], nextOffset: null, error: describeSpotifyFailure(err) });
      }
    };
    const linkedId = playlistIdOf(query);
    if (linkedId !== null) {
      fetchPlaylistSummary(accessToken, linkedId)
        .then((playlist) => !superseded && onChoose(playlist))
        .catch(failed);
    } else {
      searchPlaylists(accessToken, query, 0)
        .then((result) => !superseded && setFound({ query, ...result, error: null }))
        .catch(failed);
    }
    return () => {
      superseded = true;
    };
  }, [accessToken, query, onChoose]);

  const current = found !== null && found.query === query ? found : null;

  const loadMore = async (shown: Found, offset: number) => {
    setLoadingMore(true);
    try {
      const more = await searchPlaylists(accessToken, shown.query, offset);
      // Unless another search replaced the shown one meanwhile.
      setFound((latest) =>
        latest === shown
          ? { ...shown, ...more, playlists: [...shown.playlists, ...more.playlists] }
          : latest
      );
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <>
      <input
        type="search"
        aria-label="Playlist suchen oder ihren Link einfügen"
        placeholder="80er-Hits oder der Link einer Playlist"
        value={text}
        onChange={(event) => setText(event.target.value)}
        className={INPUT_CLASSES}
      />
      {query !== "" && current === null && <Note>Suche…</Note>}
      {current !== null && current.error !== null && <Note>{current.error}</Note>}
      {current !== null && current.error === null && current.playlists.length === 0 && (
        <Note>Nichts gefunden.</Note>
      )}
      {current !== null && <PlaylistList playlists={current.playlists} onChoose={onChoose} />}
      {current !== null && current.nextOffset !== null && (
        <QuizButton
          variant="quiet"
          disabled={loadingMore}
          onClick={() => void loadMore(current, current.nextOffset!)}
        >
          {loadingMore ? "Lädt…" : "Mehr"}
        </QuizButton>
      )}
    </>
  );
}

/** The playlists in the user's Spotify library. */
function OwnPlaylists({
  accessToken,
  onChoose,
}: {
  accessToken: string;
  onChoose: (playlist: PlaylistSummary) => void;
}) {
  const [playlists, setPlaylists] = useState<PlaylistSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let canceled = false;
    fetchOwnPlaylists(accessToken)
      .then((own) => !canceled && setPlaylists(own.filter((playlist) => playlist.songCount !== 0)))
      .catch((err: unknown) => {
        console.error(err);
        if (!canceled) {
          setError(describeSpotifyFailure(err));
        }
      });
    return () => {
      canceled = true;
    };
    // Once per opening of the list: a renewed token doesn't change what is in the library.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error !== null) {
    return <Note>{error}</Note>;
  }
  if (playlists === null) {
    return <Note>Lädt…</Note>;
  }
  if (playlists.length === 0) {
    return <Note>Deine Spotify-Bibliothek enthält keine Playlists.</Note>;
  }
  return <PlaylistList playlists={playlists} onChoose={onChoose} />;
}

const SOURCES = [
  { id: "search", label: "Suche" },
  { id: "library", label: "Deine Playlists" },
] as const;
type Source = (typeof SOURCES)[number]["id"];

/**
 * Shows the playlists to play with, whose songs a game draws from all together, and lets the
 * players add another (by searching Spotify, from the library of whoever is logged in, or by
 * pasting a playlist's link into the search) or take one away.
 */
export function PlaylistPicker({
  accessToken,
  chosen,
  onChange,
}: {
  /** Null until logged in to Spotify. */
  accessToken: string | null;
  chosen: PlaylistSummary[];
  onChange: (playlists: PlaylistSummary[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [source, setSource] = useState<Source>("search");
  const chosenList = (
    <ul className="flex flex-col gap-2">
      {chosen.map((playlist) => (
        <li key={playlist.id} className="flex items-center gap-3">
          <PlaylistDetails playlist={playlist} />
          <QuizButton
            variant="quiet"
            aria-label={`„${playlist.name}“ entfernen`}
            onClick={() => onChange(chosen.filter((other) => other.id !== playlist.id))}
          >
            Entfernen
          </QuizButton>
        </li>
      ))}
    </ul>
  );

  if (chosen.length > 0 && !adding) {
    return (
      <>
        {chosenList}
        <QuizButton variant="quiet" onClick={() => setAdding(true)}>
          + Playlist hinzufügen
        </QuizButton>
        {chosen.length > 1 && <Note>Die Songs kommen aus allen Playlists zusammen.</Note>}
      </>
    );
  }
  if (accessToken === null) {
    return (
      <>
        {chosenList}
        <Note>Warte auf Spotify…</Note>
      </>
    );
  }
  const add = (playlist: PlaylistSummary) => {
    // One that is already chosen stays where it is.
    if (!chosen.some((other) => other.id === playlist.id)) {
      onChange([...chosen, playlist]);
    }
    setAdding(false);
  };
  return (
    <>
      {chosenList}
      <div className="flex flex-wrap items-center gap-2">
        {SOURCES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === source}
            onClick={() => setSource(id)}
            className={`min-h-12 px-4 rounded-xl font-semibold ${
              id === source ? "bg-fuchsia-500 text-white" : "bg-indigo-800 hover:bg-indigo-700"
            }`}
          >
            {label}
          </button>
        ))}
        {chosen.length > 0 && (
          <QuizButton variant="quiet" className="ml-auto" onClick={() => setAdding(false)}>
            Keine weitere
          </QuizButton>
        )}
      </div>
      {source === "search" ? (
        <PlaylistSearch accessToken={accessToken} onChoose={add} />
      ) : (
        <OwnPlaylists accessToken={accessToken} onChoose={add} />
      )}
      <Note>
        Playlists, die Spotify selbst erstellt hat, lassen sich nicht verwenden; sie erscheinen hier
        nicht.
      </Note>
    </>
  );
}
