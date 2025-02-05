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
    },
    onError: () => {
      toast({ 
        title: "Error al actualizar estadísticas",
        variant: "destructive"
      });
    },
  });

  const addEvent = useMutation({
    mutationFn: async (event: { playerId: number; team: string; eventType: string; points?: number }) => {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Error al registrar evento");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      toast({ title: "Evento registrado correctamente" });
    },
    onError: (error: Error) => {
      toast({
        title: "Error al registrar evento",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const handleAction = async (
    player: Player, 
    action: { points?: number; rebounds?: number; assists?: number }
  ) => {
    // Primero actualizamos las estadísticas
    await updateStats.mutateAsync({ playerId: player.id, ...action });

    // Luego registramos el evento correspondiente
    if (action.points) {
      addEvent.mutate({ 
        playerId: player.number,
        team: player.team,
        eventType: `Anotación de ${action.points} puntos`,
        points: action.points
      });
    } else if (action.rebounds) {
      addEvent.mutate({ 
        playerId: player.number,
        team: player.team,
        eventType: "Capturó un rebote"
      });
    } else if (action.assists) {
      addEvent.mutate({ 
        playerId: player.number,
        team: player.team,
        eventType: "Dio una asistencia"
      });
    }
  };

  return (
    <div className="space-y-4">
      {players.map(player => (
        <Card key={player.id} className="p-4 hover:shadow-lg transition-shadow">
          <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
            <div>
              <h3 className="text-lg font-bold">
                #{player.number} {player.name}
              </h3>
              <div className="grid grid-cols-3 gap-4 mt-2">
                <div>
                  <div className="text-sm text-gray-500">PTS</div>
                  <div className="font-bold text-lg">{player.points}</div>
                </div>
                <div>
                  <div className="text-sm text-gray-500">REB</div>
                  <div className="font-bold text-lg">{player.rebounds}</div>
                </div>
                <div>
                  <div className="text-sm text-gray-500">AST</div>
                  <div className="font-bold text-lg">{player.assists}</div>
                </div>
              </div>
            </div>

            <div className="flex gap-2 flex-wrap">
              <button
                className="px-4 py-2 bg-[#C9082A] text-white rounded shadow-md hover:bg-opacity-90 transition-colors font-semibold"
                onClick={() => handleAction(player, { points: 3 })}
              >
                +3 PTS
              </button>
              <button
                className="px-4 py-2 bg-[#C9082A] text-white rounded shadow-md hover:bg-opacity-90 transition-colors font-semibold"
                onClick={() => handleAction(player, { points: 2 })}
              >
                +2 PTS
              </button>
              <button
                className="px-4 py-2 bg-[#17408B] text-white rounded shadow-md hover:bg-opacity-90 transition-colors font-semibold"
                onClick={() => handleAction(player, { rebounds: 1 })}
              >
                +REB
              </button>
              <button
                className="px-4 py-2 bg-[#17408B] text-white rounded shadow-md hover:bg-opacity-90 transition-colors font-semibold"
                onClick={() => handleAction(player, { assists: 1 })}
              >
                +AST
              </button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}