import type { SnippetStatus } from "../hooks/useSnippet";
import { Card, QuizButton } from "./ui";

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
