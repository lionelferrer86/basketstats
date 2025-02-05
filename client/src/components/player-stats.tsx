import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BarChart2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import type { Player } from "@shared/schema";

interface PlayerStatsProps {
  players: Player[];
}

// Componente para el modal de estadísticas
function StatsDialog({ player, isOpen, onClose }: {
  player: Player;
  isOpen: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Estadísticas de {player.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-6 py-4">
          <div className="text-center border-b pb-4">
            <div className="text-2xl font-bold mb-1">{player.points}</div>
            <div className="text-sm text-gray-500">Puntos Totales</div>
          </div>
          <div className="grid grid-cols-2 gap-4 border-b pb-4">
            <div className="text-center">
              <div className="text-xl font-bold">{player.twoPointShots}</div>
              <div className="text-sm text-gray-500">Tiros de 2pts</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold">{player.threePointShots}</div>
              <div className="text-sm text-gray-500">Tiros de 3pts</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="text-center">
              <div className="text-xl font-bold">{player.rebounds}</div>
              <div className="text-sm text-gray-500">Rebotes</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold">{player.assists}</div>
              <div className="text-sm text-gray-500">Asistencias</div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PlayerStats({ players }: PlayerStatsProps) {
  const { toast } = useToast();
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);

  const updateStats = useMutation({
    mutationFn: async ({
      playerId,
      points,
      rebounds,
      assists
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
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Failed to update stats");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/players"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error al actualizar estadísticas",
        description: error.message,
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
    try {
      // Primero actualizamos las estadísticas y esperamos que termine
      await updateStats.mutateAsync({ playerId: player.id, ...action });

      // Solo después de actualizar las estadísticas, registramos el evento
      if (action.points) {
        await addEvent.mutateAsync({
          playerId: player.number,
          team: player.team,
          eventType: `Anotación de ${action.points} puntos`,
          points: action.points
        });
      } else if (action.rebounds) {
        await addEvent.mutateAsync({
          playerId: player.number,
          team: player.team,
          eventType: "Capturó un rebote"
        });
      } else if (action.assists) {
        await addEvent.mutateAsync({
          playerId: player.number,
          team: player.team,
          eventType: "Dio una asistencia"
        });
      }
    } catch (error) {
      // Los errores ya son manejados por los onError de las mutaciones
      console.error("Error en handleAction:", error);
    }
  };

  return (
    <div className="space-y-4">
      {players.map(player => (
        <Card key={player.id} className="p-4 hover:shadow-lg transition-shadow">
          <div className="space-y-4">
            {/* Header con número, nombre y botón de estadísticas */}
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold">#{player.number}</span>
                <span className="text-lg">{player.name}</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedPlayer(player)}
                className="hover:bg-gray-100"
              >
                <BarChart2 className="h-4 w-4" />
              </Button>
            </div>

            {/* Botones de acciones */}
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => handleAction(player, { points: 3 })}
                className="bg-[#C9082A] hover:bg-opacity-90"
              >
                +3 PTS
              </Button>
              <Button
                onClick={() => handleAction(player, { points: 2 })}
                className="bg-[#C9082A] hover:bg-opacity-90"
              >
                +2 PTS
              </Button>
              <Button
                onClick={() => handleAction(player, { rebounds: 1 })}
                className="bg-[#17408B] hover:bg-opacity-90"
              >
                +REB
              </Button>
              <Button
                onClick={() => handleAction(player, { assists: 1 })}
                className="bg-[#17408B] hover:bg-opacity-90"
              >
                +AST
              </Button>
            </div>
          </div>
        </Card>
      ))}

      {/* Modal de estadísticas */}
      {selectedPlayer && (
        <StatsDialog
          player={selectedPlayer}
          isOpen={!!selectedPlayer}
          onClose={() => setSelectedPlayer(null)}
        />
      )}
    </div>
  );
}