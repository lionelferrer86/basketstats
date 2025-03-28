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
import type { Player, Game } from "@shared/schema";
import { useAuth, UserRole } from "@/contexts/AuthContext";

interface PlayerStatsProps {
  players: Player[];
  gameId: number;
}

function StatsDialog({ player, isOpen, onClose }: {
  player: Player;
  isOpen: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Estadísticas de {player.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-6 py-4">
          <div className="text-center border-b pb-4">
            <div className="text-2xl font-bold mb-1">{player.points}</div>
            <div className="text-sm text-gray-500">Puntos Totales</div>
          </div>
          <div className="grid grid-cols-3 gap-4 border-b pb-4">
            <div className="text-center">
              <div className="text-xl font-bold">{player.onePointShots || 0}</div>
              <div className="text-sm text-gray-500">Tiros de 1pt</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold">{player.twoPointShots || 0}</div>
              <div className="text-sm text-gray-500">Tiros de 2pts</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold">{player.threePointShots || 0}</div>
              <div className="text-sm text-gray-500">Tiros de 3pts</div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-xl font-bold">{player.rebounds || 0}</div>
              <div className="text-sm text-gray-500">Rebotes</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold">{player.assists || 0}</div>
              <div className="text-sm text-gray-500">Asistencias</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold">{player.blocks || 0}</div>
              <div className="text-sm text-gray-500">Tapones</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold">{player.fouls || 0}</div>
              <div className="text-sm text-gray-500">Faltas</div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PlayerStats({ players, gameId }: PlayerStatsProps) {
  const { toast } = useToast();
  const { userRole } = useAuth(); // Obtener el rol del usuario
  const isAdmin = userRole === UserRole.ADMIN; // Verificar si el usuario es administrador
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const MAX_FOULS = 5;

  const { data: currentGame } = useQuery<Game>({
    queryKey: [`/api/games/${gameId}`],
    enabled: !!gameId,
  });

  const isGameFinished = currentGame?.status === "finished";

  const addEvent = useMutation({
    mutationFn: async ({
      player,
      eventType,
      points,
      rebounds,
      assists,
      blocks,
    }: {
      player: Player;
      eventType: string;
      points?: number;
      rebounds?: number;
      assists?: number;
      blocks?: number;
    }) => {
      if (!gameId) {
        throw new Error("No hay un juego activo");
      }

      if (isGameFinished) {
        throw new Error("El juego ya ha finalizado");
      }

      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerId: player.id,
          team: player.team, // Esto ya es una string según el esquema, así que no hay problema
          eventType,
          points,
          rebounds,
          assists,
          blocks,
          gameId,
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
      queryClient.invalidateQueries({ queryKey: [`/api/games/${gameId}/players`] });
      queryClient.invalidateQueries({ queryKey: [`/api/games/${gameId}`] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error al registrar evento",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Sort players: first by fouls (fouled out at the end) then by number
  const sortedPlayers = [...players].sort((a, b) => {
    if (
      (a.fouls >= MAX_FOULS && b.fouls >= MAX_FOULS) ||
      (a.fouls < MAX_FOULS && b.fouls < MAX_FOULS)
    ) {
      return a.number - b.number;
    }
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
              key={player.id}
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
                data-player-id={player.number}
                data-team={player.team}
              >
                <div className="space-y-2">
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

                  {/* Mostrar botones de acciones solo para administradores */}
                  {isAdmin ? (
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        onClick={() => addEvent.mutateAsync({
                          player,
                          eventType: "Anotación de 3 puntos",
                          points: 3,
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
                          points: 2,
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
                          eventType: "Anotación de 1 punto",
                          points: 1,
                        })}
                        className="bg-[#C9082A] hover:bg-opacity-90 h-7 px-2 flex-1"
                        disabled={hasFouledOut || isGameFinished}
                      >
                        +1
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => addEvent.mutateAsync({
                          player,
                          eventType: "Capturó un rebote",
                          rebounds: 1,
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
                          assists: 1,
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
                          eventType: "Realizó un tapón",
                          blocks: 1,
                        })}
                        className="bg-[#17408B] hover:bg-opacity-90 h-7 px-2 flex-1"
                        disabled={hasFouledOut || isGameFinished}
                      >
                        BLK
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => addEvent.mutateAsync({
                          player,
                          eventType: "falta",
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
                  ) : (
                    <div className="flex items-center justify-between gap-1 text-sm px-2 py-1 bg-gray-50 rounded">
                      <div>
                        <span className="font-semibold">PTS:</span> {player.points}
                      </div>
                      <div>
                        <span className="font-semibold">REB:</span> {player.rebounds}
                      </div>
                      <div>
                        <span className="font-semibold">AST:</span> {player.assists}
                      </div>
                      <div>
                        <span className="font-semibold text-orange-600">Faltas:</span> {player.fouls}
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            </motion.div>
          );
        })}
      </AnimatePresence>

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