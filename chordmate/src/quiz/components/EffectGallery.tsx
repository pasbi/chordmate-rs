import { useState } from "react";
import { playerColors } from "../lib/players";
import {
  BubblesFromTheMiddle,
  ConfettiBurst,
  ConfettiFromTheRim,
  ConfettiMaelstrom,
  Drain,
  FireworksFromTheRim,
  RainOnAPond,
  RingsFromTheMiddle,
  Twinkles,
  Whirl,
} from "./AllSidesEffects";
import { Bubbles, Confetti, Fireworks, Rain } from "./Celebration";
import { EMOJI_SETS, type Look, SAD_EMOJI_SETS } from "./effectParts";
import { Card, QuizButton } from "./ui";

type Effect = (props: { look: Look }) => React.ReactNode;
type Listed = { name: string; Effect: Effect };
type Group = { title: string; sad: boolean; effects: readonly Listed[] };

const GROUPS: readonly Group[] = [
  {
    title: "Von allen Seiten gleich – Freude",
    sad: false,
    effects: [
      { name: "Konfetti aus der Mitte", Effect: ConfettiBurst },
      { name: "Konfetti vom Rand", Effect: ConfettiFromTheRim },
      { name: "Konfetti-Strudel", Effect: ConfettiMaelstrom },
      { name: "Feuerwerk vom Rand", Effect: FireworksFromTheRim },
      { name: "Seifenblasen aus der Mitte", Effect: BubblesFromTheMiddle },
      { name: "Ringe aus der Mitte", Effect: RingsFromTheMiddle },
      { name: "Funkeln", Effect: Twinkles },
      { name: "Wirbel", Effect: Whirl },
    ],
  },
  {
    title: "Von allen Seiten gleich – Pech",
    sad: true,
    effects: [
      { name: "Regen von oben gesehen", Effect: RainOnAPond },
      { name: "Abfluss", Effect: Drain },
    ],
  },
  {
    title: "Mit oben und unten – Freude",
    sad: false,
    effects: [
      { name: "Konfetti", Effect: Confetti },
      { name: "Feuerwerk", Effect: Fireworks },
      { name: "Seifenblasen", Effect: Bubbles },
    ],
  },
  { title: "Mit oben und unten – Pech", sad: true, effects: [{ name: "Regen", Effect: Rain }] },
];

const MAX_PLAYERS = 4;

/** A row of choices, of which one is taken. */
function Choice({
  label,
  options,
  chosen,
  onChoose,
}: {
  label: string;
  options: readonly string[];
  chosen: number;
  onChoose: (index: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-24 text-indigo-200">{label}</span>
      {options.map((option, index) => (
        <QuizButton
          key={option}
          variant={index === chosen ? "primary" : "quiet"}
          aria-pressed={index === chosen}
          onClick={() => onChoose(index)}
        >
          {option}
        </QuizButton>
      ))}
    </div>
  );
}

/**
 * Every show of the quiz, to be played at a tap and compared: those that look alike from
 * every side of the table and those that have an up and a down (see Celebration.tsx for
 * which a game plays). Not part of a game; opened
 * with `?effekte` in the quiz's address.
 */
export function EffectGallery() {
  const [playerCount, setPlayerCount] = useState(2);
  const [emojiSet, setEmojiSet] = useState(0);
  // The show being played, and how many were played before it: each starts from its beginning.
  const [playing, setPlaying] = useState<{ group: Group; listed: Listed; run: number } | null>(
    null
  );
  const emojisOf = (group: Group) => {
    const sets = group.sad ? SAD_EMOJI_SETS : EMOJI_SETS;
    return sets[emojiSet % sets.length];
  };
  return (
    <div className="fixed inset-0 overflow-y-auto bg-indigo-950 text-indigo-50">
      <div className="relative mx-auto max-w-4xl flex flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-extrabold tracking-tight">
          <span className="text-fuchsia-400">♪</span> Song-Quiz: Effekte
        </h1>
        <Card title="Aussehen">
          <Choice
            label="Farben von"
            options={Array.from({ length: MAX_PLAYERS }, (_, index) => `${index + 1} Spieler`)}
            chosen={playerCount - 1}
            onChoose={(index) => setPlayerCount(index + 1)}
          />
          <Choice
            label="Teile"
            options={["Formen", "Emojis 1", "Emojis 2", "Emojis 3"]}
            chosen={emojiSet}
            onChoose={setEmojiSet}
          />
        </Card>
        {GROUPS.map((group) => (
          <Card key={group.title} title={group.title}>
            <div className="flex flex-wrap gap-2">
              {group.effects.map((listed) => (
                <QuizButton
                  key={listed.name}
                  variant={playing?.listed === listed ? "primary" : "quiet"}
                  onClick={() => setPlaying({ group, listed, run: (playing?.run ?? 0) + 1 })}
                >
                  {listed.name}
                </QuizButton>
              ))}
            </div>
          </Card>
        ))}
      </div>
      {playing !== null && (
        <div
          aria-hidden
          className="celebration fixed inset-0 z-10 overflow-hidden pointer-events-none"
        >
          <playing.listed.Effect
            key={playing.run}
            look={{
              colors: Array.from({ length: playerCount }, (_, player) => playerColors(player).dots),
              emojis: emojisOf(playing.group),
            }}
          />
        </div>
      )}
    </div>
  );
}
