import { useState, type CSSProperties } from "react";
import { playerColors } from "../lib/players";

/** What a show is made of: the players' `colors`, and emojis in place of plain shapes, if any. */
type Look = { colors: readonly string[]; emojis: readonly string[] | null };

/** The plain look, and the sets of emojis a show can use instead of plain shapes. */
const EMOJI_SETS: readonly (readonly string[] | null)[] = [
  null,
  ["🎵", "🎶", "🎸", "🎤", "🥁", "🎷", "🎺", "🎹"],
  ["🎉", "🎊", "🥳", "🎈", "🍾", "🪩"],
  ["⭐", "🌟", "✨", "💫"],
];

/** A number between `from` and `to`. */
function between(from: number, to: number) {
  return from + Math.random() * (to - from);
}

/** `count` things, each made from its number. */
function times<T>(count: number, make: (index: number) => T): T[] {
  return Array.from({ length: count }, (_, index) => make(index));
}

/** One of `colors`, or a lighter shade of it. */
function shadeOf(colors: readonly string[], index: number) {
  return `color-mix(in srgb, ${colors[index % colors.length]}, white ${Math.round(between(0, 45))}%)`;
}

/** The look's emoji for the piece with this number; null for a plain shape. */
function emojiOf({ emojis }: Look, index: number) {
  return emojis === null ? null : emojis[index % emojis.length];
}

/** How a piece shows in its color: filled with it as a plain shape, glowing in it as an emoji. */
function inColor(color: string, plain: boolean, emojiSize: number): CSSProperties {
  return plain
    ? { background: color }
    : { fontSize: `${emojiSize}px`, lineHeight: 1, filter: `drop-shadow(0 0 5px ${color})` };
}

const CONFETTI_COUNT = 140;
const EMOJI_CONFETTI_COUNT = 70;

/** A piece of confetti, shot from the bottom left or right corner up and toward the middle. */
function confettiPiece(index: number, look: Look) {
  const fromLeft = index % 2 === 0;
  const reach = between(8, 85);
  const emoji = emojiOf(look, Math.floor(index / 2));
  const size: CSSProperties =
    emoji === null ? { width: `${between(8, 16)}px`, height: `${between(8, 22)}px` } : {};
  return {
    emoji,
    round: index % 5 === 0,
    style: {
      left: fromLeft ? "-2vw" : "102vw",
      ...size,
      ...inColor(shadeOf(look.colors, Math.floor(index / 2)), emoji === null, between(22, 40)),
      animationDelay: `${between(0, 1.4)}s`,
      animationDuration: `${between(2.8, 4.1)}s`,
      "--reach": `${fromLeft ? reach : -reach}vw`,
      "--height": `${-between(45, 105)}vh`,
      "--turns": `${between(-4, 4)}turn`,
    } as CSSProperties,
  };
}

/** Confetti cannons in the bottom corners, fired once. */
function Confetti({ look }: { look: Look }) {
  const [pieces] = useState(() =>
    times(look.emojis === null ? CONFETTI_COUNT : EMOJI_CONFETTI_COUNT, (index) =>
      confettiPiece(index, look)
    )
  );
  return pieces.map(({ style, round, emoji }, index) => (
    <span
      key={index}
      className={`confetti-piece absolute bottom-0 ${round ? "rounded-full" : "rounded-xs"}`}
      style={style}
    >
      {emoji}
    </span>
  ));
}

const ROCKET_COUNT = 12;
const SPARKS_PER_ROCKET = 34;
const EMOJI_SPARKS_PER_ROCKET = 14;
const ROCKET_RISE_SECONDS = 0.7;

/** A spark flying from its rocket's burst in its own direction, some further than others. */
function spark(index: number, count: number, color: string, emoji: string | null, burstAt: number) {
  const direction = (index / count) * 2 * Math.PI + between(-0.1, 0.1);
  const distance = between(9, 24);
  const glow: CSSProperties = emoji === null ? { boxShadow: `0 0 8px 2px ${color}` } : {};
  return {
    emoji,
    style: {
      ...inColor(color, emoji === null, between(16, 26)),
      ...glow,
      animationDelay: `${burstAt}s`,
      animationDuration: `${between(1.1, 1.7)}s`,
      "--reach": `${Math.cos(direction) * distance}vmin`,
      "--height": `${Math.sin(direction) * distance}vmin`,
    } as CSSProperties,
  };
}

/** A rocket: where it bursts, when it starts, and its sparks, all of one color and emoji. */
function rocket(index: number, look: Look) {
  const color = shadeOf(look.colors, index);
  const emoji = emojiOf(look, index);
  const start = index * 0.45 + between(0, 0.3);
  const top = between(12, 50);
  const sparkCount = emoji === null ? SPARKS_PER_ROCKET : EMOJI_SPARKS_PER_ROCKET;
  return {
    place: { left: `${between(12, 88)}vw`, top: `${top}vh` } as CSSProperties,
    trail: {
      background: color,
      animationDelay: `${start}s`,
      animationDuration: `${ROCKET_RISE_SECONDS}s`,
      "--height": `${100 - top}vh`,
    } as CSSProperties,
    sparks: times(sparkCount, (i) =>
      spark(i, sparkCount, color, emoji, start + ROCKET_RISE_SECONDS)
    ),
  };
}

/** Rockets that rise one after the other and burst into sparks. */
function Fireworks({ look }: { look: Look }) {
  const [rockets] = useState(() => times(ROCKET_COUNT, (index) => rocket(index, look)));
  return rockets.map(({ place, trail, sparks }, index) => (
    <span key={index} className="absolute" style={place}>
      <span className="firework-rocket absolute w-1.5 h-4 rounded-full" style={trail} />
      {sparks.map(({ style, emoji }, i) => (
        <span
          key={i}
          className={`firework-spark absolute ${emoji === null ? "w-2.5 h-2.5 rounded-full" : ""}`}
          style={style}
        >
          {emoji}
        </span>
      ))}
    </span>
  ));
}

const BUBBLE_COUNT = 38;

/** A soap bubble that rises from below the page, swaying, and bursts somewhere on its way. */
function bubble(index: number, look: Look) {
  const color = shadeOf(look.colors, index);
  const size = between(28, 110);
  return {
    emoji: emojiOf(look, index),
    style: {
      left: `${between(0, 95)}vw`,
      width: `${size}px`,
      height: `${size}px`,
      fontSize: `${size * 0.5}px`,
      border: `2px solid ${color}`,
      background: `radial-gradient(circle at 30% 28%, rgb(255 255 255 / 0.85) 0 6%, transparent 14%), radial-gradient(circle at 60% 65%, color-mix(in srgb, ${color}, transparent 45%), color-mix(in srgb, ${color}, transparent 85%) 70%)`,
      animationDelay: `${between(0, 3.5)}s`,
      animationDuration: `${between(3.5, 6.5)}s`,
      "--reach": `${between(-9, 9)}vw`,
      "--height": `${-between(55, 125)}vh`,
    } as CSSProperties,
  };
}

/** Soap bubbles rising all over the page, each with its emoji inside if the look has any. */
function Bubbles({ look }: { look: Look }) {
  const [bubbles] = useState(() => times(BUBBLE_COUNT, (index) => bubble(index, look)));
  return bubbles.map(({ style, emoji }, index) => (
    <span
      key={index}
      className="soap-bubble absolute top-full grid place-items-center rounded-full leading-none"
      style={style}
    >
      {emoji}
    </span>
  ));
}

const EFFECTS = [Confetti, Fireworks, Bubbles];

/** A whole number from 0 up to, but not including, `count`. */
function anyOf(count: number) {
  return Math.floor(Math.random() * count);
}

/**
 * A show over the whole page for the players with these numbers, in their colors: confetti,
 * fireworks or soap bubbles, made of plain shapes or of emojis, as chance picks; nothing for
 * nobody. With `replayable`, a button plays the next one. Decoration only: the show itself
 * takes no taps and isn't read out.
 */
export function Celebration({
  players,
  replayable,
}: {
  players: readonly number[];
  replayable: boolean;
}) {
  const [first] = useState(() => ({
    effect: anyOf(EFFECTS.length),
    emojis: anyOf(EMOJI_SETS.length),
  }));
  const [replays, setReplays] = useState(0);
  if (players.length === 0) {
    return null;
  }
  const Effect = EFFECTS[(first.effect + replays) % EFFECTS.length];
  const look: Look = {
    colors: players.map((player) => playerColors(player).dots),
    emojis: EMOJI_SETS[(first.emojis + replays) % EMOJI_SETS.length],
  };
  return (
    <>
      <div
        aria-hidden
        className="celebration fixed inset-0 z-10 overflow-hidden pointer-events-none"
      >
        {/* A new key starts the show from its beginning. */}
        <Effect key={replays} look={look} />
      </div>
      {replayable && (
        <button
          type="button"
          onClick={() => setReplays(replays + 1)}
          className="celebration self-center px-5 py-2 rounded-full bg-indigo-800 text-indigo-100 font-semibold active:scale-95 transition-transform"
        >
          🎉 Once more
        </button>
      )}
    </>
  );
}
