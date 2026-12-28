import { type Answer, isAsked, isComplete, type Round } from "../lib/game";
import type { SnippetStatus } from "../hooks/useSnippet";
import { Card, OptionButton, QuizButton } from "./ui";
import { YearPicker } from "./YearPicker";

const SNIPPET_LABELS: Record<SnippetStatus, string> = {
  idle: "Bereit",
  starting: "Startet…",
  playing: "Hör zu…",
  ended: "Das war’s. Noch mal?",
  failed: "Der Song wurde nicht abgespielt.",
};

/** Drawn rather than typed: browsers show "▶" as a colored emoji on some devices. */
function SnippetIcon({ restart }: { restart: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-7 h-7" fill="currentColor" aria-hidden="true">
      {restart ? (
        <path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z" />
      ) : (
        <path d="M8 5v14l11-7z" />
      )}
    </svg>
  );
}

/** The button that plays a snippet (again), with how far it has played. */
export function SnippetPlayer({
  status,
  error,
  lengthMs,
  onPlay,
}: {
  status: SnippetStatus;
  error: string | null;
  lengthMs: number;
  onPlay: () => void;
}) {
  return (
    <Card title={null}>
      <div className="flex items-center gap-4">
        <QuizButton
          variant="primary"
          aria-label="Ausschnitt noch einmal abspielen"
          disabled={status === "starting"}
          onClick={onPlay}
          className="w-16 h-16 text-2xl shrink-0"
        >
          <SnippetIcon restart={status === "playing" || status === "starting"} />
        </QuizButton>
        <div className="flex-1 flex flex-col gap-2 min-w-0">
          <span className="text-lg font-semibold">{SNIPPET_LABELS[status]}</span>
          <div className="h-2 rounded-full bg-indigo-950 overflow-hidden">
            {/* A new element per status, so that the bar starts anew with each playing. */}
            <div
              key={status}
              className="h-full rounded-full bg-fuchsia-400"
              style={
                status === "playing"
                  ? { animation: `snippet-progress ${lengthMs}ms linear forwards` }
                  : { width: status === "ended" ? "100%" : "0" }
              }
            />
          </div>
          {error !== null && <span className="text-sm text-rose-300">{error}</span>}
        </div>
      </div>
    </Card>
  );
}

function ChoiceQuestion({
  title,
  options,
  chosen,
  onChoose,
}: {
  title: string;
  options: string[];
  chosen: string | null;
  onChoose: (option: string) => void;
}) {
  if (!isAsked(options)) {
    return null;
  }
  return (
    <Card title={title}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {options.map((option) => (
          <OptionButton
            key={option}
            label={option}
            selected={option === chosen}
            onSelect={() => onChoose(option)}
          />
        ))}
      </div>
    </Card>
  );
}

export function RoundScreen({
  round,
  answer,
  onAnswer,
  snippetStatus,
  snippetError,
  snippetLengthMs,
  onPlaySnippet,
  submitting,
  onSubmit,
}: {
  round: Round;
  answer: Answer;
  onAnswer: (changes: Partial<Answer>) => void;
  snippetStatus: SnippetStatus;
  snippetError: string | null;
  snippetLengthMs: number;
  onPlaySnippet: () => void;
  /** Whether the answers are locked in and the solution is on its way. */
  submitting: boolean;
  onSubmit: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <SnippetPlayer
        status={snippetStatus}
        error={snippetError}
        lengthMs={snippetLengthMs}
        onPlay={onPlaySnippet}
      />
      <ChoiceQuestion
        title="Welcher Song?"
        options={round.titleOptions}
        chosen={answer.title}
        onChoose={(title) => onAnswer({ title })}
      />
      <ChoiceQuestion
        title="Von wem?"
        options={round.artistOptions}
        chosen={answer.artist}
        onChoose={(artist) => onAnswer({ artist })}
      />
      {round.year !== null && (
        <Card title="Aus welchem Jahr?">
          <YearPicker year={answer.year} onChange={(year) => onAnswer({ year })} />
        </Card>
      )}
      <QuizButton
        variant="primary"
        disabled={submitting || !isComplete(round, answer)}
        onClick={onSubmit}
        className="text-lg"
      >
        {submitting ? "Das Jahr wird geprüft…" : "Festlegen"}
      </QuizButton>
    </div>
  );
}
