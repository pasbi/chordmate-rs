/**
 * The "categories" question set: each round asks one thing about one song (or a few), chosen
 * by a wheel. Every category gives at most CATEGORY_POINTS, so that the wheel decides what is
 * asked, not how much can be won.
 */
import {
  artistLabel,
  buildRound,
  choiceOptions,
  isAsked,
  OPTION_COUNT,
  type QuizTrack,
  type Random,
  type Round,
  shuffled,
} from "./game";

export const CATEGORIES = ["title", "artist", "year", "shortest", "sort", "cover"] as const;
/**
 * - `title`, `artist`, `year`: a snippet plays, and that one thing is asked.
 * - `shortest`: the title from a moment of the song; more can be heard for fewer points.
 * - `sort`: a few songs, named by artist and title, are put in the order they came out.
 * - `cover`: the album from its cover, which starts blurred and sharpens.
 */
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_POINTS = 10;

/**
 * How a category is called and explained: on the wheel, as a heading, to the one player of a
 * turn (`description`) and to all players at their buzzers (`buzzerDescription`).
 */
export const CATEGORY_INFO: Record<
  Category,
  { name: string; onWheel: string; description: string; buzzerDescription: string }
> = {
  title: {
    name: "Song erraten",
    onWheel: "Song",
    description: "Ein Ausschnitt läuft. Welcher Song ist es?",
    buzzerDescription:
      "Der Song läuft. Wer zuerst buzzert, nennt ihn; je früher, desto mehr Punkte.",
  },
  artist: {
    name: "Interpret erraten",
    onWheel: "Interpret",
    description: "Ein Ausschnitt läuft. Von wem ist der Song?",
    buzzerDescription:
      "Der Song läuft. Wer zuerst buzzert, nennt den Interpreten; je früher, desto mehr Punkte.",
  },
  year: {
    name: "Jahr erraten",
    onWheel: "Jahr",
    description:
      "Ein Ausschnitt läuft. Aus welchem Jahr ist der Song? Ein Jahr daneben gibt noch die meisten Punkte.",
    buzzerDescription:
      "Ohne Buzzer: Der Song läuft, alle raten sein Jahr, und wer am nächsten liegt, gewinnt.",
  },
  shortest: {
    name: "Nur ein Moment",
    onWheel: "Moment",
    description:
      "Du hörst nur einen Moment eines Songs. Nenne ihn, oder höre mehr davon für weniger Punkte.",
    buzzerDescription:
      "Ihr hört nur einen Moment eines Songs. Buzzert, um ihn zu nennen, oder lasst mehr davon laufen für weniger Punkte.",
  },
  sort: {
    name: "Ordnen",
    onWheel: "Ordnen",
    description:
      "Vier Songs, keine Musik. Bringe sie in die Reihenfolge, in der sie erschienen sind.",
    buzzerDescription:
      "Vier Songs, keine Musik. Buzzere, sobald du weißt, in welcher Reihenfolge sie erschienen sind, und ordne sie dann. Nur eine ganz richtige Reihenfolge zählt.",
  },
  cover: {
    name: "Album erraten",
    onWheel: "Cover",
    description:
      "Ein Albumcover wird immer schärfer. Je früher du das Album nennst, desto mehr Punkte.",
    buzzerDescription:
      "Ein Albumcover wird immer schärfer. Wer zuerst buzzert, nennt das Album; je früher, desto mehr Punkte.",
  },
};

/**
 * How much of the song is heard at each step of `shortest`, and what the title is then worth:
 * the first piece is as long as the game's settings say (`shortestMs`), the second three times
 * and the last ten times as long.
 */
export function shortestSteps(shortestMs: number) {
  return [
    { lengthMs: shortestMs, points: 10 },
    { lengthMs: 3 * shortestMs, points: 7 },
    { lengthMs: 10 * shortestMs, points: 4 },
  ] as const;
}

/** A length in seconds as the pages show it: "3", or "7,5" where it isn't whole. */
export function secondsLabel(lengthMs: number) {
  return (lengthMs / 1000).toLocaleString("de");
}

/** How many songs are put in order in `sort`. */
export const SORT_SIZE = 4;

/** How long a cover takes to become sharp, and what the album is worth from then on. */
export const COVER_REVEAL_MS = 20000;
const MIN_COVER_POINTS = 4;

/** The points for the right album `elapsedMs` after its cover began to sharpen. */
export function coverPoints(elapsedMs: number) {
  const revealed = Math.min(Math.max(elapsedMs / COVER_REVEAL_MS, 0), 1);
  return Math.round(CATEGORY_POINTS - (CATEGORY_POINTS - MIN_COVER_POINTS) * revealed);
}

/**
 * The points for an order of songs, given their years in that order (oldest meant first): the
 * share of pairs of songs that stand the right way round. Songs of the same year are right
 * either way.
 */
export function sortPoints(years: readonly number[]) {
  const pairCount = (years.length * (years.length - 1)) / 2;
  if (pairCount === 0) {
    return CATEGORY_POINTS;
  }
  const right = pairCount - wrongPairs(years).length;
  return Math.round((CATEGORY_POINTS * right) / pairCount);
}

/**
 * The pairs of songs that stand the wrong way round in an order, given their years in that
 * order: for each, the places of the upper and the lower song, the upper being the newer one.
 */
export function wrongPairs(years: readonly number[]): { upper: number; lower: number }[] {
  return years.flatMap((year, upper) =>
    years.flatMap((later, lower) => (lower > upper && year > later ? [{ upper, lower }] : []))
  );
}

/** The list with the element at `from` moved to `to`, the others keeping their order. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const rest = list.filter((_, index) => index !== from);
  return [...rest.slice(0, to), list[from], ...rest.slice(to)];
}

/** An album as an answer to choose: its name and whose it is. */
/** Between a choice's main part and what tells it apart from others like it, as in "Album · Artist". */
export const CHOICE_DETAIL_SEPARATOR = " · ";

export function albumLabel(track: QuizTrack) {
  return `${track.album}${CHOICE_DETAIL_SEPARATOR}${artistLabel(track)}`;
}

/** A choice's main part and its detail, which is null if it has none. */
export function choiceParts(choice: string) {
  // The last one: an artist's name is less likely to hold the separator than an album's.
  const cut = choice.lastIndexOf(CHOICE_DETAIL_SEPARATOR);
  return cut < 0
    ? { main: choice, detail: null }
    : { main: choice.slice(0, cut), detail: choice.slice(cut + CHOICE_DETAIL_SEPARATOR.length) };
}

function hasCover(track: QuizTrack) {
  return track.onProperAlbum && track.coverUrl !== null && track.album !== "";
}

/** One round of a game with categories, with everything asked in it. */
export type CategoryRound =
  | { category: "title" | "artist" | "year" | "shortest"; round: Round }
  | { category: "cover"; round: Round; albumOptions: string[] }
  /** The songs in the order they are first shown, which is random. */
  | { category: "sort"; rounds: Round[] };

function distinctCount(values: readonly (string | number)[]) {
  return new Set(values).size;
}

/**
 * The categories on the wheel: those of the `wanted` ones that the playlist can fill, in the
 * usual order. Sorting needs songs of different years, covers need songs from several real
 * albums, and an artist can't be asked among songs of only one. If the playlist can fill none
 * of the wanted ones, the song's title is asked, which always works.
 */
export function availableCategories(
  tracks: readonly QuizTrack[],
  wanted: readonly Category[]
): Category[] {
  const years = tracks.flatMap((track) => track.albumYear ?? []);
  const albums = tracks.filter(hasCover).map(albumLabel);
  const allowed: Record<Category, boolean> = {
    title: true,
    shortest: true,
    artist: distinctCount(tracks.map(artistLabel)) >= 2,
    year: years.length > 0,
    sort: distinctCount(years) >= SORT_SIZE,
    cover: distinctCount(albums) >= OPTION_COUNT,
  };
  const available = CATEGORIES.filter((category) => allowed[category] && wanted.includes(category));
  return available.length === 0 ? ["title"] : available;
}

/**
 * Deals a playlist's songs out to the rounds in random order, so that none comes up twice
 * while another would do: of the songs that suit a round, it deals one not yet asked in the
 * round's category, and of those the one that came up least often in the game so far.
 */
function dealer(tracks: readonly QuizTrack[], random: Random) {
  const order = shuffled(tracks, random);
  const uses = new Map<string, number>();
  const asked = new Map<Category, Set<string>>();
  /** How little a song is wanted for a category: the lower, the sooner it is dealt. */
  const reluctance = (category: Category, track: QuizTrack) =>
    (asked.get(category)?.has(track.uri) ? order.length : 0) + (uses.get(track.uri) ?? 0);
  return {
    /** The next song for `category` that `suits`, not yet dealt; null if no song suits. */
    pick: (category: Category, suits: (track: QuizTrack) => boolean) => {
      const candidates = order.filter(suits);
      if (candidates.length === 0) {
        return null;
      }
      // The first of the least reluctant, so that equal ones come in the shuffled order.
      return candidates.reduce((best, track) =>
        reluctance(category, track) < reluctance(category, best) ? track : best
      );
    },
    /** Notes that the songs are asked in a round of `category`. */
    deal: (category: Category, dealt: readonly QuizTrack[]) => {
      const inCategory = asked.get(category) ?? new Set<string>();
      asked.set(category, inCategory);
      for (const track of dealt) {
        inCategory.add(track.uri);
        uses.set(track.uri, (uses.get(track.uri) ?? 0) + 1);
      }
    },
  };
}

/**
 * The rounds of a game: a category for each, never the same twice in a row, and its songs.
 * Where no songs suit the category drawn, the round asks for the title instead.
 * The songs' years are the albums' for now (see QuizApp's settleYear).
 */
export function planCategoryGame(
  tracks: readonly QuizTrack[],
  roundCount: number,
  snippetLengthMs: number,
  shortestMs: number,
  wanted: readonly Category[],
  random: Random
): CategoryRound[] {
  const categories = availableCategories(tracks, wanted);
  const songs = dealer(tracks, random);
  const roundOf = (track: QuizTrack, lengthMs: number) =>
    buildRound(track, tracks, track.albumYear, lengthMs, random);
  const any = () => true;
  /** The next song for a round of `category`, noted as asked there. */
  const draw = (category: Category, suits: (track: QuizTrack) => boolean) => {
    const track = songs.pick(category, suits);
    if (track !== null) {
      songs.deal(category, [track]);
    }
    return track;
  };
  const titleRound = (): CategoryRound => ({
    category: "title",
    round: roundOf(draw("title", any)!, snippetLengthMs),
  });

  const plan = (category: Category): CategoryRound => {
    switch (category) {
      case "title":
        return titleRound();
      case "shortest": {
        const longest = shortestSteps(shortestMs)[2].lengthMs;
        return { category, round: roundOf(draw(category, any)!, longest) };
      }
      case "artist": {
        const round = roundOf(draw(category, any)!, snippetLengthMs);
        return isAsked(round.artistOptions) ? { category, round } : { category: "title", round };
      }
      case "year": {
        const track = draw(category, (candidate) => candidate.albumYear !== null);
        return track === null ? titleRound() : { category, round: roundOf(track, snippetLengthMs) };
      }
      case "cover": {
        const track = draw(category, hasCover);
        if (track === null) {
          return titleRound();
        }
        const others = tracks.filter(hasCover).map(albumLabel);
        return {
          category,
          round: roundOf(track, snippetLengthMs),
          albumOptions: choiceOptions(albumLabel(track), others, random),
        };
      }
      case "sort": {
        const chosen: QuizTrack[] = [];
        while (chosen.length < SORT_SIZE) {
          const years = chosen.map((track) => track.albumYear);
          const track = songs.pick(
            category,
            (candidate) => candidate.albumYear !== null && !years.includes(candidate.albumYear)
          );
          if (track === null) {
            return titleRound();
          }
          chosen.push(track);
        }
        songs.deal(category, chosen);
        return { category, rounds: chosen.map((track) => roundOf(track, snippetLengthMs)) };
      }
    }
  };

  const rounds: CategoryRound[] = [];
  for (let i = 0; i < roundCount; i++) {
    const previous = rounds.at(-1)?.category;
    const others = categories.filter((category) => category !== previous);
    const choices = others.length === 0 ? categories : others;
    rounds.push(plan(choices[Math.floor(random() * choices.length)]));
  }
  return rounds;
}

/** The songs of a round. */
export function roundsOf(planned: CategoryRound): Round[] {
  return planned.category === "sort" ? planned.rounds : [planned.round];
}

/** Whether a round is scored by when its songs came out. */
export function needsYears(planned: CategoryRound) {
  return planned.category === "year" || planned.category === "sort";
}

/**
 * The songs of a game in the order their years are to be looked up: first those of the rounds
 * scored by years, in the order they come up, then the others, whose years are only shown.
 */
export function plannedTracks(plan: readonly CategoryRound[]): QuizTrack[] {
  const tracksOf = (rounds: readonly CategoryRound[]) =>
    rounds.flatMap(roundsOf).map((round) => round.track);
  return [
    ...tracksOf(plan.filter(needsYears)),
    ...tracksOf(plan.filter((planned) => !needsYears(planned))),
  ];
}

/**
 * The plan with a round at `index` that can be played now. A round scored by years whose
 * songs' years aren't looked up yet (`yearKnown`) changes places with the next later round
 * that is ready, if possible one of another category than the round before. The game's rounds
 * stay the same; only their order gives way to how fast the years come in.
 */
export function withPlayableRound(
  plan: readonly CategoryRound[],
  index: number,
  yearKnown: (round: Round) => boolean
): CategoryRound[] {
  const ready = (planned: CategoryRound) =>
    !needsYears(planned) || roundsOf(planned).every(yearKnown);
  if (index >= plan.length || ready(plan[index])) {
    return [...plan];
  }
  const later = plan.map((_, i) => i).filter((i) => i > index && ready(plan[i]));
  const before = plan[index - 1]?.category;
  const swap = later.find((i) => plan[i].category !== before) ?? later[0];
  if (swap === undefined) {
    return [...plan];
  }
  return plan.map((planned, i) => (i === index ? plan[swap] : i === swap ? plan[index] : planned));
}

/**
 * Which round a game is in, for its `spinIndex`th spin of `spinCount`: a round is over once
 * every player has spun the wheel.
 */
export function roundLabel(spinIndex: number, spinCount: number, playerCount: number) {
  const round = Math.floor(spinIndex / playerCount) + 1;
  return `Runde ${round} von ${Math.ceil(spinCount / playerCount)}`;
}
