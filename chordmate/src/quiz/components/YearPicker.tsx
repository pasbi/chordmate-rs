import { TapButton } from "./ui";

const EARLIEST_YEAR = 1950;
/** Where the buttons and the slider start from while no year is chosen. */
const STARTING_YEAR = 1990;
const STEPS = [-10, -1, 1, 10];

function clamp(year: number, latest: number) {
  return Math.min(Math.max(year, EARLIEST_YEAR), latest);
}

/** Chooses a year with a slider for the rough era and buttons for the exact year. */
export function YearPicker({
  year,
  onChange,
}: {
  /** Null until one is chosen. */
  year: number | null;
  onChange: (year: number) => void;
}) {
  const latest = new Date().getFullYear();
  const shown = year ?? STARTING_YEAR;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-center gap-2">
        {STEPS.map((step) => (
          <TapButton
            key={step}
            onTap={() => onChange(clamp(shown + step, latest))}
            className={`min-w-14 min-h-12 rounded-xl bg-indigo-800 hover:bg-indigo-700 font-semibold tabular-nums ${step > 0 ? "order-last" : ""}`}
          >
            {step > 0 ? `+${step}` : `−${-step}`}
          </TapButton>
        ))}
        <output
          className={`w-28 text-center text-4xl font-bold tabular-nums ${year === null ? "text-indigo-400" : "text-white"}`}
        >
          {year ?? "?"}
        </output>
      </div>
      <input
        type="range"
        aria-label="Jahr"
        min={EARLIEST_YEAR}
        max={latest}
        value={shown}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full h-10 accent-fuchsia-400"
      />
      <div className="flex justify-between text-xs text-indigo-300 tabular-nums">
        <span>{EARLIEST_YEAR}</span>
        <span>{latest}</span>
      </div>
    </div>
  );
}
