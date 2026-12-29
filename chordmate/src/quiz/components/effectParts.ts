import type { CSSProperties } from "react";

/** What a show is made of: the players' `colors`, and emojis in place of plain shapes, if any. */
export type Look = { colors: readonly string[]; emojis: readonly string[] | null };

/** The plain look, and the sets of emojis a show can use instead of plain shapes. */
export const EMOJI_SETS: readonly (readonly string[] | null)[] = [
  null,
  ["🎵", "🎶", "🎸", "🎤", "🥁", "🎷", "🎺", "🎹"],
  ["🎉", "🎊", "🥳", "🎈", "🍾", "🪩"],
  ["⭐", "🌟", "✨", "💫"],
];

/** The same for a show after a miss: what goes with a miss, or with rain. */
export const SAD_EMOJI_SETS: readonly (readonly string[] | null)[] = [
  null,
  ["😢", "😭", "💔", "🥀", "😿"],
  ["🌧️", "💧", "☔", "⛈️"],
];

/** A number between `from` and `to`. */
export function between(from: number, to: number) {
  return from + Math.random() * (to - from);
}

/** `count` things, each made from its number. */
export function times<T>(count: number, make: (index: number) => T): T[] {
  return Array.from({ length: count }, (_, index) => make(index));
}

/** One of `colors`, or a lighter shade of it. */
export function shadeOf(colors: readonly string[], index: number) {
  return `color-mix(in srgb, ${colors[index % colors.length]}, white ${Math.round(between(0, 45))}%)`;
}

/** The look's emoji for the piece with this number; null for a plain shape. */
export function emojiOf({ emojis }: Look, index: number) {
  return emojis === null ? null : emojis[index % emojis.length];
}

/** How a piece shows in its color: filled with it as a plain shape, glowing in it as an emoji. */
export function inColor(color: string, plain: boolean, emojiSize: number): CSSProperties {
  return plain
    ? { background: color }
    : { fontSize: `${emojiSize}px`, lineHeight: 1, filter: `drop-shadow(0 0 5px ${color})` };
}
