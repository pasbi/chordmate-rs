import { describe, it, expect } from "vitest";
import { cleanTitle } from "./titles";

describe("cleanTitle", () => {
  it.each([
    ["Heroes - 2017 Remaster", "Heroes"],
    ["Bohemian Rhapsody - Remastered 2011", "Bohemian Rhapsody"],
    ["Take on Me", "Take on Me"],
    ["Stay (feat. Someone)", "Stay"],
    ["Stay (with Someone) [Radio Edit]", "Stay"],
    ["Under Pressure - Live at Wembley", "Under Pressure"],
    ['Eye of the Tiger - From "Rocky III"', "Eye of the Tiger"],
    ["Blue Monday (2016 Remaster)", "Blue Monday"],
  ])("removes what names the recording: %s", (title, expected) => {
    expect(cleanTitle(title)).toBe(expected);
  });

  it.each([
    "(Don't Fear) The Reaper",
    "Stay (I Missed You)",
    "Dancing with Myself",
    "Live and Let Die",
    "Anna - Lassmichrein Lassmichraus",
  ])("keeps what belongs to the title: %s", (title) => {
    expect(cleanTitle(title)).toBe(title);
  });

  it("keeps a title that is nothing but an addition", () => {
    expect(cleanTitle("(Live)")).toBe("(Live)");
  });
});
