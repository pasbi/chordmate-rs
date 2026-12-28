import { describe, it, expect } from "vitest";
import {
  type BuzzerAction,
  bonusOrderFor,
  bonusPlayer,
  buzzerReducer,
  buzzerScores,
  canResume,
  newBuzzerRound,
  sitsOpposite,
  titlePoints,
  yearBonus,
} from "./buzzer";
import type { Round } from "./game";

const ROUND: Round = {
  track: {
    uri: "spotify:track:heroes",
    title: "Heroes",
    artists: ["David Bowie"],
    album: "Heroes",
    onProperAlbum: true,
    albumYear: 1977,
    coverUrl: null,
    durationMs: 200000,
    isrc: null,
  },
  year: 1977,
  snippetStartMs: 60000,
  titleOptions: ["Heroes", "Africa", "Jump", "Maniac"],
  artistOptions: ["David Bowie", "Toto", "Van Halen", "Queen"],
};

const LISTEN_MS = 30000;

function noPoints(playerCount: number) {
  return Array.from({ length: playerCount }, () => 0);
}

function play(actions: BuzzerAction[], playerCount = 3, roundIndex = 0) {
  return actions.reduce(
    buzzerReducer,
    newBuzzerRound(ROUND, roundIndex, LISTEN_MS, "rotate", noPoints(playerCount))
  );
}

describe("titlePoints", () => {
  it("gives more the earlier the buzz", () => {
    expect(titlePoints(0, LISTEN_MS)).toBe(10);
    expect(titlePoints(15000, LISTEN_MS)).toBe(8);
    expect(titlePoints(30000, LISTEN_MS)).toBe(5);
    expect(titlePoints(40000, LISTEN_MS)).toBe(5);
  });
});

describe("sitsOpposite", () => {
  it("seats the second half of the players at the far edge", () => {
    expect([0, 1].map((player) => sitsOpposite(player, 2))).toEqual([false, true]);
    expect([0, 1, 2].map((player) => sitsOpposite(player, 3))).toEqual([false, false, true]);
    expect([0, 1, 2, 3].map((player) => sitsOpposite(player, 4))).toEqual([
      false,
      false,
      true,
      true,
    ]);
  });
});

describe("yearBonus", () => {
  it("gives most of the bonus for one year off", () => {
    expect([0, 1, 2, 5, 6].map((off) => yearBonus(1977 + off, 1977))).toEqual([5, 4, 2, 1, 0]);
  });
});

describe("buzzerReducer", () => {
  it("lets the first to buzz answer, and ignores the others", () => {
    const state = play([
      { type: "start" },
      { type: "buzz", player: 1, listenedMs: 6000 },
      { type: "buzz", player: 2, listenedMs: 6100 },
    ]);
    expect(state).toMatchObject({ phase: "answering", buzzer: 1, listenedMs: 6000 });
  });

  it("ignores a buzz before the song plays", () => {
    expect(play([{ type: "buzz", player: 0, listenedMs: 0 }]).phase).toBe("ready");
  });

  it("gives the right title points by speed, and moves on to the bonus", () => {
    const state = play([
      { type: "start" },
      { type: "buzz", player: 1, listenedMs: 6000 },
      { type: "answer", title: "Heroes" },
    ]);
    expect(state).toMatchObject({ phase: "bonus", titleWinner: 1, titleScores: [0, 9, 0] });
  });

  it("penalizes a wrong title, locks the player out and strikes the title", () => {
    const wrong = play([
      { type: "start" },
      { type: "buzz", player: 1, listenedMs: 6000 },
      { type: "answer", title: "Africa" },
    ]);
    expect(wrong).toMatchObject({
      phase: "wrong",
      lockedOut: [1],
      struckTitles: ["Africa"],
      titleScores: [0, -5, 0],
    });
    const resumed = [
      { type: "resume" } as const,
      { type: "buzz", player: 1, listenedMs: 9000 } as const,
    ].reduce(buzzerReducer, wrong);
    expect(resumed).toMatchObject({ phase: "listening", buzzer: 1, listenedMs: 6000 });
  });

  it("counts running out of time as wrong, without striking a title", () => {
    const state = play([
      { type: "start" },
      { type: "buzz", player: 0, listenedMs: 1000 },
      { type: "answer", title: null },
    ]);
    expect(state).toMatchObject({ phase: "wrong", struckTitles: [], titleScores: [-5, 0, 0] });
  });

  it("doesn't resume a song once everyone is locked out, or it is nearly over", () => {
    const allOut = play(
      [
        { type: "start" },
        { type: "buzz", player: 0, listenedMs: 1000 },
        { type: "answer", title: "Africa" },
        { type: "resume" },
        { type: "buzz", player: 1, listenedMs: 2000 },
        { type: "answer", title: "Jump" },
      ],
      2
    );
    expect(canResume(allOut)).toBe(false);
    expect(buzzerReducer(allOut, { type: "resume" }).phase).toBe("bonus");

    const nearlyOver = play([
      { type: "start" },
      { type: "buzz", player: 0, listenedMs: 29000 },
      { type: "answer", title: "Africa" },
    ]);
    expect(canResume(nearlyOver)).toBe(false);
  });

  it("moves on to the bonus when the song ends unsolved", () => {
    expect(play([{ type: "start" }, { type: "timeUp" }])).toMatchObject({
      phase: "bonus",
      titleWinner: null,
    });
  });

  it("asks the players for their bonus answers in turn, starting one later each song", () => {
    const state = play([{ type: "start" }, { type: "timeUp" }], 3, 1);
    expect(bonusPlayer(state)).toBe(1);
    const second = buzzerReducer(state, { type: "bonus", answer: { artist: null, year: null } });
    expect(bonusPlayer(second)).toBe(2);
    const done = [
      { type: "bonus", answer: { artist: null, year: null } } as const,
      { type: "bonus", answer: { artist: null, year: null } } as const,
    ].reduce(buzzerReducer, second);
    expect(done.phase).toBe("scoring");
    expect(buzzerReducer(done, { type: "reveal" }).phase).toBe("reveal");
  });

  it("skips the bonus where nothing is asked", () => {
    const bare = { ...ROUND, year: null, artistOptions: ["David Bowie"] };
    const state = [{ type: "start" } as const, { type: "timeUp" } as const].reduce(
      buzzerReducer,
      newBuzzerRound(bare, 0, LISTEN_MS, "rotate", noPoints(2))
    );
    expect(state.phase).toBe("scoring");
  });
});

describe("bonusOrderFor", () => {
  it("rotates: the first place moves on by one with each song", () => {
    expect(bonusOrderFor("rotate", 0, 2, [0, 0, 0])).toEqual([0, 1, 2]);
    expect(bonusOrderFor("rotate", 4, 2, [0, 0, 0])).toEqual([1, 2, 0]);
  });

  it("puts whoever named the title last, the others in rotation", () => {
    expect(bonusOrderFor("winnerLast", 1, 1, [0, 0, 0])).toEqual([2, 0, 1]);
    expect(bonusOrderFor("winnerLast", 1, null, [0, 0, 0])).toEqual([1, 2, 0]);
  });

  it("puts the player with the fewest points last, equal points in rotation", () => {
    expect(bonusOrderFor("trailingLast", 0, null, [12, 30, 4])).toEqual([1, 0, 2]);
    expect(bonusOrderFor("trailingLast", 1, null, [5, 5, 5])).toEqual([1, 2, 0]);
  });
});

describe("the bonus order in a game", () => {
  const solvedBy = (player: number): BuzzerAction[] => [
    { type: "start" },
    { type: "buzz", player, listenedMs: 0 },
    { type: "answer", title: "Heroes" },
  ];

  it("lets the title's winner answer last where that is the rule", () => {
    const state = solvedBy(0).reduce(
      buzzerReducer,
      newBuzzerRound(ROUND, 0, LISTEN_MS, "winnerLast", [0, 0, 0])
    );
    expect(state.bonusOrder).toEqual([1, 2, 0]);
  });

  it("counts this song's buzzing when ordering by points", () => {
    // Player 2 trails by 4 before the song and leads after naming the title.
    const state = solvedBy(2).reduce(
      buzzerReducer,
      newBuzzerRound(ROUND, 0, LISTEN_MS, "trailingLast", [10, 12, 8])
    );
    expect(state.bonusOrder).toEqual([2, 1, 0]);
  });
});

describe("buzzerScores", () => {
  it("adds each player's bonus to their points from buzzing", () => {
    const state = play(
      [
        { type: "start" },
        { type: "buzz", player: 2, listenedMs: 0 },
        { type: "answer", title: "Africa" },
        { type: "resume" },
        { type: "buzz", player: 0, listenedMs: 15000 },
        { type: "answer", title: "Heroes" },
        // The bonus order of the second song: players 1, 2, 0.
        { type: "bonus", answer: { artist: "Toto", year: 1978 } },
        { type: "bonus", answer: { artist: "David Bowie", year: 1977 } },
        { type: "bonus", answer: { artist: "David Bowie", year: 1990 } },
      ],
      3,
      1
    );
    expect(buzzerScores(state, ROUND).map((score) => score.total)).toEqual([8 + 5, 4, -5 + 10]);
    expect(buzzerScores(state, ROUND)[1]).toEqual({
      title: 0,
      artist: 0,
      year: 4,
      answer: { artist: "Toto", year: 1978 },
      total: 4,
    });
  });

  it("leaves out what wasn't asked", () => {
    const state = play([{ type: "start" }, { type: "timeUp" }], 1);
    const bare = { ...ROUND, year: null, artistOptions: ["David Bowie"] };
    expect(buzzerScores(state, bare)[0]).toMatchObject({ artist: null, year: null, total: 0 });
  });
});
