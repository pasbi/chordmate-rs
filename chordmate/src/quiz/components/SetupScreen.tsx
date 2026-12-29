import type { SpotifyDevice } from "../../lib/spotifyApi";
import {
  GAME_MODES,
  type GameMode,
  QUESTION_SETS,
  type QuestionSet,
  MAX_PLAYERS,
  MAX_SONGS_PER_PLAYER,
  type QuizSettings,
  SHORTEST_SECONDS,
  SNIPPET_SECONDS,
} from "../hooks/useQuizSettings";
import { BONUS_RULES, type BonusRule } from "../lib/buzzer";
import { CATEGORIES, CATEGORY_INFO, type Category } from "../lib/categories";
import { playerColors } from "../lib/players";
import { PlaylistPicker } from "./PlaylistPicker";
import { Card, INPUT_CLASSES, QuizButton } from "./ui";

function PlayerNames({
  players,
  onChange,
}: {
  players: string[];
  onChange: (players: string[]) => void;
}) {
  const rename = (index: number, name: string) =>
    onChange(players.map((player, i) => (i === index ? name : player)));
  return (
    <div className="flex flex-col gap-2">
      {players.map((player, index) => (
        <div key={index} className="flex items-center gap-2">
          <span className={`w-4 h-4 shrink-0 rounded-full ${playerColors(index).strong}`} />
          <input
            aria-label={`Name von Spieler ${index + 1}`}
            value={player}
            onChange={(event) => rename(index, event.target.value)}
            className={`${INPUT_CLASSES} flex-1 min-w-0`}
          />
          {players.length > 1 && (
            <QuizButton
              variant="quiet"
              aria-label={`Spieler ${index + 1} entfernen`}
              onClick={() => onChange(players.filter((_, i) => i !== index))}
            >
              ✕
            </QuizButton>
          )}
        </div>
      ))}
      {players.length < MAX_PLAYERS && (
        <QuizButton
          variant="quiet"
          className="self-start"
          onClick={() => onChange([...players, `Spieler ${players.length + 1}`])}
        >
          + Spieler hinzufügen
        </QuizButton>
      )}
    </div>
  );
}

/** A number chosen from `choices` (in rising order) with a slider, its value shown beside it. */
function Slider<T extends number>({
  label,
  choices,
  value,
  format,
  onChange,
}: {
  label: string;
  choices: readonly T[];
  value: T | number;
  format: (value: number) => string;
  onChange: (value: T) => void;
}) {
  // A stored value that is no longer among the choices shows as the nearest one below it.
  const index = Math.max(choices.filter((choice) => choice <= value).length - 1, 0);
  return (
    <label className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="w-full sm:w-40 text-indigo-200">{label}</span>
      <input
        type="range"
        min={0}
        max={choices.length - 1}
        step={1}
        value={index}
        aria-valuetext={format(choices[index])}
        onChange={(event) => onChange(choices[Number(event.target.value)])}
        className="flex-1 min-w-0 h-10 accent-fuchsia-400"
      />
      <output className="w-14 text-right text-lg font-semibold tabular-nums">
        {format(choices[index])}
      </output>
    </label>
  );
}

const MODE_LABELS: Record<GameMode, string> = { turns: "Reihum", buzzer: "Buzzer" };
const MODE_DESCRIPTIONS: Record<GameMode, string> = {
  turns: "Die Spieler sind reihum dran; jede Frage gehört einem Spieler.",
  buzzer: "Alle spielen gleichzeitig, jeder mit einem Buzzer; wer zuerst buzzert, antwortet.",
};

const QUESTION_LABELS: Record<QuestionSet, string> = {
  classic: "Song, Interpret, Jahr",
  categories: "Kategorien",
};
const QUESTION_DESCRIPTIONS: Record<QuestionSet, string> = {
  classic:
    "Bei jedem Song wird nach allen dreien gefragt. Mit Buzzern: Wer zuerst buzzert, nennt den Song, dann raten alle Interpret und Jahr.",
  categories:
    "Ein Glücksrad bestimmt jede Frage: Song, Interpret, Jahr, ein Moment eines Songs, Songs zum Ordnen oder ein Albumcover, das schärfer wird. Jeweils zehn Punkte.",
};

const BONUS_RULE_LABELS: Record<BonusRule, string> = {
  rotate: "Alle reihum",
  winnerLast: "Wer den Song genannt hat",
  trailingLast: "Wer die wenigsten Punkte hat",
};
const BONUS_RULE_DESCRIPTIONS: Record<BonusRule, string> = {
  rotate:
    "Als Letzter zu raten ist ein Vorteil, weil man die früheren Tipps sieht. Wer anfängt, rückt mit jedem Song eins weiter.",
  winnerLast:
    "Als Letzter zu raten ist ein Vorteil, weil man die früheren Tipps sieht. Wer den Song nennt, verdient ihn sich.",
  trailingLast:
    "Als Letzter zu raten ist ein Vorteil, weil man die früheren Tipps sieht. Der Führende rät zuerst, der Spieler mit den wenigsten Punkten zuletzt.",
};

/** Which categories are on the wheel: any of them, but at least one. */
function CategoryChoice({
  chosen,
  onChange,
}: {
  chosen: readonly Category[];
  onChange: (chosen: Category[]) => void;
}) {
  const toggled = (category: Category) =>
    CATEGORIES.filter((known) => (known === category) !== chosen.includes(known));
  return (
    // A row of its own, its fields sharing the width: six buttons fit beside no label.
    <div className="flex flex-col gap-2">
      <span className="text-indigo-200">Auf dem Rad</span>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {CATEGORIES.map((category) => {
          const on = chosen.includes(category);
          return (
            <button
              key={category}
              type="button"
              aria-pressed={on}
              // The last one stays: a wheel needs something on it.
              disabled={on && chosen.length === 1}
              onClick={() => onChange(toggled(category))}
              className={`min-h-12 px-2 rounded-xl font-semibold ${
                on ? "bg-fuchsia-500 text-white" : "bg-indigo-800 hover:bg-indigo-700"
              }`}
            >
              {CATEGORY_INFO[category].onWheel}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const SONGS_PER_PLAYER = Array.from({ length: MAX_SONGS_PER_PLAYER }, (_, index) => index + 1);

export type DeviceChoice = {
  /** The devices to choose from besides this one; null while loading. */
  devices: SpotifyDevice[] | null;
  /** The chosen device's name; null for this device. */
  targetName: string | null;
  /** How "this device" plays: in this browser, or through its Spotify app. */
  thisDeviceDetail: string;
  onSelect: (name: string | null) => void;
  onRefresh: () => void;
};

function DeviceSelect({
  devices,
  targetName,
  thisDeviceDetail,
  onSelect,
  onRefresh,
}: DeviceChoice) {
  const names = (devices ?? []).map((device) => device.name);
  // A chosen device that is off for now stays listed, so that it stays chosen.
  const listed = targetName === null || names.includes(targetName) ? names : [...names, targetName];
  return (
    <div className="flex gap-2">
      <select
        aria-label="Wiedergabe auf"
        value={targetName ?? ""}
        onChange={(event) => onSelect(event.target.value === "" ? null : event.target.value)}
        className={`${INPUT_CLASSES} flex-1 min-w-0`}
      >
        <option value="">Dieses Gerät ({thisDeviceDetail})</option>
        {listed.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <QuizButton variant="quiet" aria-label="Erneut nach Geräten suchen" onClick={onRefresh}>
        ↻
      </QuizButton>
    </div>
  );
}

export function SetupScreen({
  settings,
  onChange,
  seed,
  playedSeed,
  onSeedChange,
  onNewSeed,
  device,
  accessToken,
  problem,
  loading,
  canStart,
  onStart,
}: {
  settings: QuizSettings;
  onChange: (changes: Partial<QuizSettings>) => void;
  /** What the next game's randomness follows from (see lib/random.ts). */
  seed: string;
  /** The seed of the game last started, if any. */
  playedSeed: string | null;
  onSeedChange: (seed: string) => void;
  onNewSeed: () => void;
  device: DeviceChoice;
  /** Null until logged in to Spotify. */
  accessToken: string | null;
  /** Why the game can't start, or what went wrong starting it. */
  problem: string | null;
  loading: boolean;
  canStart: boolean;
  onStart: () => void;
}) {
  const withCategories = settings.questions === "categories";
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onStart();
      }}
    >
      <Card title="Playlist">
        <PlaylistPicker
          accessToken={accessToken}
          chosen={settings.playlist}
          onChoose={(playlist) => onChange({ playlist })}
        />
      </Card>
      <Card title="Spieler">
        <PlayerNames players={settings.players} onChange={(players) => onChange({ players })} />
      </Card>
      <Card title="Spiel">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-full sm:w-40 text-indigo-200">Modus</span>
          {GAME_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={mode === settings.mode}
              onClick={() => onChange({ mode })}
              className={`min-h-12 px-4 rounded-xl font-semibold ${
                mode === settings.mode
                  ? "bg-fuchsia-500 text-white"
                  : "bg-indigo-800 hover:bg-indigo-700"
              }`}
            >
              {MODE_LABELS[mode]}
            </button>
          ))}
        </div>
        <p className="text-sm text-indigo-300">{MODE_DESCRIPTIONS[settings.mode]}</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-full sm:w-40 text-indigo-200">Fragen</span>
          {QUESTION_SETS.map((questions) => (
            <button
              key={questions}
              type="button"
              aria-pressed={questions === settings.questions}
              onClick={() => onChange({ questions })}
              className={`min-h-12 px-4 rounded-xl font-semibold ${
                questions === settings.questions
                  ? "bg-fuchsia-500 text-white"
                  : "bg-indigo-800 hover:bg-indigo-700"
              }`}
            >
              {QUESTION_LABELS[questions]}
            </button>
          ))}
        </div>
        <p className="text-sm text-indigo-300">{QUESTION_DESCRIPTIONS[settings.questions]}</p>
        {withCategories && (
          <CategoryChoice
            chosen={settings.categories}
            onChange={(categories) => onChange({ categories })}
          />
        )}
        {settings.mode === "buzzer" && (
          <>
            <label className="flex flex-wrap items-center gap-2">
              <span className="w-full sm:w-40 text-indigo-200">
                {withCategories ? "Rät das Jahr zuletzt" : "Rät Interpret und Jahr zuletzt"}
              </span>
              <select
                value={settings.bonusRule}
                onChange={(event) =>
                  onChange({
                    bonusRule: BONUS_RULES.find((rule) => rule === event.target.value),
                  })
                }
                className={`${INPUT_CLASSES} flex-1 min-w-0`}
              >
                {BONUS_RULES.map((rule) => (
                  <option key={rule} value={rule}>
                    {BONUS_RULE_LABELS[rule]}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-sm text-indigo-300">{BONUS_RULE_DESCRIPTIONS[settings.bonusRule]}</p>
          </>
        )}
        <Slider
          label={withCategories ? "Runden" : "Songs pro Spieler"}
          choices={SONGS_PER_PLAYER}
          value={settings.songsPerPlayer}
          format={String}
          onChange={(songsPerPlayer) => onChange({ songsPerPlayer })}
        />
        <Slider
          label={settings.mode === "buzzer" ? "Song läuft" : "Länge des Ausschnitts"}
          choices={SNIPPET_SECONDS}
          value={settings.snippetSeconds}
          format={(seconds) => `${seconds} s`}
          onChange={(snippetSeconds) => onChange({ snippetSeconds })}
        />
        {withCategories && (
          <Slider
            label="„Nur ein Moment“ dauert"
            choices={SHORTEST_SECONDS}
            value={settings.shortestSeconds}
            // Always with its tenths ("2,0 s"): the number keeps its width while it is dragged.
            format={(seconds) => `${seconds.toLocaleString("de", { minimumFractionDigits: 1 })} s`}
            onChange={(shortestSeconds) => onChange({ shortestSeconds })}
          />
        )}
      </Card>
      <Card title="Seed">
        <div className="flex gap-2">
          <input
            aria-label="Seed"
            value={seed}
            onChange={(event) => onSeedChange(event.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={`${INPUT_CLASSES} flex-1 min-w-0 font-mono`}
          />
          <QuizButton variant="quiet" onClick={onNewSeed}>
            Neu
          </QuizButton>
        </div>
        <p className="text-sm text-indigo-300">
          Bestimmt die Songs, ihre Reihenfolge und das Rad. Er ist bei jedem Spiel neu; derselbe
          Seed mit derselben Playlist und denselben Einstellungen ergibt wieder dasselbe Spiel. Ein
          eingetippter Seed bleibt in der Adresse der Seite, sodass der Link zu diesem Spiel führt.
        </p>
        {playedSeed !== null && playedSeed !== seed && (
          <QuizButton variant="quiet" onClick={() => onSeedChange(playedSeed)}>
            Letztes Spiel noch einmal spielen ({playedSeed})
          </QuizButton>
        )}
      </Card>
      <Card title="Wiedergabe auf">
        <DeviceSelect {...device} />
      </Card>
      {problem !== null && (
        <p
          role="alert"
          className="px-4 py-3 rounded-xl bg-rose-950 ring-1 ring-rose-700 text-rose-100"
        >
          {problem}
        </p>
      )}
      <QuizButton
        variant="primary"
        type="submit"
        disabled={!canStart || loading}
        className="text-lg"
      >
        {loading ? "Songs werden geladen…" : "Start"}
      </QuizButton>
    </form>
  );
}
