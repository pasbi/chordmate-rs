import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useBlocker, useParams } from "react-router-dom";
import Editor from "../components/Editor";
import SpotifyPlayer from "./SpotifyPlayer";
import useSong from "../hooks/useSong";
import { useBookmarks } from "../hooks/useBookmarks";
import { useSectionAnchors, type SectionAnchor } from "../hooks/useSectionAnchors";
import { useAutoScroll } from "../hooks/useAutoScroll";
import { type DeviceChoiceSetting, useDeviceChoice } from "../hooks/useDeviceChoice";
import { type SectionKey, sectionKeyString } from "../lib/autoScroll.ts";
import { AnchorIcon, type SheetSections } from "./ChordSheet.tsx";
import { FloatingMenu } from "./ContextMenu.tsx";
import { SmallButton } from "./BookmarkMarkers.tsx";
import { formatPrecisePosition, SHIFT_STEP_MS } from "./bookmarkUi.ts";
import { latestOnly } from "../lib/latestOnly.ts";
import type { PlayerHandle, TrackState } from "./SpotifyPlayer.tsx";

import { useAccessToken } from "../hooks/useAccessToken";
import SpotifySearch from "./SpotifySearch.tsx";
import Button from "./Button.tsx";
import type Song from "../types/Song.ts";
import { songLabel } from "../types/Song.ts";
import type { SpotifyTrack } from "../types/SpotifyTrack.ts";
import { Modal } from "./Modal.tsx";
import { Metronome, type MetronomeHandle } from "./Metronome.tsx";
import { useKeepScreenOn } from "../hooks/useKeepScreenOn";
import { useFullscreen } from "../hooks/useFullscreen";
import { type Spelling, wrapTranspose } from "../lib/transpose.ts";
import { isSaveShortcut } from "../lib/isTypingTarget.ts";
import { Popover } from "./Popover.tsx";
import { NavBarPortal } from "./NavBarPortal.tsx";
import { usePlayerVolume } from "../hooks/usePlayerVolume";
import { usePlaybackDevice } from "../hooks/usePlaybackDevice";
import { usePlayback } from "../hooks/usePlayback";
import { useTrackAvailability } from "../hooks/useTrackAvailability";
import { PlaybackDevicePicker } from "./PlaybackDevicePicker.tsx";
import {
  MAX_SHEET_FONT_SIZE,
  MIN_SHEET_FONT_SIZE,
  useSheetFontSize,
} from "../hooks/useSheetFontSize";

function formatTranspose(transpose: number) {
  return transpose === 0 ? "±0" : transpose > 0 ? `+${transpose}` : `−${-transpose}`;
}

/** A group of the song menu's rows, set off from the next by a line. */
function MenuSection({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1">{children}</div>;
}

/**
 * A row of the song menu: an icon naming it (spelled out in its title), its controls, and an
 * optional button at its end. The icons share a narrow column, so that the controls line up.
 */
function MenuRow({
  icon,
  title,
  trailing,
  children,
}: {
  /** null for a row continuing the one above. */
  icon: ReactNode;
  title: string;
  trailing: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[2rem_1fr_auto] items-center gap-2" title={title}>
      <span
        className="self-start min-h-10 flex items-center justify-center text-gray-600 dark:text-gray-300 select-none"
        aria-hidden="true"
      >
        {icon}
      </span>
      <div className="flex items-center gap-2 min-w-0" role="group" aria-label={title}>
        {children}
      </div>
      <div className="self-start">{trailing}</div>
    </div>
  );
}

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 16 16" className="w-4 h-4" fill="currentColor" aria-hidden="true">
      <path d="M2 6h3l4-3.5v11L5 10H2z" />
      <path
        d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.5a6 6 0 0 1 0 9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** A square button showing only an icon; its title says what it does. */
function IconButton({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button variant="secondary" size="icon" title={title} aria-label={title} onClick={onClick}>
      {children}
    </Button>
  );
}

function RefreshIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="w-4 h-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2v3.5H10" />
    </svg>
  );
}

/** Corners pointing out, or in to leave fullscreen. */
function FullscreenIcon({ exit }: { exit: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className="w-4 h-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d={
          exit ? "M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" : "M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4"
        }
      />
    </svg>
  );
}

/** − value +, across the row, for values changed in steps. Quick taps must neither zoom nor select text. */
function StepControl({
  value,
  valueTitle,
  decreaseTitle,
  increaseTitle,
  canDecrease,
  canIncrease,
  onStep,
}: {
  value: string;
  valueTitle: string;
  decreaseTitle: string;
  increaseTitle: string;
  canDecrease: boolean;
  canIncrease: boolean;
  onStep: (step: -1 | 1) => void;
}) {
  return (
    <div className="flex flex-1 items-center gap-2 select-none">
      <Button
        variant="secondary"
        className="flex-1"
        title={decreaseTitle}
        disabled={!canDecrease}
        onClick={() => onStep(-1)}
      >
        −
      </Button>
      <span className="w-14 shrink-0 text-center tabular-nums" title={valueTitle}>
        {value}
      </span>
      <Button
        variant="secondary"
        className="flex-1"
        title={increaseTitle}
        disabled={!canIncrease}
        onClick={() => onStep(1)}
      >
        +
      </Button>
    </div>
  );
}

/** Shifts the sheet's chords by semitones, e.g. to match the recording. Saved with the song. */
function TransposeControl({
  transpose,
  onChange,
}: {
  transpose: number;
  onChange: (transpose: number) => Promise<void>;
}) {
  const step = (semitones: -1 | 1) =>
    onChange(wrapTranspose(transpose + semitones)).catch((err: unknown) => {
      console.error(err);
      window.alert("Saving the transposition failed.");
    });
  return (
    <StepControl
      value={formatTranspose(wrapTranspose(transpose))}
      valueTitle="Semitones"
      decreaseTitle="Transpose down a semitone"
      increaseTitle="Transpose up a semitone"
      canDecrease={true}
      canIncrease={true}
      onStep={(semitones) => void step(semitones)}
    />
  );
}

/** While mounted (in edit mode), Ctrl+S saves and finishes editing, like Done. */
function SaveShortcut({ onSave }: { onSave: () => Promise<void> }) {
  const latestOnSave = useRef(onSave);
  useEffect(() => {
    latestOnSave.current = onSave;
  });
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (isSaveShortcut(event)) {
        event.preventDefault();
        void latestOnSave.current();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  return null;
}

/** The note names in the order a tap cycles through them, each with how it shows. */
const SPELLINGS: { spelling: Spelling; label: string; description: string }[] = [
  { spelling: "common", label: "♯♭", description: "common names: C♯, E♭, F♯, A♭, B♭" },
  { spelling: "sharps", label: "♯", description: "sharps only: C♯, D♯, F♯, G♯, A♯" },
  { spelling: "flats", label: "♭", description: "flats only: D♭, E♭, G♭, A♭, B♭" },
];

/**
 * How the chords write black-key notes, chosen per song rather than guessed from a key: many
 * songs change keys, and Ultimate Guitar writes sharps throughout. Shows the current choice; a
 * tap moves on to the next.
 */
function SpellingButton({
  spelling,
  onChange,
}: {
  spelling: Spelling;
  onChange: (spelling: Spelling) => Promise<void>;
}) {
  const index = SPELLINGS.findIndex((choice) => choice.spelling === spelling);
  const current = SPELLINGS[index];
  const next = SPELLINGS[(index + 1) % SPELLINGS.length];
  const advance = () =>
    onChange(next.spelling).catch((err: unknown) => {
      console.error(err);
      window.alert("Saving the note names failed.");
    });
  return (
    <Button
      variant="secondary"
      className="flex-1 whitespace-nowrap"
      title={`Note names: ${current.description}. Tap for ${next.description}.`}
      onClick={() => void advance()}
    >
      {current.label}
    </Button>
  );
}

/** How long the offer to switch auto-scroll on stays. */
const AUTO_SCROLL_OFFER_MS = 5000;

/** Auto-scroll is switched on and off per device. */
const AUTO_SCROLL: DeviceChoiceSetting<"on" | "off"> = {
  storageKey: "chordmate.autoScroll",
  choices: ["on", "off"],
  defaultValue: "off",
};

/** A heading's menu: which section, where, and the playback position when it was opened. */
interface SectionMenuState {
  section: SectionKey;
  /** The sheet's first section, which may start right at the song's start. */
  first: boolean;
  x: number;
  y: number;
  /** Null while nothing is loaded. */
  positionMs: number | null;
}

function reportAnchorFailure(err: unknown) {
  console.error(err);
  window.alert("Saving where the section starts failed.");
}

/**
 * A section heading's menu: anchor the section to the playback position when the menu opened
 * (held, so that the moment of the tap counts, not of the choice); once set, fine-tune its start (each
 * step plays from the new start), jump there, or remove it.
 */
function SectionMenu({
  menu,
  anchor,
  onSet,
  onRemove,
  onJump,
  onClose,
}: {
  menu: SectionMenuState;
  anchor: SectionAnchor | null;
  onSet: (positionMs: number) => Promise<unknown>;
  onRemove: (anchor: SectionAnchor) => void;
  onJump: (positionMs: number) => void;
  onClose: () => void;
}) {
  // Fine-tuned here first, so that quick presses build on each other without waiting for saving.
  const [startMs, setStartMs] = useState(anchor?.positionMs ?? null);
  // Of quick steps, only the newest start is saved (each jump likewise, see SpotifyPlayer).
  const [save] = useState(() => latestOnly(reportAnchorFailure));
  const { positionMs } = menu;
  const shift = (from: number, deltaMs: number) => {
    const shifted = Math.max(from + deltaMs, 0);
    setStartMs(shifted);
    save(() => onSet(shifted).then(() => undefined));
    onJump(shifted);
  };
  const anchorAndClose = (newStartMs: number) => {
    onSet(newStartMs).catch(reportAnchorFailure);
    onClose();
  };
  return (
    <FloatingMenu
      x={menu.x}
      y={menu.y}
      role="dialog"
      label={menu.section.heading}
      onClose={onClose}
    >
      <p className="px-4 pt-1 pb-2 text-xs font-semibold text-gray-600 dark:text-gray-400">
        {menu.section.heading}
      </p>
      <div className="px-2 py-1 flex gap-1">
        {positionMs === null ? (
          <p className="flex-1 px-2 py-1 text-sm text-gray-600 dark:text-gray-400">
            Play the song to anchor this section.
          </p>
        ) : (
          <button
            type="button"
            onClick={() => anchorAndClose(positionMs)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-blue-500 hover:bg-blue-600 active:bg-blue-700 text-white text-sm font-medium tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            <AnchorIcon />
            Anchor to {formatPrecisePosition(positionMs)}
          </button>
        )}
        {/* Many songs' first section starts right away; no need to catch that moment. */}
        {menu.first && (
          <SmallButton title="Anchor to the song's start" onClick={() => anchorAndClose(0)}>
            <span className="text-sm tabular-nums">0:00</span>
          </SmallButton>
        )}
      </div>
      {anchor && startMs !== null && (
        <div className="px-2 py-1 flex items-center gap-1 select-none">
          <SmallButton
            title={`${SHIFT_STEP_MS / 1000} s earlier`}
            onClick={() => shift(startMs, -SHIFT_STEP_MS)}
          >
            −
          </SmallButton>
          <span className="min-w-[6ch] text-center text-sm tabular-nums">
            {formatPrecisePosition(startMs)}
          </span>
          <SmallButton
            title={`${SHIFT_STEP_MS / 1000} s later`}
            onClick={() => shift(startMs, SHIFT_STEP_MS)}
          >
            +
          </SmallButton>
          <span className="flex-1" />
          <SmallButton title="Jump here" onClick={() => onJump(startMs)}>
            ▶
          </SmallButton>
          <SmallButton
            title="Remove"
            onClick={() => {
              onRemove(anchor);
              onClose();
            }}
          >
            🗑
          </SmallButton>
        </div>
      )}
    </FloatingMenu>
  );
}

/** Lines with an arrow down: the sheet moves on by itself. */
function AutoScrollIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="w-4 h-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 3h7M2 7h7M2 11h5M13 3v10M10.5 10.5 13 13l2.5-2.5" />
    </svg>
  );
}

function PencilIcon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden="true">
      <path d="M11.7 1.3a1 1 0 0 1 1.4 0l1.6 1.6a1 1 0 0 1 0 1.4l-8.4 8.4-3.6 1.1 1.1-3.6z" />
    </svg>
  );
}

function isNewSong(song?: Song) {
  if (!song) {
    return false;
  }
  const hasLabel = ((song?.artist ?? "") + (song?.title ?? "")).trim().length > 0;
  const hasSpotifyTrack = (song?.spotifyTrack?.length ?? 0) > 0;
  return !hasLabel || !hasSpotifyTrack;
}

/** Asks the browser to confirm before closing or reloading the page while `active`. */
function useWarnBeforeUnload(active: boolean) {
  useEffect(() => {
    if (!active) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
}

export default function SongDetail() {
  const { id: idString } = useParams<{ id: string }>();
  const id = parseInt(idString!);
  const {
    song,
    loading,
    error,
    saveContent,
    saveTrack,
    saveSongMeta,
    saveTranspose,
    saveSpelling,
  } = useSong(id);
  const bookmarks = useBookmarks(id, song?.spotifyTrack ?? "");
  // null while the sheet has not been edited since the last save.
  const [editedContent, setEditedContent] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const { volume, setVolume } = usePlayerVolume();
  const { fontSize, setFontSize } = useSheetFontSize();
  const fullscreen = useFullscreen();
  const { accessToken, status: accessTokenStatus } = useAccessToken();
  const playbackDevice = usePlaybackDevice(accessToken);
  const trackAvailability = useTrackAvailability(
    accessToken,
    song?.spotifyTrack ? `spotify:track:${song.spotifyTrack}` : null
  );
  const { playback, error: playerError } = usePlayback(
    accessToken,
    playbackDevice.remote,
    playbackDevice.targetDeviceId
  );
  const [editMode, setEditMode] = useState(false);
  const hasUnsavedChanges = editedContent !== null && editedContent !== song?.content;
  useWarnBeforeUnload(hasUnsavedChanges);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsavedChanges && currentLocation.pathname !== nextLocation.pathname
  );
  useKeepScreenOn(true);

  // Auto-scroll: the sheet follows the music along its anchored sections (see useAutoScroll).
  const sectionAnchors = useSectionAnchors(id, song?.spotifyTrack ?? "");
  // One state per device: the ☰ menu's button switches it on and off; so do, on the way,
  // scrolling by hand (off) and the offer below or a heading's ▶ (on).
  const autoScrollSetting = useDeviceChoice(AUTO_SCROLL);
  const autoScrollOn = autoScrollSetting.value === "on";
  const setAutoScroll = autoScrollSetting.setValue;
  // The offer to switch it on, shown for a while from when it was made (null: not shown).
  const [autoScrollOfferedAt, setAutoScrollOfferedAt] = useState<number | null>(null);
  const offerAutoScroll = useCallback(() => setAutoScrollOfferedAt(performance.now()), []);
  useEffect(() => {
    if (autoScrollOfferedAt === null) {
      return;
    }
    const timer = window.setTimeout(() => setAutoScrollOfferedAt(null), AUTO_SCROLL_OFFER_MS);
    return () => window.clearTimeout(timer);
  }, [autoScrollOfferedAt]);
  const switchOnAutoScroll = () => {
    setAutoScroll("on");
    setAutoScrollOfferedAt(null);
  };
  const switchOffAutoScroll = useCallback(() => {
    setAutoScroll("off");
    offerAutoScroll();
  }, [setAutoScroll, offerAutoScroll]);
  /** The menu's switch. Switching off there makes no offer: it was just declined. */
  const toggleAutoScroll = () => {
    setAutoScroll(autoScrollOn ? "off" : "on");
    setAutoScrollOfferedAt(null);
  };
  // The offer only shows while the song plays, and is made again when it starts playing.
  const [trackState, setTrackState] = useState<TrackState>("unloaded");
  const playing = trackState === "playing";
  const onTrackStateChange = useCallback(
    (newState: TrackState) => {
      setTrackState(newState);
      if (newState === "playing" && !autoScrollOn) {
        offerAutoScroll();
      }
    },
    [autoScrollOn, offerAutoScroll]
  );
  const playerHandle = useRef<PlayerHandle>(null);
  const sheetScrollRef = useRef<HTMLDivElement>(null);
  const [sectionMenu, setSectionMenu] = useState<SectionMenuState | null>(null);
  // Not while a heading's menu is open: it closes when the sheet scrolls.
  const currentSection = useAutoScroll({
    active: autoScrollOn && !editMode && sectionMenu === null,
    containerRef: sheetScrollRef,
    player: playerHandle,
    anchors: sectionAnchors.byKey,
    onManualScroll: switchOffAutoScroll,
  });

  const metronomeRef = useRef<MetronomeHandle>(null);
  useEffect(() => {
    metronomeRef?.current?.setBpm(song?.bpm ?? 120);
  }, [song]);

  // Decide on edit mode once per song, not on every refetch: saving refetches the song,
  // and that must not end editing.
  const initializedSongId = useRef<number | null>(null);
  useEffect(() => {
    if (!song || initializedSongId.current === song.id) {
      return;
    }
    initializedSongId.current = song.id;
    const isNew = isNewSong(song);
    queueMicrotask(() => {
      setSearchOpen(isNew);
      setEditMode(isNew);
    });
  }, [song]);

  if (loading) return <p>Loading...</p>;
  if (error) return <p>Error: {error.message}</p>;
  if (!song) return <p>Song not found</p>;

  const currentBpm = () => metronomeRef.current?.getBpm() ?? song.bpm;

  /** Saves the edited sheet and a changed BPM. Returns whether saving succeeded. */
  const saveEdits = async () => {
    try {
      if (editedContent !== null && hasUnsavedChanges) {
        await saveContent(editedContent);
      }
      const bpm = currentBpm();
      if (bpm !== song.bpm) {
        await saveSongMeta(song.title, [song.artist], song.albumArtUrl, bpm);
      }
      setEditedContent(null);
      return true;
    } catch (err) {
      console.error(err);
      window.alert("Saving the song failed. Your changes are still in the editor.");
      return false;
    }
  };

  const finishEditing = async () => {
    if (await saveEdits()) {
      setEditMode(false);
    }
  };

  const saveAndLeave = async () => {
    if (await saveEdits()) {
      blocker.proceed?.();
    }
  };

  /** Links the track and takes over its title, artists and album art. */
  const selectTrack = async (track: SpotifyTrack) => {
    await saveTrack(track.id);
    await saveSongMeta(track.name, track.artists, track.albumArt ?? null, currentBpm());
  };

  const albumArtUrl = song.albumArtUrl;

  /** Moves playback to a section's start and plays; the sheet follows from there. */
  const jumpTo = (positionMs: number) => {
    switchOnAutoScroll();
    playerHandle.current?.jumpTo(positionMs);
  };
  const readPositionMs = () => playerHandle.current?.now()?.positionMs ?? null;
  /** Sets a section to start at the current playback position. */
  const startNow = (section: SectionKey) => {
    const positionMs = readPositionMs();
    if (positionMs === null) {
      window.alert("Play the song to set where this section starts.");
      return;
    }
    sectionAnchors.set(section, positionMs).catch(reportAnchorFailure);
  };
  const sheetSections: SheetSections = {
    anchors: sectionAnchors.byKey,
    onOpenMenu: (section, first, x, y) =>
      setSectionMenu({ section, first, x, y, positionMs: readPositionMs() }),
    onJump: jumpTo,
    showControls: (song?.spotifyTrack ?? "") !== "",
    // Anchoring takes the playback position, so only while the track is loaded (also paused).
    offerAnchorNow: trackState !== "unloaded",
    onStartNow: startNow,
    readPositionMs,
    current: autoScrollOn && !editMode ? currentSection : null,
  };
  /** Removes all section starts of the track, e.g. to sync the song anew. */
  const clearSectionStarts = () => {
    const count = sectionAnchors.byKey.size;
    if (window.confirm(`Clear all ${count} anchors of this song?`)) {
      sectionAnchors.removeAll().catch(reportAnchorFailure);
    }
  };

  // Everything but playing and the sheet itself lives in one menu, so that the title bar keeps
  // room for the title. The metronome stays mounted while the menu is closed: it keeps running,
  // and the BPM is read from and written to it.
  const menu = (
    <Popover
      label="Song menu"
      renderTrigger={(toggle, open) => (
        <Button
          variant="secondary"
          size="icon"
          title="Menu"
          aria-expanded={open}
          onClick={() => {
            if (!open) {
              void playbackDevice.refreshDevices();
            }
            toggle();
          }}
        >
          ☰
        </Button>
      )}
    >
      {(close) => (
        <div className="w-64 max-w-[calc(100vw-2rem)] flex flex-col divide-y divide-gray-200 dark:divide-gray-700">
          {/* Actions first, apart from the settings below. */}
          <MenuSection>
            <div className="flex gap-2">
              {fullscreen.supported && (
                <Button
                  variant="secondary"
                  className="flex-1"
                  title={fullscreen.active ? "Exit fullscreen" : "Fullscreen"}
                  aria-label={fullscreen.active ? "Exit fullscreen" : "Fullscreen"}
                  onClick={fullscreen.toggle}
                >
                  <FullscreenIcon exit={fullscreen.active} />
                </Button>
              )}
              {!editMode && (
                <Button
                  variant="secondary"
                  className="flex-1"
                  title="Edit the sheet"
                  aria-label="Edit the sheet"
                  onClick={() => {
                    close();
                    setEditMode(true);
                  }}
                >
                  <PencilIcon className="w-4 h-4" />
                </Button>
              )}
              {!editMode && song.spotifyTrack !== "" && (
                <Button
                  variant={autoScrollOn ? "primary" : "secondary"}
                  className="flex-1"
                  title={
                    autoScrollOn
                      ? "Auto-scroll is on: the sheet follows the music. Tap to switch it off."
                      : "Auto-scroll is off. Tap to let the sheet follow the music."
                  }
                  aria-label="Auto-scroll"
                  aria-pressed={autoScrollOn}
                  onClick={toggleAutoScroll}
                >
                  <AutoScrollIcon />
                </Button>
              )}
              <SpellingButton spelling={song.spelling} onChange={saveSpelling} />
            </div>
            {/* Rarely needed, and not undoable: only while editing, and modest. */}
            {editMode && sectionAnchors.byKey.size > 0 && (
              <button
                type="button"
                onClick={clearSectionStarts}
                title="Remove where every section of this song starts, e.g. to sync it anew"
                className="self-start px-1 rounded text-sm text-red-600 dark:text-red-400 hover:underline focus-visible:outline-2 focus-visible:outline-blue-500"
              >
                Clear all anchors
              </button>
            )}
          </MenuSection>
          <MenuSection>
            <MenuRow
              icon={<SpeakerIcon />}
              title="Play on"
              trailing={
                <IconButton
                  title="Refresh the device list"
                  onClick={() => void playbackDevice.refreshDevices()}
                >
                  <RefreshIcon />
                </IconButton>
              }
            >
              <span className="text-sm font-medium select-none">Play on</span>
            </MenuRow>
            <MenuRow icon={null} title="Devices" trailing={null}>
              <PlaybackDevicePicker
                devices={playbackDevice.devices}
                targetName={playbackDevice.targetName}
                ownApp={playbackDevice.ownApp}
                browserCanPlay={playbackDevice.browserCanPlay}
                onSelect={playbackDevice.setTargetName}
              />
            </MenuRow>
            <MenuRow icon={null} title="Volume" trailing={null}>
              <input
                type="range"
                min="0"
                max="100"
                value={volume}
                aria-label="Volume"
                onChange={(e) => setVolume(Number(e.target.value))}
                className="flex-1 min-w-0"
              />
              <span className="min-w-[4.5ch] shrink-0 text-right text-sm tabular-nums select-none">
                {volume}%
              </span>
            </MenuRow>
          </MenuSection>
          <MenuSection>
            <MenuRow
              icon={<span className="font-semibold">Aa</span>}
              title="Font size"
              trailing={null}
            >
              <StepControl
                value={`${fontSize}px`}
                valueTitle="Font size"
                decreaseTitle="Smaller"
                increaseTitle="Larger"
                canDecrease={fontSize > MIN_SHEET_FONT_SIZE}
                canIncrease={fontSize < MAX_SHEET_FONT_SIZE}
                onStep={(step) => setFontSize(fontSize + step)}
              />
            </MenuRow>
            <MenuRow
              icon={<span className="font-semibold">♯♭</span>}
              title="Transpose"
              trailing={null}
            >
              <TransposeControl transpose={song.transpose} onChange={saveTranspose} />
            </MenuRow>
          </MenuSection>
          <MenuSection>
            <MenuRow icon={<span className="text-xl">♩</span>} title="Metronome" trailing={null}>
              <Metronome ref={metronomeRef} />
            </MenuRow>
          </MenuSection>
        </div>
      )}
    </Popover>
  );

  const songTitle = (titleSuffix: ReactNode) => (
    <span className="block leading-tight">
      <span className="flex items-center gap-1">
        <span className="font-semibold truncate">{song.title || "Untitled"}</span>
        {titleSuffix}
      </span>
      <span className="block text-xs truncate text-gray-600 dark:text-gray-400">{song.artist}</span>
    </span>
  );

  // Lives in the navigation bar to save vertical space; the popovers open below the bar.
  const toolbar = (
    <NavBarPortal>
      {albumArtUrl && (
        // Hidden on phones, where the title needs the space.
        <img
          className="hidden sm:block w-9 h-9 rounded object-cover shrink-0"
          src={albumArtUrl}
          alt="Album art"
        />
      )}
      {editMode ? (
        // In edit mode, title and artist link a different Spotify track; there is no room for a
        // separate button in the bar.
        <button
          type="button"
          title="Change Spotify track"
          onClick={() => setSearchOpen(true)}
          className="flex-1 min-w-0 text-left rounded px-1 -mx-1 hover:bg-gray-100 dark:hover:bg-gray-800 focus-visible:outline-2 focus-visible:outline-blue-500"
        >
          {songTitle(
            <PencilIcon className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
          )}
        </button>
      ) : (
        <div className="flex-1 min-w-0">{songTitle(null)}</div>
      )}
      {editMode && <SaveShortcut onSave={finishEditing} />}
      {editMode && (
        <Button variant="success" title="Save and finish editing (Ctrl+S)" onClick={finishEditing}>
          {hasUnsavedChanges ? "Save" : "Done"}
        </Button>
      )}
      {menu}
    </NavBarPortal>
  );

  return (
    <div className="flex flex-col h-full">
      {toolbar}
      <div className="shrink-0 flex flex-col gap-2 px-2 py-1.5 md:px-4 border-b border-gray-200 dark:border-gray-700">
        <SpotifyPlayer
          trackId={song.spotifyTrack}
          replacementTrackUri={trackAvailability.replacementUri}
          trackPlayable={trackAvailability.playable}
          bookmarks={bookmarks}
          enableShortcuts={!editMode}
          volume={volume}
          playback={playback}
          accessTokenStatus={accessTokenStatus}
          deviceProblem={playbackDevice.problem}
          playerError={playerError}
          handleRef={playerHandle}
          onTrackStateChange={onTrackStateChange}
          targetDeviceName={playbackDevice.targetLabel}
        />
      </div>
      <div className="relative flex-1 min-h-0 p-1 md:p-3">
        <Editor
          key={song.id}
          content={song.content}
          onUpdate={setEditedContent}
          editable={editMode}
          fontSize={fontSize}
          transpose={song.transpose}
          spelling={song.spelling}
          sections={sheetSections}
          scrollRef={sheetScrollRef}
          // The Spotify search has the keyboard while it is open (e.g. right after an import).
          focusAtStart={editMode && !searchOpen}
        />
        {autoScrollOfferedAt !== null && playing && !autoScrollOn && !editMode && (
          <button
            type="button"
            onClick={switchOnAutoScroll}
            title="Let the sheet follow the music"
            className="absolute bottom-4 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 px-4 py-2 rounded-full shadow-lg bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            <AutoScrollIcon />
            Auto-scroll
          </button>
        )}
      </div>
      {sectionMenu && (
        <SectionMenu
          menu={sectionMenu}
          anchor={sectionAnchors.byKey.get(sectionKeyString(sectionMenu.section)) ?? null}
          onSet={(positionMs) => sectionAnchors.set(sectionMenu.section, positionMs)}
          onRemove={(anchor) => sectionAnchors.remove(anchor).catch(reportAnchorFailure)}
          onJump={jumpTo}
          onClose={() => setSectionMenu(null)}
        />
      )}

      {searchOpen && (
        <SpotifySearch
          initialQuery={songLabel(song)}
          onSelect={selectTrack}
          onClose={() => setSearchOpen(false)}
        />
      )}
      {blocker.state === "blocked" && (
        <Modal label="Unsaved changes" onClose={() => blocker.reset()}>
          <div className="p-4 flex flex-col gap-4">
            <h2 className="text-lg font-semibold">Save your changes?</h2>
            <p className="text-gray-700 dark:text-gray-300">
              You are leaving “{song.title || "Untitled"}” with unsaved changes to the sheet.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => blocker.reset()}>
                Keep editing
              </Button>
              <Button variant="danger" onClick={() => blocker.proceed()}>
                Discard
              </Button>
              <Button variant="success" onClick={saveAndLeave}>
                Save
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
