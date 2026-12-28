import { describe, it, expect } from "vitest";
import { addressWithSeed, newSeed, seededRandom, seedOfAddress, tidySeed } from "./random";

function firstNumbers(seed: string) {
  const random = seededRandom(seed);
  return Array.from({ length: 5 }, random);
}

describe("seededRandom", () => {
  it("gives the same numbers for the same seed", () => {
    expect(firstNumbers("party")).toEqual(firstNumbers("party"));
  });

  it("gives other numbers for another seed, even a similar one", () => {
    expect(firstNumbers("party")).not.toEqual(firstNumbers("partz"));
  });

  it("stays within [0, 1) and spreads out", () => {
    const random = seededRandom("spread");
    const numbers = Array.from({ length: 2000 }, random);
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...numbers)).toBeLessThan(1);
    const mean = numbers.reduce((sum, number) => sum + number, 0) / numbers.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
  });
});

describe("newSeed", () => {
  it("is six characters that can't be mistaken for one another", () => {
    expect(newSeed(seededRandom("x"))).toMatch(/^[a-hjkmnp-z2-9]{6}$/);
  });
});

describe("seeds in the page address", () => {
  it("reads the seed a link names", () => {
    expect(seedOfAddress("?seed=abc234")).toBe("abc234");
    expect(seedOfAddress("?seed=%20my%20party%20")).toBe("my party");
  });

  it("finds none where the link names none", () => {
    expect(seedOfAddress("")).toBeNull();
    expect(seedOfAddress("?seed=")).toBeNull();
  });

  it("puts a seed into the address and takes it out again", () => {
    expect(addressWithSeed("https://example.org/quiz", "abc234")).toBe(
      "https://example.org/quiz?seed=abc234"
    );
    expect(addressWithSeed("https://example.org/quiz?seed=abc234", null)).toBe(
      "https://example.org/quiz"
    );
  });

  it("cuts an endless seed short", () => {
    expect(tidySeed("x".repeat(100))).toHaveLength(40);
  });
});
