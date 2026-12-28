/**
 * A game's randomness comes from a seed: a short text from which the songs, their order, the
 * passages played, the wrong answers on offer and the wheel's categories all follow. The same
 * seed with the same playlist and settings gives the same game again.
 */
import type { Random } from "./game";

/** Letters and digits that aren't mistaken for one another when read out or typed. */
const SEED_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const SEED_LENGTH = 6;
const MAX_SEED_LENGTH = 40;
export const SEED_PARAMETER = "seed";

/** A number from a text, spread over 32 bits (the FNV-1a hash). */
function hashed(text: string) {
  let hash = 0x811c9dc5;
  for (const character of text) {
    hash ^= character.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Random numbers that are the same for the same seed (the mulberry32 generator). */
export function seededRandom(seed: string): Random {
  let state = hashed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh seed, short enough to read out. */
export function newSeed(random: Random) {
  return Array.from(
    { length: SEED_LENGTH },
    () => SEED_ALPHABET[Math.floor(random() * SEED_ALPHABET.length)]
  ).join("");
}

/** A seed as typed or linked: without the space around it, and not endlessly long. */
export function tidySeed(text: string) {
  return text.trim().slice(0, MAX_SEED_LENGTH);
}

/** The seed a page address asks for (`?seed=…`), or null if it names none. */
export function seedOfAddress(search: string) {
  const seed = tidySeed(new URLSearchParams(search).get(SEED_PARAMETER) ?? "");
  return seed === "" ? null : seed;
}

/** The page address with `seed` in it, or without any if null. */
export function addressWithSeed(address: string, seed: string | null) {
  const url = new URL(address);
  if (seed === null) {
    url.searchParams.delete(SEED_PARAMETER);
  } else {
    url.searchParams.set(SEED_PARAMETER, seed);
  }
  return url.toString();
}
