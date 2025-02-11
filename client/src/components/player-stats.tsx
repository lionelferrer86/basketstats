import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BarChart2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import type { Player, GamePlayer, Game } from "@shared/schema";
import { useTeamNames } from "@/contexts/TeamContext";

interface PlayerStatsProps {
  players: Player[];
  gameId?: number;
  teamId?: number;
}

function StatsDialog({ player, isOpen, onClose }: {
  player: Player | GamePlayer;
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

export function PlayerStats({ players, gameId, teamId }: PlayerStatsProps) {
  const { toast } = useToast();
  const [selectedPlayer, setSelectedPlayer] = useState<Player | GamePlayer | null>(null);
  const MAX_FOULS = 5;
  const { selectedTeams } = useTeamNames();

  // Get active game
  const { data: games = [] } = useQuery<Game[]>({
    queryKey: ["/api/games"],
  });

  // Get game players if we're in a game context
  const { data: gamePlayers = [] } = useQuery<GamePlayer[]>({
    queryKey: ["/api/games", gameId, "players"],
    enabled: !!gameId,
  });

  // Filter players by team
  const displayPlayers = (gameId ? gamePlayers : players).filter(p => {
    if (teamId) {
      // En el contexto de un partido, comparamos con el equipo específico
      return p.team === teamId.toString();
    }
    // Fuera del contexto de un partido, mostramos los jugadores de ambos equipos seleccionados
    return p.team === selectedTeams.home?.toString() || p.team === selectedTeams.away?.toString();
  });

  // Find active game based on selected teams or gameId
  const activeGame = gameId 
    ? games.find(g => g.id === gameId)
    : games.find(g => 
        g.homeTeamId === selectedTeams.home &&
        g.awayTeamId === selectedTeams.away
      );

  const isGameFinished = activeGame?.status === "finished";

  const addEvent = useMutation({
    mutationFn: async ({
      player,
      eventType,
      points,
      rebounds,
      assists,
    }: {
      player: Player | GamePlayer;
      eventType: string;
      points?: number;
      rebounds?: number;
      assists?: number;
    }) => {
      if (!activeGame) {
        throw new Error("No hay un juego activo");
      }

      if (isGameFinished) {
        throw new Error("El juego ya ha finalizado");
      }

      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerId: player.number,
          team: player.team,
          eventType,
          points,
          rebounds,
          assists,
          gameId: activeGame.id,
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
      if (gameId) {
        queryClient.invalidateQueries({ queryKey: ["/api/games", gameId, "players"] });
      } else {
        queryClient.invalidateQueries({ queryKey: ["/api/players"] });
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Error al registrar evento",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleAction = async (
    player: Player | GamePlayer,
    action: {
      points?: number;
      rebounds?: number;
      assists?: number;
      eventType?: string;
    }
  ) => {
    // Verificar si hay un juego activo
    if (!activeGame) {
      toast({
        title: "No hay un juego activo",
        description: "Inicia un juego desde la página de partidos",
        variant: "destructive",
      });
      return;
    }

    // Verificar si el juego está finalizado
    if (isGameFinished) {
      toast({
        title: "Juego finalizado",
        description: "No se pueden registrar más eventos en un juego finalizado",
        variant: "destructive",
      });
      return;
    }

    // Verificar si el jugador ya tiene 5 faltas
    if (action.eventType === "falta" && player.fouls >= MAX_FOULS) {
      toast({
        title: "Máximo de faltas alcanzado",
        description: `${player.name} ya tiene ${MAX_FOULS} faltas`,
        variant: "destructive",
      });
      return;
    }

    try {
      let eventType = "";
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
        ...action,
      });
    } catch (error) {
      console.error("Error en handleAction:", error);
    }
  };

  // Ordenar jugadores: primero por faltas (los expulsados al final) y luego por número
  const sortedPlayers = [...displayPlayers].sort((a, b) => {
    // Si ambos están expulsados o ninguno está expulsado, ordenar por número
    if (
      (a.fouls >= MAX_FOULS && b.fouls >= MAX_FOULS) ||
      (a.fouls < MAX_FOULS && b.fouls < MAX_FOULS)
    ) {
      return a.number - b.number; // Mantener el orden por número dentro de cada grupo
    }
    // Si solo uno está expulsado, ponerlo al final
    return a.fouls >= MAX_FOULS ? 1 : -1;
  });

  return (
    <div className="space-y-2">
      <AnimatePresence initial={false}>
        {sortedPlayers.map((player) => {
          const hasFouledOut = player.fouls >= MAX_FOULS;
          const isWarning = player.fouls === MAX_FOULS - 1;
          return (
            <motion.div
              key={`${gameId ? 'game' : 'player'}-${player.id}`}
              layout="position"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{
                layout: { duration: 0.3 },
                opacity: { duration: 0.2 },
              }}
            >
              <Card
                className={`p-2 hover:shadow-lg transition-all ${
                  hasFouledOut ? "bg-red-50 border-red-200" : isWarning
                    ? "bg-yellow-50 border-yellow-200"
                    : ""
                }`}
              >
                <div className="space-y-2">
                  {/* Header con número, nombre y botón de estadísticas */}
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <span className="font-bold">#{player.number}</span>
                      <motion.span
                        className={
                          hasFouledOut
                            ? "text-red-600"
                            : isWarning
                              ? "text-yellow-600"
                              : ""
                        }
                        animate={
                          hasFouledOut || isWarning
                            ? {
                              opacity: [1, 0.5, 1],
                              transition: {
                                duration: 1,
                                repeat: Infinity,
                                repeatType: "reverse",
                              },
                            }
                            : {}
                        }
                      >
                        {player.name}
                        {hasFouledOut && " (Fuera por faltas)"}
                        {isWarning && " (¡Última falta!)"}
                      </motion.span>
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
                      onClick={() => addEvent.mutateAsync({
                        player,
                        eventType: "Anotación de 3 puntos",
                        points: 3
                      })}
                      className="bg-[#C9082A] hover:bg-opacity-90 h-7 px-2 flex-1"
                      disabled={hasFouledOut || isGameFinished}
                    >
                      +3
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => addEvent.mutateAsync({
                        player,
                        eventType: "Anotación de 2 puntos",
                        points: 2
                      })}
                      className="bg-[#C9082A] hover:bg-opacity-90 h-7 px-2 flex-1"
                      disabled={hasFouledOut || isGameFinished}
                    >
                      +2
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => addEvent.mutateAsync({
                        player,
                        eventType: "Capturó un rebote",
                        rebounds: 1
                      })}
                      className="bg-[#17408B] hover:bg-opacity-90 h-7 px-2 flex-1"
                      disabled={hasFouledOut || isGameFinished}
                    >
                      REB
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => addEvent.mutateAsync({
                        player,
                        eventType: "Dio una asistencia",
                        assists: 1
                      })}
                      className="bg-[#17408B] hover:bg-opacity-90 h-7 px-2 flex-1"
                      disabled={hasFouledOut || isGameFinished}
                    >
                      AST
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => addEvent.mutateAsync({
                        player,
                        eventType: "falta"
                      })}
                      className={`${
                        hasFouledOut
                          ? "bg-red-600"
                          : isWarning
                            ? "bg-yellow-500 hover:bg-opacity-90"
                            : "bg-[#FF6B6B] hover:bg-opacity-90"
                      } h-7 px-2 flex-1`}
                      disabled={hasFouledOut || isGameFinished}
                    >
                      FALTA ({player.fouls})
                    </Button>
                  </div>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </AnimatePresence>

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