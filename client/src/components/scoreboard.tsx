import { Card } from "@/components/ui/card";
import { useTeamNames } from "@/contexts/TeamContext";
import type { Player } from "@shared/schema";

interface ScoreboardProps {
  players: Player[];
}

export function Scoreboard({ players }: ScoreboardProps) {
  const { teamNames } = useTeamNames();

  const homeScore = players
    .filter(p => p.team === "home")
    .reduce((sum, p) => sum + p.points, 0);

  const awayScore = players
    .filter(p => p.team === "away")
    .reduce((sum, p) => sum + p.points, 0);

  return (
    <Card className="p-8 bg-white shadow-lg flex-1 max-w-3xl">
      <div className="flex justify-between items-center">
        <div className="text-center flex-1">
          <h2 className="text-3xl font-bold text-[#C9082A] mb-2">{teamNames.home}</h2>
          <div className="text-5xl font-bold">{homeScore}</div>
        </div>

        <div className="text-2xl font-bold px-8">VS</div>

        <div className="text-center flex-1">
          <h2 className="text-3xl font-bold text-[#17408B] mb-2">{teamNames.away}</h2>
          <div className="text-5xl font-bold">{awayScore}</div>
        </div>
      </div>
    </Card>
  );
}