import { Card } from "@/components/ui/card";
import type { Player } from "@shared/schema";

interface ScoreboardProps {
  players: Player[];
}

export function Scoreboard({ players }: ScoreboardProps) {
  const homeScore = players
    .filter(p => p.team === "home")
    .reduce((sum, p) => sum + p.points, 0);
    
  const awayScore = players
    .filter(p => p.team === "away")
    .reduce((sum, p) => sum + p.points, 0);

  return (
    <Card className="p-6 bg-white shadow-lg">
      <div className="flex justify-between items-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-[#C9082A]">HOME</h2>
          <div className="text-4xl font-bold">{homeScore}</div>
        </div>
        
        <div className="text-xl font-bold px-4">VS</div>
        
        <div className="text-center">
          <h2 className="text-2xl font-bold text-[#17408B]">AWAY</h2>
          <div className="text-4xl font-bold">{awayScore}</div>
        </div>
      </div>
    </Card>
  );
}
