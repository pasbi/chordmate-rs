import { Card } from "./ui";

/** `max` is what the player could have scored at best; null where that isn't counted. */
export type Standing = { player: string; points: number; max: number | null };

/** The players by points, the best first; equal points share a place. */
export function Scoreboard({ title, standings }: { title: string; standings: Standing[] }) {
  const ranked = [...standings].sort((a, b) => b.points - a.points);
  return (
    <Card title={title}>
      <ol className="flex flex-col gap-2">
        {ranked.map((standing, index) => {
          const place = ranked.findIndex((other) => other.points === standing.points) + 1;
          return (
            <li
              key={index}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl ${
                place === 1 ? "bg-fuchsia-500/25 ring-1 ring-fuchsia-400/60" : "bg-indigo-950/60"
              }`}
            >
              <span className="w-8 text-center font-bold tabular-nums text-fuchsia-200">
                {place}.
              </span>
              <span className="flex-1 min-w-0 break-words font-medium">{standing.player}</span>
              <span className="font-bold tabular-nums">{standing.points}</span>
              {standing.max !== null && (
                <span className="text-sm text-indigo-300 tabular-nums">/ {standing.max}</span>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
