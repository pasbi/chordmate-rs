import type { ButtonHTMLAttributes, ReactNode } from "react";

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300";

export const INPUT_CLASSES =
  "min-h-12 px-4 rounded-xl bg-indigo-950 ring-1 ring-indigo-600 text-indigo-50 placeholder:text-indigo-400 focus:outline-2 focus:outline-fuchsia-300";

type QuizButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant: "primary" | "quiet";
};

const VARIANT_CLASSES: Record<QuizButtonProps["variant"], string> = {
  primary: "bg-fuchsia-500 hover:bg-fuchsia-400 text-white shadow-lg shadow-fuchsia-950/50",
  quiet: "bg-indigo-800 hover:bg-indigo-700 text-indigo-50",
};

export function QuizButton({ variant, className = "", ...props }: QuizButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center min-h-12 px-5 rounded-full font-semibold transition-colors disabled:bg-indigo-900! disabled:text-indigo-400! disabled:shadow-none disabled:cursor-not-allowed ${FOCUS} ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}

/** A card is solid, so that the dots on the page's background don't show behind its text. */
export function Card({
  title,
  className = "",
  children,
}: {
  title: string | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`flex flex-col gap-3 p-4 rounded-2xl bg-[#29266c] ring-1 ring-indigo-700/50 ${className}`}
    >
      {title !== null && (
        <h2 className="text-sm font-semibold uppercase tracking-wider text-fuchsia-300">{title}</h2>
      )}
      {children}
    </section>
  );
}

/** One answer of a multiple-choice question. */
export function OptionButton({
  label,
  selected,
  onSelect,
}: {
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`min-h-14 px-4 py-2 rounded-xl text-left font-medium break-words transition-colors ${FOCUS} ${
        selected
          ? "bg-fuchsia-500 text-white ring-2 ring-fuchsia-200"
          : "bg-indigo-800 hover:bg-indigo-700 text-indigo-50"
      }`}
    >
      {label}
    </button>
  );
}

/**
 * The answers of a question that has the screen to itself: they share out all the room there
 * is, in large type. Answers already chosen wrongly (`struck`) are no longer on offer.
 */
export function BigOptions({
  options,
  chosen,
  struck,
  singleColumn,
  onChoose,
}: {
  options: readonly string[];
  chosen: string | null;
  struck: readonly string[];
  /** For a narrow place, e.g. beside a picture. */
  singleColumn: boolean;
  onChoose: (option: string) => void;
}) {
  const shape =
    "h-full min-h-16 px-6 py-3 flex items-center rounded-2xl text-left text-xl sm:text-2xl font-semibold break-words";
  return (
    <div
      className={`flex-1 grid grid-cols-1 auto-rows-fr gap-3 ${singleColumn ? "" : "sm:grid-cols-2"}`}
    >
      {options.map((option) =>
        struck.includes(option) ? (
          <span key={option} className={`${shape} bg-indigo-950/60 text-indigo-400 line-through`}>
            {option}
          </span>
        ) : (
          <button
            key={option}
            type="button"
            aria-pressed={option === chosen}
            onClick={() => onChoose(option)}
            className={`${shape} transition-colors ${FOCUS} ${
              option === chosen
                ? "bg-fuchsia-500 text-white ring-2 ring-fuchsia-200"
                : "bg-indigo-800 hover:bg-indigo-700 text-indigo-50"
            }`}
          >
            {option}
          </button>
        )
      )}
    </div>
  );
}
