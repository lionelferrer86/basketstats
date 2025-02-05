import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BarChart2 } from "lucide-react";
import { useState } from "react";
import { useTeamNames } from "@/contexts/TeamContext";
import { TeamStatsDialog } from "./team-stats-dialog";
import type { Player } from "@shared/schema";

interface ScoreboardProps {
  players: Player[];
}

export function Scoreboard({ players }: ScoreboardProps) {
  const { teamNames } = useTeamNames();
  const [showStats, setShowStats] = useState(false);

  const getTeamScore = (team: "home" | "away") => {
    return players
      .filter(p => p.team === team)
      .reduce((sum, p) => sum + p.points, 0);
  };

  const homeScore = getTeamScore("home");
  const awayScore = getTeamScore("away");

  return (
    <Card className="p-8 bg-white shadow-lg flex-1 max-w-3xl">
      <div className="flex justify-between items-center">
        {/* Local Team */}
        <div className="text-center flex-1">
          <h2 className="text-3xl font-bold text-[#C9082A] mb-2">{teamNames.home}</h2>
          <div className="text-6xl font-bold">{homeScore}</div>
        </div>

        <div className="text-2xl font-bold px-8">VS</div>

        {/* Away Team */}
        <div className="text-center flex-1">
          <h2 className="text-3xl font-bold text-[#17408B] mb-2">{teamNames.away}</h2>
          <div className="text-6xl font-bold">{awayScore}</div>
        </div>
      </div>

      <div className="mt-6 flex justify-center">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowStats(true)}
          className="flex items-center gap-2"
        >
          <BarChart2 className="h-4 w-4" />
          Ver Estadísticas
        </Button>
      </div>

      <TeamStatsDialog
        isOpen={showStats}
        onClose={() => setShowStats(false)}
        players={players}
      />
    </Card>
  );
}