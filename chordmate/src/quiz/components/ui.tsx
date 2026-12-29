import { useRef, type ButtonHTMLAttributes, type PointerEvent, type ReactNode } from "react";
import { choiceParts } from "../lib/categories";
import { useShrinkToFit } from "../hooks/useShrinkToFit";

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-300";

export const INPUT_CLASSES =
  "min-h-12 px-4 rounded-xl bg-indigo-950 ring-1 ring-indigo-600 text-indigo-50 placeholder:text-indigo-400 focus:outline-2 focus:outline-fuchsia-300";

type QuizButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  variant: "primary" | "quiet";
  onClick?: () => void;
};

const VARIANT_CLASSES: Record<QuizButtonProps["variant"], string> = {
  primary: "bg-fuchsia-500 hover:bg-fuchsia-400 text-white shadow-lg shadow-fuchsia-950/50",
  quiet: "bg-indigo-800 hover:bg-indigo-700 text-indigo-50",
};

/** A click that follows a tap this soon is the same tap, told a second time. */
const SAME_TAP_MS = 700;

function releasedOn(button: HTMLElement, event: PointerEvent) {
  const under = document.elementFromPoint(event.clientX, event.clientY);
  return under !== null && button.contains(under);
}

/** A click made without a pointer, by the keyboard, says that it has no clicks before it. */
const KEYBOARD_CLICK_DETAIL = 0;

/**
 * A button that takes a finger's tap from the finger itself (`onTap` on its release) instead
 * of waiting for the browser's click. A browser makes a click only out of a single finger's
 * tap: while anyone else touches the tablet, such as a hand resting on it or a finger still on
 * a buzzer, a tap gives no click and a plain button seems dead. Mouse and keyboard still come
 * as clicks.
 *
 * A tap is a touch that both began and ended on the button. A buzzer reacts to a finger's
 * touching down and the answers then appear where the buzzer was: that finger's lifting ends
 * on an answer without having begun there, and must not choose it.
 */
export function TapButton({
  onTap,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & { onTap: () => void }) {
  const tappedAt = useRef(-Infinity);
  // The pointer that went down on the button and hasn't been dealt with yet, by its id.
  const pressedBy = useRef<number | null>(null);
  return (
    <button
      type="button"
      {...props}
      onPointerDown={(event) => {
        // Browsers differ in what they tell a disabled button; none of it counts here, so
        // that a touch begun while the button was disabled is no tap once it is enabled.
        pressedBy.current = props.disabled ? null : event.pointerId;
      }}
      onPointerCancel={() => {
        pressedBy.current = null;
      }}
      onPointerUp={(event) => {
        const beganHere = pressedBy.current === event.pointerId;
        if (event.pointerType === "mouse") {
          // A mouse's click follows and is taken then.
          return;
        }
        pressedBy.current = null;
        if (beganHere && !props.disabled && releasedOn(event.currentTarget, event)) {
          tappedAt.current = event.timeStamp;
          onTap();
        }
      }}
      onClick={(event) => {
        const beganHere = pressedBy.current !== null || event.detail === KEYBOARD_CLICK_DETAIL;
        pressedBy.current = null;
        if (beganHere && !props.disabled && event.timeStamp - tappedAt.current > SAME_TAP_MS) {
          onTap();
        }
      }}
    />
  );
}

export function QuizButton({ variant, className = "", onClick, ...props }: QuizButtonProps) {
  const classes = `inline-flex items-center justify-center min-h-12 px-5 rounded-full font-semibold transition-colors disabled:bg-indigo-900! disabled:text-indigo-400! disabled:shadow-none disabled:cursor-not-allowed ${FOCUS} ${VARIANT_CLASSES[variant]} ${className}`;
  // A button without `onClick` submits its form, which only a click does.
  return onClick === undefined ? (
    <button type="button" className={classes} {...props} />
  ) : (
    <TapButton className={classes} onTap={onClick} {...props} />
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
    <TapButton
      aria-pressed={selected}
      onTap={onSelect}
      className={`min-h-14 px-4 py-2 rounded-xl text-left font-medium break-words transition-colors ${FOCUS} ${
        selected
          ? "bg-fuchsia-500 text-white ring-2 ring-fuchsia-200"
          : "bg-indigo-800 hover:bg-indigo-700 text-indigo-50"
      }`}
    >
      {label}
    </TapButton>
  );
}

/** Light colors, unlike the players' strong ones, which mean a player wherever they show. */
const CHOICE_MARK_COLORS = ["bg-yellow-300", "bg-cyan-300", "bg-lime-300", "bg-pink-300"];
const FIRST_CHOICE_LETTER = "A".charCodeAt(0);

/**
 * A letter in a color for the choice with this number: the same wherever the choices show,
 * so that a choice read on one page is found at a glance on the next, which lays them out
 * anew while the time to answer runs.
 */
export function ChoiceMark({ index }: { index: number }) {
  return (
    <span
      className={`shrink-0 grid place-items-center w-[1.6em] h-[1.6em] rounded-md font-extrabold text-indigo-950 ${
        CHOICE_MARK_COLORS[index % CHOICE_MARK_COLORS.length]
      }`}
    >
      {String.fromCharCode(FIRST_CHOICE_LETTER + index)}
    </span>
  );
}

/**
 * A choice's text, kept within its box however long it is: an album's artist on a line of its
 * own in smaller type, and all of it set smaller until the box holds it. Nothing is cut off.
 */
export function ChoiceText({ text }: { text: string }) {
  const { main, detail } = choiceParts(text);
  const shown = useShrinkToFit<HTMLSpanElement>(text);
  return (
    <span ref={shown} className="min-w-0 flex flex-col gap-0.5 leading-tight">
      <span className="break-words">{main}</span>
      {detail !== null && (
        <span className="break-words text-[0.7em] font-normal opacity-80">{detail}</span>
      )}
    </span>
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
  lettered,
  disabled,
  onChoose,
}: {
  options: readonly string[];
  chosen: string | null;
  struck: readonly string[];
  /** With each choice's mark (see ChoiceMark), where the choices were shown before. */
  lettered: boolean;
  /** Not to be chosen from yet, and dimmed to show it. */
  disabled: boolean;
  /** For a narrow place, e.g. beside a picture. */
  singleColumn: boolean;
  onChoose: (option: string) => void;
}) {
  const shape =
    "h-full min-h-16 min-w-0 px-6 py-3 flex items-center gap-4 overflow-hidden rounded-2xl text-left text-xl sm:text-2xl font-semibold break-words";
  return (
    <div
      // No taller than the room it is given (min-h-0): the answers then share that room out,
      // and a long one is set smaller (see ChoiceText) instead of pushing the rest out of it.
      className={`flex-1 min-h-0 grid grid-cols-1 auto-rows-fr gap-3 ${singleColumn ? "" : "sm:grid-cols-2"}`}
    >
      {options.map((option, index) =>
        struck.includes(option) ? (
          <span key={option} className={`${shape} bg-indigo-950/60 text-indigo-400 line-through`}>
            {lettered && <ChoiceMark index={index} />}
            <ChoiceText text={option} />
          </span>
        ) : (
          <TapButton
            key={option}
            aria-pressed={option === chosen}
            disabled={disabled}
            onTap={() => onChoose(option)}
            // Dimmed while they take no touch, so that it shows when they do.
            className={`${shape} transition-[color,background-color,opacity] disabled:opacity-40 disabled:cursor-not-allowed ${FOCUS} ${
              option === chosen
                ? "bg-fuchsia-500 text-white ring-2 ring-fuchsia-200"
                : "bg-indigo-800 enabled:hover:bg-indigo-700 text-indigo-50"
            }`}
          >
            {lettered && <ChoiceMark index={index} />}
            <ChoiceText text={option} />
          </TapButton>
        )
      )}
    </div>
  );
}
