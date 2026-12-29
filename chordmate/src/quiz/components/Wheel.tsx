import { type ReactNode, useEffect, useState } from "react";
import { TapButton } from "./ui";

const SEGMENT_COLORS = [
  "fill-rose-500",
  "fill-amber-500",
  "fill-emerald-500",
  "fill-sky-500",
  "fill-violet-500",
  "fill-orange-500",
  "fill-teal-500",
  "fill-pink-500",
];
/** Full turns the wheel makes before it comes to rest. */
const TURNS = 6;
const SPIN_SECONDS = 4.5;
/** With a single field there is nothing to wait for: one quick turn. */
const QUICK_TURNS = 1;
const QUICK_SPIN_SECONDS = 0.5;
const RADIUS = 100;
const RIM_RADIUS = 110;
const LIGHT_COUNT = 24;
/** How far from a segment's middle the wheel may stop, as a share of half the segment. */
const MAX_OFF_CENTER = 0.7;

type Phase = "idle" | "spinning" | "settled";

/** The point at `radius` from the hub and `degrees` clockwise from the top. */
function pointAt(degrees: number, radius: number) {
  const radians = (degrees * Math.PI) / 180;
  return { x: radius * Math.sin(radians), y: -radius * Math.cos(radians) };
}

function coordinates(degrees: number, radius: number) {
  const { x, y } = pointAt(degrees, radius);
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}

/** The rim with its row of lights. */
function Rim() {
  return (
    <g>
      <circle r={RIM_RADIUS} className="fill-indigo-900 stroke-amber-300" strokeWidth="2" />
      {Array.from({ length: LIGHT_COUNT }, (_, index) => {
        const { x, y } = pointAt((index * 360) / LIGHT_COUNT, RIM_RADIUS - 5);
        return <circle key={index} cx={x} cy={y} r="2.6" className="wheel-light" />;
      })}
    </g>
  );
}

/**
 * The wheel with what belongs to it (`aside`): what to do with it, then what it landed on.
 * The wheel takes the room the rest leaves, so that the page stays within the screen when the
 * result appears: beside the wheel on a wide screen, below it on an upright one.
 */
export function WheelStage({ wheel, aside }: { wheel: ReactNode; aside: ReactNode }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col landscape:flex-row gap-4">
      {/* The room the rest leaves, and in it a box of just that size, by which the wheel is
          sized. The room itself can't be that box: its height comes from the rows around it,
          which a browser doesn't count as a size to measure by. */}
      <div className="relative flex-1 min-w-0 min-h-48">
        <div className="absolute inset-0 grid place-items-center [container-type:size]">
          {wheel}
        </div>
      </div>
      <div className="flex flex-col justify-center gap-4 landscape:w-2/5">{aside}</div>
    </div>
  );
}

/**
 * A wheel of fortune. Where it stops is decided beforehand (`target`), so that the game can
 * prepare its rounds; the spin only shows it.
 */
export function Wheel<T extends string>({
  segments,
  target,
  onSettled,
}: {
  segments: readonly { id: T; label: string }[];
  target: T;
  onSettled: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const quick = segments.length === 1;
  const spinSeconds = quick ? QUICK_SPIN_SECONDS : SPIN_SECONDS;
  // Where within the target's segment the pointer comes to rest: between -1 and 1.
  const [offCenter] = useState(() => (Math.random() * 2 - 1) * MAX_OFF_CENTER);
  // A timer, not the transition's end, says when the wheel has stopped: a browser that isn't
  // drawing the page (or shows no motion) never reports that end, and the game would hang.
  useEffect(() => {
    if (phase !== "spinning") {
      return;
    }
    const timer = setTimeout(() => {
      setPhase("settled");
      onSettled();
    }, spinSeconds * 1000);
    return () => clearTimeout(timer);
    // onSettled is a new function with every render; the spin starts only once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const angle = 360 / segments.length;
  const targetIndex = segments.findIndex((segment) => segment.id === target);
  // The target's segment comes to rest at the top, under the pointer.
  const restAt = (targetIndex + 0.5 + offCenter / 2) * angle;
  const rotation = phase === "idle" ? 0 : 360 * (quick ? QUICK_TURNS : TURNS) - restAt;
  const settled = phase === "settled";
  return (
    <div className="relative w-[min(100cqw,100cqh)] aspect-square">
      <svg viewBox="-114 -114 228 228" className="w-full h-full drop-shadow-2xl">
        <defs>
          <radialGradient id="wheel-shine">
            <stop offset="55%" stopColor="white" stopOpacity="0" />
            <stop offset="100%" stopColor="black" stopOpacity="0.3" />
          </radialGradient>
          <radialGradient id="wheel-hub" cx="35%" cy="30%">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="100%" stopColor="#b45309" />
          </radialGradient>
        </defs>
        <Rim />
        <g
          style={{
            transform: `rotate(${rotation}deg)`,
            // Runs a little past its place and falls back, as a wheel against its pegs does.
            transition: `transform ${spinSeconds}s cubic-bezier(0.12, 0.75, 0.2, 1.02)`,
          }}
        >
          {segments.map((segment, index) => {
            const won = settled && index === targetIndex;
            return (
              <g
                key={segment.id}
                className={`transition-opacity duration-500 ${settled && !won ? "opacity-30" : ""}`}
              >
                {segments.length === 1 ? (
                  <circle r={RADIUS} className={SEGMENT_COLORS[0]} />
                ) : (
                  <path
                    d={`M 0 0 L ${coordinates(index * angle, RADIUS)} A ${RADIUS} ${RADIUS} 0 0 1 ${coordinates((index + 1) * angle, RADIUS)} Z`}
                    className={`${SEGMENT_COLORS[index % SEGMENT_COLORS.length]} ${
                      won ? "stroke-white" : "stroke-indigo-950"
                    }`}
                    strokeWidth={won ? 3 : 1.5}
                  />
                )}
                <text
                  transform={`rotate(${(index + 0.5) * angle}) translate(0 -66)`}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="fill-white text-[13px] font-extrabold"
                  style={{ paintOrder: "stroke", stroke: "rgb(0 0 0 / 0.35)", strokeWidth: 2.5 }}
                >
                  {segment.label}
                </text>
              </g>
            );
          })}
          <circle r={RADIUS} fill="url(#wheel-shine)" pointerEvents="none" />
          {/* A peg at each border between segments, which the pointer ticks over. */}
          {segments.map((segment, index) => {
            const { x, y } = pointAt(index * angle, RADIUS - 4);
            return <circle key={segment.id} cx={x} cy={y} r="3" className="fill-amber-200" />;
          })}
        </g>
        <circle r="34" fill="url(#wheel-hub)" className="stroke-amber-200" strokeWidth="2" />
      </svg>
      {/* The pointer at the top, which the pegs flick while the wheel spins. */}
      <svg
        viewBox="0 0 24 30"
        className={`absolute -top-1 left-1/2 -ml-5 w-10 h-12 drop-shadow-lg origin-top ${
          // The ticking is timed for a full spin.
          phase === "spinning" && !quick ? "wheel-pointer-ticking" : ""
        }`}
      >
        <path d="M2 2h20L12 28z" className="fill-amber-300 stroke-amber-600" strokeWidth="1.5" />
      </svg>
      {/* The whole wheel is the button: there is nothing else to tap on it. */}
      <TapButton
        disabled={phase !== "idle"}
        onTap={() => setPhase("spinning")}
        className="absolute inset-0 grid place-items-center rounded-full text-xl font-extrabold text-amber-950 disabled:text-amber-950/50 enabled:cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-fuchsia-300"
      >
        <span className={`inline-block ${phase === "idle" ? "wheel-spin-invite" : ""}`}>
          Drehen
        </span>
      </TapButton>
    </div>
  );
}
