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
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center">
              <div className="text-xl font-bold">{player.rebounds}</div>
              <div className="text-sm text-gray-500">Rebotes</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold">{player.assists}</div>
              <div className="text-sm text-gray-500">Asistencias</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold">{player.fouls}</div>
              <div className="text-sm text-gray-500">Faltas</div>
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

  const addEvent = useMutation({
    mutationFn: async ({
      player,
      eventType,
      points,
      rebounds,
      assists
    }: {
      player: Player;
      eventType: string;
      points?: number;
      rebounds?: number;
      assists?: number;
    }) => {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerId: player.number,
          team: player.team,
          eventType,
          points,
          rebounds,
          assists
        }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Error al registrar evento");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      queryClient.invalidateQueries({ queryKey: ["/api/players"] });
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
    action: { points?: number; rebounds?: number; assists?: number; eventType?: string }
  ) => {
    try {
      let eventType = '';
      if (action.points) {
        eventType = `Anotación de ${action.points} puntos`;
      } else if (action.rebounds) {
        eventType = "Capturó un rebote";
      } else if (action.assists) {
        eventType = "Dio una asistencia";
      } else if (action.eventType) {
        eventType = action.eventType;
      }

      await addEvent.mutateAsync({
        player,
        eventType,
        ...action
      });
    } catch (error) {
      console.error("Error en handleAction:", error);
    }
  };

  return (
    <div className="space-y-2">
      {players.map(player => (
        <Card key={player.id} className="p-2 hover:shadow-lg transition-shadow">
          <div className="space-y-2">
            {/* Header con número, nombre y botón de estadísticas */}
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="font-bold">#{player.number}</span>
                <span>{player.name}</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedPlayer(player)}
                className="hover:bg-gray-100 h-7 w-7 p-0"
              >
                <BarChart2 className="h-4 w-4" />
              </Button>
            </div>

            {/* Botones de acciones */}
            <div className="flex gap-1">
              <Button
                size="sm"
                onClick={() => handleAction(player, { points: 3 })}
                className="bg-[#C9082A] hover:bg-opacity-90 h-7 px-2 flex-1"
              >
                +3
              </Button>
              <Button
                size="sm"
                onClick={() => handleAction(player, { points: 2 })}
                className="bg-[#C9082A] hover:bg-opacity-90 h-7 px-2 flex-1"
              >
                +2
              </Button>
              <Button
                size="sm"
                onClick={() => handleAction(player, { rebounds: 1 })}
                className="bg-[#17408B] hover:bg-opacity-90 h-7 px-2 flex-1"
              >
                REB
              </Button>
              <Button
                size="sm"
                onClick={() => handleAction(player, { assists: 1 })}
                className="bg-[#17408B] hover:bg-opacity-90 h-7 px-2 flex-1"
              >
                AST
              </Button>
              <Button
                size="sm"
                onClick={() => handleAction(player, { eventType: "falta" })}
                className="bg-[#FF6B6B] hover:bg-opacity-90 h-7 px-2 flex-1"
              >
                FALTA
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