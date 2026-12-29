import { useState, type CSSProperties } from "react";
import { between, emojiOf, inColor, type Look, shadeOf, times } from "./effectParts";

/**
 * Shows that look alike from every side of the table: nothing in them rises or falls, since
 * "up" is another way for a player sitting opposite. Their pieces move from the middle of the
 * page outward, from its rim inward, or stay where they appear, and emojis lie at any angle.
 */

/** Further from the middle than any corner of the page, in vmax. */
const BEYOND_THE_RIM = 78;
const FULL_TURN = 2 * Math.PI;

/** The place `distance` from the middle of the page in the direction `angle`. */
function placeAt(angle: number, distance: number, unit: string) {
  return { x: `${Math.cos(angle) * distance}${unit}`, y: `${Math.sin(angle) * distance}${unit}` };
}

/** A piece of confetti or an emoji, in the look's color for the piece with this number. */
function pieceLook(look: Look, index: number) {
  const emoji = emojiOf(look, index);
  const size: CSSProperties =
    emoji === null ? { width: `${between(8, 16)}px`, height: `${between(8, 22)}px` } : {};
  return {
    emoji,
    round: index % 5 === 0,
    style: { ...size, ...inColor(shadeOf(look.colors, index), emoji === null, between(22, 40)) },
  };
}

type Piece = { emoji: string | null; round: boolean; style: CSSProperties };

/** Pieces that all start from the middle of the page, each moved by `animation`. */
function Pieces({ pieces, animation }: { pieces: readonly Piece[]; animation: string }) {
  return pieces.map(({ emoji, round, style }, index) => (
    <span
      key={index}
      className={`all-sides-piece ${animation} absolute left-1/2 top-1/2 ${round ? "rounded-full" : "rounded-xs"}`}
      style={style}
    >
      {emoji}
    </span>
  ));
}

/** How many pieces a show of plain shapes has, and one of emojis, which are larger. */
function pieceCount(look: Look, plain: number, emojis: number) {
  return look.emojis === null ? plain : emojis;
}

/** A piece flying in a straight line between two places, turning on its way. */
function flight(
  look: Look,
  index: number,
  from: { x: string; y: string },
  to: { x: string; y: string },
  delay: number
): Piece {
  const piece = pieceLook(look, index);
  return {
    ...piece,
    style: {
      ...piece.style,
      animationDelay: `${delay}s`,
      animationDuration: `${between(1.8, 3)}s`,
      "--from-x": from.x,
      "--from-y": from.y,
      "--to-x": to.x,
      "--to-y": to.y,
      "--turns": `${between(-3, 3)}turn`,
    } as CSSProperties,
  };
}

const BURST_WAVES = 3;
const SECONDS_BETWEEN_WAVES = 0.9;

/** Confetti bursting from the middle of the page to all sides, in a few waves. */
export function ConfettiBurst({ look }: { look: Look }) {
  const [pieces] = useState(() =>
    times(pieceCount(look, 150, 75), (index) =>
      flight(
        look,
        index,
        { x: "0px", y: "0px" },
        placeAt(between(0, FULL_TURN), between(30, BEYOND_THE_RIM), "vmax"),
        (index % BURST_WAVES) * SECONDS_BETWEEN_WAVES + between(0, 0.25)
      )
    )
  );
  return <Pieces pieces={pieces} animation="piece-flies-out" />;
}

/** Confetti shot from all around the page toward its middle, where it goes out. */
export function ConfettiFromTheRim({ look }: { look: Look }) {
  const [pieces] = useState(() =>
    times(pieceCount(look, 150, 75), (index) => {
      const angle = between(0, FULL_TURN);
      return flight(
        look,
        index,
        placeAt(angle, BEYOND_THE_RIM, "vmax"),
        // Past the middle or short of it, a little to the side: not all onto one spot.
        placeAt(angle + between(-0.5, 0.5), between(-12, 30), "vmin"),
        between(0, 1.8)
      );
    })
  );
  return <Pieces pieces={pieces} animation="piece-flies-in" />;
}

const ROCKET_COUNT = 12;
const SPARKS_PER_ROCKET = 30;
const EMOJI_SPARKS_PER_ROCKET = 12;
const ROCKET_FLIGHT_SECONDS = 0.7;

/** A rocket from the rim: where it bursts, its way there, and its sparks to all sides. */
function rimRocket(index: number, look: Look) {
  const color = shadeOf(look.colors, index);
  const emoji = emojiOf(look, index);
  const start = index * 0.45 + between(0, 0.3);
  // Rockets come from all around in turn, each bursting on its own side of the middle.
  const angle = (index / ROCKET_COUNT) * FULL_TURN * 5 + between(-0.3, 0.3);
  const burstAt = placeAt(angle, between(8, 38), "vmin");
  const cameFrom = placeAt(angle, BEYOND_THE_RIM, "vmax");
  const sparkCount = emoji === null ? SPARKS_PER_ROCKET : EMOJI_SPARKS_PER_ROCKET;
  return {
    place: { left: `calc(50% + ${burstAt.x})`, top: `calc(50% + ${burstAt.y})` } as CSSProperties,
    rocket: {
      background: color,
      boxShadow: `0 0 10px 3px ${color}`,
      animationDelay: `${start}s`,
      animationDuration: `${ROCKET_FLIGHT_SECONDS}s`,
      "--from-x": cameFrom.x,
      "--from-y": cameFrom.y,
      "--to-x": "0px",
      "--to-y": "0px",
      "--turns": "0turn",
    } as CSSProperties,
    sparks: times(sparkCount, (i) => {
      const to = placeAt((i / sparkCount) * FULL_TURN + between(-0.1, 0.1), between(9, 24), "vmin");
      const glow: CSSProperties = emoji === null ? { boxShadow: `0 0 8px 2px ${color}` } : {};
      return {
        emoji,
        style: {
          ...inColor(color, emoji === null, between(16, 26)),
          ...glow,
          animationDelay: `${start + ROCKET_FLIGHT_SECONDS}s`,
          animationDuration: `${between(1.1, 1.7)}s`,
          "--from-x": "0px",
          "--from-y": "0px",
          "--to-x": to.x,
          "--to-y": to.y,
          "--turns": `${emoji === null ? 0 : between(-1, 1)}turn`,
        } as CSSProperties,
      };
    }),
  };
}

/** Rockets that fly in from all around the page and burst into rings of sparks. */
export function FireworksFromTheRim({ look }: { look: Look }) {
  const [rockets] = useState(() => times(ROCKET_COUNT, (index) => rimRocket(index, look)));
  return rockets.map(({ place, rocket, sparks }, index) => (
    <span key={index} className="absolute" style={place}>
      <span
        className="all-sides-piece piece-flies-in absolute w-2.5 h-2.5 rounded-full"
        style={rocket}
      />
      {sparks.map(({ style, emoji }, i) => (
        <span
          key={i}
          className={`all-sides-piece spark-flies-out absolute ${emoji === null ? "w-2.5 h-2.5 rounded-full" : ""}`}
          style={style}
        >
          {emoji}
        </span>
      ))}
    </span>
  ));
}

/** A soap bubble with its sheen, in this color. */
function bubbleSkin(color: string, size: number): CSSProperties {
  return {
    width: `${size}px`,
    height: `${size}px`,
    fontSize: `${size * 0.5}px`,
    border: `2px solid ${color}`,
    background: `radial-gradient(circle at 30% 28%, rgb(255 255 255 / 0.85) 0 6%, transparent 14%), radial-gradient(circle at 60% 65%, color-mix(in srgb, ${color}, transparent 45%), color-mix(in srgb, ${color}, transparent 85%) 70%)`,
  };
}

/** Soap bubbles blown from the middle of the page, growing as they drift to all sides. */
export function BubblesFromTheMiddle({ look }: { look: Look }) {
  const [bubbles] = useState(() =>
    times(40, (index) => {
      const angle = between(0, FULL_TURN);
      const from = placeAt(angle, between(0, 6), "vmin");
      const to = placeAt(angle + between(-0.4, 0.4), between(25, 70), "vmax");
      return {
        emoji: emojiOf(look, index),
        style: {
          ...bubbleSkin(shadeOf(look.colors, index), between(28, 110)),
          animationDelay: `${between(0, 3.5)}s`,
          animationDuration: `${between(3.5, 6)}s`,
          "--from-x": from.x,
          "--from-y": from.y,
          "--to-x": to.x,
          "--to-y": to.y,
          // The emoji inside lies at any angle: no side of the table reads it upright.
          "--tilt": `${between(0, 1)}turn`,
        } as CSSProperties,
      };
    })
  );
  return bubbles.map(({ style, emoji }, index) => (
    <span
      key={index}
      className="all-sides-piece bubble-drifts absolute left-1/2 top-1/2 grid place-items-center rounded-full leading-none"
      style={style}
    >
      {emoji}
    </span>
  ));
}

/** A ring that spreads from where it is: its place, its full size, its color, its timing. */
function ring(
  left: string,
  top: string,
  size: string,
  color: string,
  delay: number,
  seconds: number
) {
  return {
    left,
    top,
    width: size,
    height: size,
    border: `1.2vmin solid ${color}`,
    boxShadow: `0 0 3vmin ${color}, inset 0 0 3vmin ${color}`,
    animationDelay: `${delay}s`,
    animationDuration: `${seconds}s`,
  } as CSSProperties;
}

function Rings({ rings }: { rings: readonly CSSProperties[] }) {
  return rings.map((style, index) => (
    <span
      key={index}
      className="all-sides-piece ring-spreads absolute rounded-full"
      style={style}
    />
  ));
}

/** Rings of light spreading from the middle of the page, one after the other. */
export function RingsFromTheMiddle({ look }: { look: Look }) {
  const [rings] = useState(() =>
    times(9, (index) =>
      ring("50%", "50%", `${2 * BEYOND_THE_RIM}vmax`, shadeOf(look.colors, index), index * 0.4, 2.6)
    )
  );
  const [pieces] = useState(() =>
    look.emojis === null
      ? []
      : times(40, (index) =>
          flight(
            look,
            index,
            { x: "0px", y: "0px" },
            placeAt(between(0, FULL_TURN), BEYOND_THE_RIM, "vmax"),
            (index % 9) * 0.4
          )
        )
  );
  return (
    <>
      <Rings rings={rings} />
      <Pieces pieces={pieces} animation="piece-flies-out" />
    </>
  );
}

/** A star, or an emoji, that lights up where it is, at any angle, and goes out again. */
function twinkle(index: number, look: Look) {
  const emoji = emojiOf(look, index);
  const color = shadeOf(look.colors, index);
  const size = between(18, 60);
  const shape: CSSProperties =
    emoji === null
      ? { width: `${size}px`, height: `${size}px`, filter: `drop-shadow(0 0 6px ${color})` }
      : {};
  return {
    emoji,
    style: {
      left: `${between(3, 97)}%`,
      top: `${between(3, 97)}%`,
      ...inColor(color, emoji === null, between(26, 54)),
      ...shape,
      animationDelay: `${between(0, 3)}s`,
      animationDuration: `${between(0.9, 1.6)}s`,
      "--tilt": `${between(0, 1)}turn`,
    } as CSSProperties,
  };
}

/** Stars twinkling all over the page. */
export function Twinkles({ look }: { look: Look }) {
  const [stars] = useState(() => times(pieceCount(look, 90, 60), (index) => twinkle(index, look)));
  return stars.map(({ style, emoji }, index) => (
    <span
      key={index}
      className={`all-sides-piece twinkles absolute ${emoji === null ? "four-point-star" : ""}`}
      style={style}
    >
      {emoji}
    </span>
  ));
}

/** A piece on a spiral around the middle of the page: where on it, and how far it winds. */
function onSpiral(look: Look, index: number, delay: number, seconds: number, turns: number): Piece {
  const piece = pieceLook(look, index);
  return {
    ...piece,
    style: {
      ...piece.style,
      animationDelay: `${delay}s`,
      animationDuration: `${seconds}s`,
      "--angle": `${between(0, 1)}turn`,
      "--distance": `${between(45, BEYOND_THE_RIM)}vmax`,
      "--turns": `${turns}turn`,
    } as CSSProperties,
  };
}

/** Confetti whirling out of the middle of the page in a spiral. */
export function Whirl({ look }: { look: Look }) {
  const [pieces] = useState(() =>
    times(pieceCount(look, 150, 75), (index) =>
      onSpiral(look, index, between(0, 2.2), between(2.2, 3.4), between(0.8, 1.4))
    )
  );
  return <Pieces pieces={pieces} animation="piece-whirls-out" />;
}

/**
 * Confetti from all around the page, drawn into a maelstrom in its middle: it winds inward
 * ever faster and smaller, as if into the distance.
 */
export function ConfettiMaelstrom({ look }: { look: Look }) {
  const [pieces] = useState(() =>
    times(pieceCount(look, 220, 100), (index) =>
      // Emojis take their time, to be made out on their way.
      onSpiral(
        look,
        index,
        between(0, 2.5),
        look.emojis === null ? between(3, 4.5) : between(5.5, 7.5),
        between(1.6, 2.6)
      )
    )
  );
  return <Pieces pieces={pieces} animation="piece-drains" />;
}

/** For a miss: everything on the page goes down the drain in its middle. */
export function Drain({ look }: { look: Look }) {
  const [pieces] = useState(() =>
    // Slow enough to make out what is going down, and many, coming for a while.
    times(pieceCount(look, 220, 110), (index) =>
      onSpiral(look, index, between(0, 3.5), between(5, 7), between(0.8, 1.4))
    )
  );
  return <Pieces pieces={pieces} animation="piece-drains" />;
}

/** For a miss: rain seen from above, each drop a small ring spreading where it lands. */
export function RainOnAPond({ look }: { look: Look }) {
  const [drops] = useState(() =>
    times(70, (index) => {
      const emoji = emojiOf(look, index);
      const left = `${between(2, 98)}%`;
      const top = `${between(2, 98)}%`;
      const delay = between(0, 3.2);
      return {
        emoji,
        ring: ring(left, top, `${between(8, 20)}vmin`, shadeOf(look.colors, index), delay, 1.3),
        mark: {
          left,
          top,
          fontSize: `${between(20, 34)}px`,
          lineHeight: 1,
          animationDelay: `${delay}s`,
          animationDuration: "1.3s",
          "--tilt": `${between(0, 1)}turn`,
        } as CSSProperties,
      };
    })
  );
  return drops.map(({ emoji, ring: ringStyle, mark }, index) => (
    <span key={index}>
      <span className="all-sides-piece ring-spreads absolute rounded-full" style={ringStyle} />
      {emoji !== null && (
        <span className="all-sides-piece twinkles absolute" style={mark}>
          {emoji}
        </span>
      )}
    </span>
  ));
}
