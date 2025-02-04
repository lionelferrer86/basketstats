import { Card } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import type { Player } from "@shared/schema";

interface PlayerStatsProps {
  players: Player[];
}

export function PlayerStats({ players }: PlayerStatsProps) {
  const { toast } = useToast();
  
  const updateStats = useMutation({
    mutationFn: async ({ 
      playerId, 
      points = 0, 
      rebounds = 0, 
      assists = 0 
    }: {
      playerId: number;
      points?: number;
      rebounds?: number;
      assists?: number;
    }) => {
      const res = await fetch(`/api/players/${playerId}/stats`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ points, rebounds, assists }),
      });
      if (!res.ok) throw new Error("Failed to update stats");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/players"] });
      toast({ title: "Stats updated successfully" });
    },
    onError: () => {
      toast({ 
        title: "Failed to update stats",
        variant: "destructive"
      });
    },
  });

  return (
    <div className="space-y-4">
      {players.map(player => (
        <Card key={player.id} className="p-4">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-bold">
                #{player.number} {player.name}
              </h3>
              <div className="grid grid-cols-3 gap-4 mt-2">
                <div>
                  <div className="text-sm text-gray-500">PTS</div>
                  <div className="font-bold">{player.points}</div>
                </div>
                <div>
                  <div className="text-sm text-gray-500">REB</div>
                  <div className="font-bold">{player.rebounds}</div>
                </div>
                <div>
                  <div className="text-sm text-gray-500">AST</div>
                  <div className="font-bold">{player.assists}</div>
                </div>
              </div>
            </div>
            
            <div className="space-x-2">
              <button
                className="px-2 py-1 bg-[#C9082A] text-white rounded"
                onClick={() => updateStats.mutate({ 
                  playerId: player.id, 
                  points: 2 
                })}
              >
                +2 PTS
              </button>
              <button
                className="px-2 py-1 bg-[#17408B] text-white rounded"
                onClick={() => updateStats.mutate({ 
                  playerId: player.id, 
                  rebounds: 1 
                })}
              >
                +REB
              </button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
