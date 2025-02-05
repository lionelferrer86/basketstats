import { Card } from "@/components/ui/card";
import { useTeamNames } from "@/contexts/TeamContext";
import type { Player } from "@shared/schema";

interface ScoreboardProps {
  players: Player[];
}

export function Scoreboard({ players }: ScoreboardProps) {
  const { teamNames } = useTeamNames();

  const getTeamStats = (team: "home" | "away") => {
    const teamPlayers = players.filter(p => p.team === team);
    return {
      points: teamPlayers.reduce((sum, p) => sum + p.points, 0),
      twoPointShots: teamPlayers.reduce((sum, p) => sum + p.twoPointShots, 0),
      threePointShots: teamPlayers.reduce((sum, p) => sum + p.threePointShots, 0),
      rebounds: teamPlayers.reduce((sum, p) => sum + p.rebounds, 0),
      assists: teamPlayers.reduce((sum, p) => sum + p.assists, 0),
    };
  };

  const homeStats = getTeamStats("home");
  const awayStats = getTeamStats("away");

  return (
    <Card className="p-8 bg-white shadow-lg flex-1 max-w-3xl">
      <div className="flex justify-between items-start">
        {/* Local Team */}
        <div className="text-center flex-1">
          <h2 className="text-3xl font-bold text-[#C9082A] mb-2">{teamNames.home}</h2>
          <div className="text-5xl font-bold mb-4">{homeStats.points}</div>
          <div className="grid grid-cols-2 gap-4 text-sm text-gray-600">
            <div>
              <div className="font-semibold">Tiros de 2</div>
              <div>{homeStats.twoPointShots}</div>
            </div>
            <div>
              <div className="font-semibold">Tiros de 3</div>
              <div>{homeStats.threePointShots}</div>
            </div>
            <div>
              <div className="font-semibold">Rebotes</div>
              <div>{homeStats.rebounds}</div>
            </div>
            <div>
              <div className="font-semibold">Asistencias</div>
              <div>{homeStats.assists}</div>
            </div>
          </div>
        </div>

        <div className="text-2xl font-bold px-8 pt-4">VS</div>

        {/* Away Team */}
        <div className="text-center flex-1">
          <h2 className="text-3xl font-bold text-[#17408B] mb-2">{teamNames.away}</h2>
          <div className="text-5xl font-bold mb-4">{awayStats.points}</div>
          <div className="grid grid-cols-2 gap-4 text-sm text-gray-600">
            <div>
              <div className="font-semibold">Tiros de 2</div>
              <div>{awayStats.twoPointShots}</div>
            </div>
            <div>
              <div className="font-semibold">Tiros de 3</div>
              <div>{awayStats.threePointShots}</div>
            </div>
            <div>
              <div className="font-semibold">Rebotes</div>
              <div>{awayStats.rebounds}</div>
            </div>
            <div>
              <div className="font-semibold">Asistencias</div>
              <div>{awayStats.assists}</div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}