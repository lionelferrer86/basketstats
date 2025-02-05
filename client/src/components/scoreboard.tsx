import { Card } from "@/components/ui/card";
import { useTeamNames } from "@/contexts/TeamContext";
import { TeamStatsDialog } from "./team-stats-dialog";
import type { Player } from "@shared/schema";

interface ScoreboardProps {
  players: Player[];
  showStats: boolean;
  setShowStats: (show: boolean) => void;
}

export function Scoreboard({ players, showStats, setShowStats }: ScoreboardProps) {
  const { teamNames } = useTeamNames();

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

      <TeamStatsDialog
        isOpen={showStats}
        onClose={() => setShowStats(false)}
        players={players}
      />
    </Card>
  );
}