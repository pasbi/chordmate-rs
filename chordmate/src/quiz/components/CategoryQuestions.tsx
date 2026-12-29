import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Snippet } from "../hooks/useSnippet";
import {
  COVER_REVEAL_MS,
  coverPoints,
  moved,
  secondsLabel,
  type shortestSteps,
} from "../lib/categories";
import { artistLabel, type Round } from "../lib/game";
import { SnippetPlayer } from "./RoundScreen";
import { BigOptions, Card, QuizButton } from "./ui";
import { YearPicker } from "./YearPicker";

function Options({
  options,
  chosen,
  onChoose,
}: {
  options: readonly string[];
  chosen: string | null;
  onChoose: (option: string) => void;
}) {
  return (
    <BigOptions
      lettered={false}
      disabled={false}
      options={options}
      chosen={chosen}
      struck={[]}
      singleColumn={false}
      onChoose={onChoose}
    />
  );
}

function LockIn({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <QuizButton variant="primary" disabled={disabled} onClick={onClick} className="text-lg">
      Festlegen
    </QuizButton>
  );
}

/** A snippet plays, and one of several answers is chosen. */
export function ChoiceQuestion({
  title,
  options,
  snippet,
  snippetLengthMs,
  onPlaySnippet,
  onAnswer,
}: {
  title: string;
  options: readonly string[];
  snippet: Snippet;
  snippetLengthMs: number;
  onPlaySnippet: () => void;
  onAnswer: (chosen: string) => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <>
      <SnippetPlayer
        status={snippet.status}
        error={snippet.error}
        lengthMs={snippetLengthMs}
        onPlay={onPlaySnippet}
      />
      <Card title={title} className="flex-1">
        <Options options={options} chosen={chosen} onChoose={setChosen} />
      </Card>
      <LockIn disabled={chosen === null} onClick={() => onAnswer(chosen!)} />
    </>
  );
}

/** A snippet plays, and the song's year is guessed. */
export function YearQuestion({
  snippet,
  snippetLengthMs,
  onPlaySnippet,
  onAnswer,
}: {
  snippet: Snippet;
  snippetLengthMs: number;
  onPlaySnippet: () => void;
  onAnswer: (year: number) => void;
}) {
  const [year, setYear] = useState<number | null>(null);
  return (
    <>
      <SnippetPlayer
        status={snippet.status}
        error={snippet.error}
        lengthMs={snippetLengthMs}
        onPlay={onPlaySnippet}
      />
      <Card title="Aus welchem Jahr?">
        <YearPicker year={year} onChange={setYear} />
      </Card>
      <LockIn disabled={year === null} onClick={() => onAnswer(year!)} />
    </>
  );
}

/**
 * The title from as little of the song as possible: it plays for a moment; each "hear more"
 * plays a longer piece from the same place and lowers what the title is worth.
 */
export function ShortestQuestion({
  steps,
  round,
  snippet,
  onPlay,
  onAnswer,
}: {
  /** How much is heard at each step, and what the title is then worth. */
  steps: ReturnType<typeof shortestSteps>;
  round: Round;
  snippet: Snippet;
  /** Plays the song's first `lengthMs` from where its snippet starts. */
  onPlay: (lengthMs: number) => void;
  onAnswer: (title: string, points: number) => void;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const step = steps[stepIndex];
  const next = steps.at(stepIndex + 1);
  return (
    <>
      <SnippetPlayer
        status={snippet.status}
        error={snippet.error}
        lengthMs={step.lengthMs}
        onPlay={() => onPlay(step.lengthMs)}
      />
      <Card title={`Welcher Song? Jetzt ${step.points} Punkte wert`} className="flex-1">
        <Options options={round.titleOptions} chosen={chosen} onChoose={setChosen} />
      </Card>
      {next !== undefined && (
        <QuizButton
          variant="quiet"
          onClick={() => {
            setStepIndex(stepIndex + 1);
            onPlay(next.lengthMs);
          }}
        >
          {secondsLabel(next.lengthMs)} Sekunden hören, für {next.points} Punkte
        </QuizButton>
      )}
      <LockIn disabled={chosen === null} onClick={() => onAnswer(chosen!, step.points)} />
    </>
  );
}

function ArrowIcon({ up }: { up: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="currentColor" aria-hidden="true">
      <path d={up ? "M12 6l-7 9h14z" : "M12 18l7-9H5z"} />
    </svg>
  );
}

function GripIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0 text-indigo-400" aria-hidden="true">
      <path
        d="M5 8h14M5 12h14M5 16h14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** A row's place within the list, as laid out: untouched by its being dragged or animated. */
type RowPlace = { top: number; height: number };

/**
 * Where the row dragged from `index` belongs when its middle is at height `middle`: it moves
 * past a neighbor once its middle has crossed that neighbor's. Rows differ in height, and with
 * any nearer threshold two of them would swap back and forth under a resting finger.
 */
function dropIndex(rows: readonly RowPlace[], index: number, middle: number) {
  const middleOf = (row: RowPlace) => row.top + row.height / 2;
  let target = index;
  while (target + 1 < rows.length && middle > middleOf(rows[target + 1])) {
    target++;
  }
  while (target > 0 && middle < middleOf(rows[target - 1])) {
    target--;
  }
  return target;
}

/** How long a row takes to slide to a new place, or back into its place when let go. */
const SLIDE_MS = 180;
const SLIDE = { duration: SLIDE_MS, easing: "ease-out" };

function rowsOf(list: HTMLOListElement) {
  return [...list.children] as HTMLElement[];
}

/**
 * A few songs, named but not played, are put in the order they came out: by dragging them, or
 * with the arrows. A dragged song follows the finger, and the others slide out of its way.
 */
export function SortQuestion({
  rounds,
  onAnswer,
}: {
  rounds: Round[];
  onAnswer: (order: Round[]) => void;
}) {
  const [order, setOrder] = useState(rounds);
  // The song being dragged, by its URI.
  const [dragged, setDragged] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  // The drag in the list's own measure, which runs the other way for a player sitting
  // opposite (the list is then turned around): how far down the list the pointer is, how far
  // below its row's top it took hold, and whether the list is turned.
  const hold = useRef({ y: 0, grip: 0, turned: false });
  // Where each row was laid out last, to slide it from there when the order changes.
  const tops = useRef(new Map<string, number>());

  const yInList = (clientY: number, turned: boolean) => {
    const box = list.current!.getBoundingClientRect();
    // A page drawn smaller to fit the screen (see useFitToScreen) is measured on the screen
    // here, but laid out in its own, larger measure, which the rows' places are in.
    const drawnSize = box.height / list.current!.offsetHeight || 1;
    return (turned ? box.bottom - clientY : clientY - box.top) / drawnSize;
  };
  /** Keeps the dragged row under the pointer, wherever the order has it laid out. */
  const followPointer = (row: HTMLElement) => {
    const { y, grip } = hold.current;
    row.style.transform = `translateY(${y - grip - row.offsetTop}px) scale(1.02)`;
  };
  const draggedRow = () =>
    list.current === null
      ? undefined
      : rowsOf(list.current).find((row) => row.dataset.uri === dragged);

  // After the order changed, before it is drawn: every row that got a new place slides there
  // from its old one, and the dragged row stays under the pointer.
  useLayoutEffect(() => {
    if (list.current === null) {
      return;
    }
    for (const row of rowsOf(list.current)) {
      const uri = row.dataset.uri!;
      const before = tops.current.get(uri);
      tops.current.set(uri, row.offsetTop);
      if (uri === dragged) {
        const { y, grip } = hold.current;
        row.style.transform = `translateY(${y - grip - row.offsetTop}px) scale(1.02)`;
      } else if (before !== undefined && before !== row.offsetTop) {
        row.animate(
          [{ transform: `translateY(${before - row.offsetTop}px)` }, { transform: "none" }],
          SLIDE
        );
      }
    }
  }, [order, dragged]);

  // The list, not the row, holds the pointer: a row is moved within the page as the order
  // changes, and would lose it.
  const startDrag = (event: React.PointerEvent<HTMLOListElement>) => {
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>("li[data-uri]");
    if (row === null || target.closest("button") !== null) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const rows = rowsOf(event.currentTarget);
    // Turned around, the list's first row is the lowest on the screen.
    const turned =
      rows.length > 1 &&
      rows[0].getBoundingClientRect().top > rows[rows.length - 1].getBoundingClientRect().top;
    const y = yInList(event.clientY, turned);
    hold.current = { y, grip: y - row.offsetTop, turned };
    setDragged(row.dataset.uri!);
  };

  const drag = (event: React.PointerEvent<HTMLOListElement>) => {
    const row = draggedRow();
    const index = order.findIndex((round) => round.track.uri === dragged);
    if (row === undefined || index === -1) {
      return;
    }
    hold.current.y = yInList(event.clientY, hold.current.turned);
    followPointer(row);
    const places = rowsOf(list.current!).map((other) => ({
      top: other.offsetTop,
      height: other.offsetHeight,
    }));
    const middle = hold.current.y - hold.current.grip + row.offsetHeight / 2;
    const target = dropIndex(places, index, middle);
    if (target !== index) {
      setOrder(moved(order, index, target));
    }
  };

  /** Lets the dragged row go: it slides from under the pointer into its place. */
  const drop = () => {
    const row = draggedRow();
    if (row !== undefined) {
      const from = row.style.transform;
      row.style.transform = "";
      row.animate([{ transform: from }, { transform: "none" }], SLIDE);
    }
    setDragged(null);
  };

  return (
    <>
      <Card title="Ältester oben, neuester unten" className="flex-1">
        <ol
          ref={list}
          // Rows are measured from the list's top.
          className="relative flex-1 flex flex-col gap-3"
          onPointerDown={startDrag}
          onPointerMove={drag}
          onPointerUp={drop}
          onPointerCancel={drop}
        >
          {order.map((round, index) => (
            <li
              key={round.track.uri}
              data-uri={round.track.uri}
              // Dragging a row must not scroll the page.
              style={{ touchAction: "none" }}
              className={`flex-1 min-h-16 flex items-center gap-3 p-3 pl-4 rounded-2xl select-none ${
                round.track.uri === dragged
                  ? "relative z-10 bg-indigo-700 ring-2 ring-fuchsia-400 shadow-2xl cursor-grabbing"
                  : "bg-indigo-950 cursor-grab"
              }`}
            >
              <GripIcon />
              <span className="flex-1 flex flex-col min-w-0 px-1 leading-tight">
                <span className="text-xl sm:text-2xl font-semibold break-words">
                  {round.track.title}
                </span>
                <span className="sm:text-lg text-indigo-300 break-words">
                  {artistLabel(round.track)}
                </span>
              </span>
              <QuizButton
                variant="quiet"
                aria-label={`„${round.track.title}“ nach oben`}
                disabled={index === 0}
                onClick={() => setOrder(moved(order, index, index - 1))}
              >
                <ArrowIcon up />
              </QuizButton>
              <QuizButton
                variant="quiet"
                aria-label={`„${round.track.title}“ nach unten`}
                disabled={index === order.length - 1}
                onClick={() => setOrder(moved(order, index, index + 1))}
              >
                <ArrowIcon up={false} />
              </QuizButton>
            </li>
          ))}
        </ol>
      </Card>
      <LockIn disabled={false} onClick={() => onAnswer(order)} />
    </>
  );
}

/**
 * How a cover sharpens over its time: quickly at first and ever more slowly, the blur falling
 * with the square of the time left ("ease-out quad"). Evenly, it looked the same blur for most
 * of the time and came clear all at once, since the eye makes out a picture only once the blur
 * is small.
 */
const COVER_SHARPENING = "cubic-bezier(0.5, 1, 0.89, 1)";

/** How often the points a cover is still worth are shown anew. */
const COVER_TICK_MS = 200;

/**
 * An album cover that sharpens from a blur, with a bar under it that runs down with the points
 * the album is still worth. Starts `elapsedBeforeMs` into the sharpening.
 */
export function CoverCountdown({
  coverUrl,
  elapsedBeforeMs,
}: {
  coverUrl: string;
  elapsedBeforeMs: number;
}) {
  const [elapsedMs, setElapsedMs] = useState(elapsedBeforeMs);
  useEffect(() => {
    const shownAt = performance.now();
    const timer = setInterval(() => {
      const elapsed = elapsedBeforeMs + performance.now() - shownAt;
      setElapsedMs(elapsed);
      if (elapsed >= COVER_REVEAL_MS) {
        clearInterval(timer);
      }
    }, COVER_TICK_MS);
    return () => clearInterval(timer);
  }, [elapsedBeforeMs]);
  const animation = (name: string, easing: string) => ({
    animation: `${name} ${COVER_REVEAL_MS}ms ${easing} forwards`,
    animationDelay: `${-elapsedBeforeMs}ms`,
  });
  return (
    <div className="flex flex-col gap-3">
      {/* A container, so that the blur can be measured by the cover's width (see quiz.css). */}
      <div className="@container aspect-square rounded-2xl overflow-hidden bg-indigo-900">
        <img
          src={coverUrl}
          alt=""
          className="w-full h-full object-contain"
          style={animation("cover-reveal", COVER_SHARPENING)}
        />
      </div>
      <div className="flex items-center gap-3">
        <div className="flex-1 h-3 rounded-full overflow-hidden bg-indigo-900">
          <div
            className="h-full rounded-full bg-fuchsia-400"
            style={animation("cover-countdown", "linear")}
          />
        </div>
        <span className="w-24 text-right font-bold tabular-nums">
          {coverPoints(elapsedMs)} Punkte
        </span>
      </div>
      <p className="text-sm text-center text-indigo-300">
        {elapsedMs >= COVER_REVEAL_MS ? "Schärfer wird es nicht." : "Wird schärfer…"}
      </p>
    </div>
  );
}

/**
 * The album is chosen from its sharpening cover with a single tap, and is worth more the
 * earlier that is.
 */
export function CoverQuestion({
  coverUrl,
  albumOptions,
  onAnswer,
}: {
  coverUrl: string;
  albumOptions: readonly string[];
  onAnswer: (album: string, points: number) => void;
}) {
  // When the cover began to sharpen: with the question's appearing.
  const shownAt = useRef<number | null>(null);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);
  const elapsed = () => performance.now() - (shownAt.current ?? performance.now());
  return (
    // The cover is as large as the room left on the screen allows, measured and not guessed
    // (hence the container): above the albums, or beside them on a screen wider than high,
    // where it takes the whole height but for the bar under it.
    // The grid around it gives the container a height that counts as known: as a flex item
    // of a page that is only at least as high as the screen, it would measure as zero.
    <div className="flex-1 grid min-h-[42rem] landscape:min-h-72">
      <div className="[container-type:size] flex flex-col landscape:flex-row gap-4">
        <div className="shrink-0 mx-auto landscape:my-auto w-[min(100cqw,calc(100cqh_-_30rem))] landscape:w-[min(60cqw,calc(100cqh_-_5.5rem))]">
          <CoverCountdown coverUrl={coverUrl} elapsedBeforeMs={0} />
        </div>
        <Card title="Welches Album? Je früher, desto mehr Punkte" className="flex-1">
          <BigOptions
            lettered={false}
            disabled={false}
            options={albumOptions}
            chosen={null}
            struck={[]}
            singleColumn
            onChoose={(album) => onAnswer(album, coverPoints(elapsed()))}
          />
        </Card>
      </div>
    </div>
  );
}
