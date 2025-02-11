import { useQuery } from "@tanstack/react-query";
import { useParams } from "wouter";
import type { Game, GamePlayer } from "@shared/schema";
import { PlayerStats } from "@/components/player-stats";
import { VoiceControl } from "@/components/voice-control";
import { TeamStatsDialog } from "@/components/team-stats-dialog";
import { EventList } from "@/components/event-list";
import { Scoreboard } from "@/components/scoreboard";
import { useTeamNames } from "@/contexts/TeamContext";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GameView() {
  const { id } = useParams();
  const [showTeamStats, setShowTeamStats] = useState(false);
  const { setTeamNames, setSelectedTeams } = useTeamNames();

  // Obtener el juego actual
  const { data: currentGame } = useQuery<Game>({
    queryKey: ["/api/games", Number(id)],
    enabled: !!id,
  });

  // Obtener los equipos
  const { data: teams = [] } = useQuery({
    queryKey: ["/api/teams"],
  });

  // Obtener los jugadores del partido
  const { data: gamePlayers = [] } = useQuery<GamePlayer[]>({
    queryKey: ["/api/games", Number(id), "players"],
    enabled: !!id,
  });

  // Actualizar nombres y IDs de equipos cuando se carga el juego
  useEffect(() => {
    if (currentGame && teams.length > 0) {
      const homeTeam = teams.find(t => t.id === currentGame.homeTeamId);
      const awayTeam = teams.find(t => t.id === currentGame.awayTeamId);

      console.log('Setting teams:', { homeTeam, awayTeam });

      if (homeTeam && awayTeam) {
        setTeamNames({
          home: homeTeam.name,
          away: awayTeam.name
        });

        setSelectedTeams({
          home: homeTeam.id,
          away: awayTeam.id  // Fixed: was using homeTeam.id instead of awayTeam.id
        });
      }
    }
  }, [currentGame, teams, setTeamNames, setSelectedTeams]);

  if (!currentGame) {
    return <div className="p-8 text-center">Cargando...</div>;
  }

  console.log('Game Players:', gamePlayers); // Debug log

  return (
    <div className="min-h-screen bg-[#F4F4F4] pb-8">
      <div className="container mx-auto px-4 py-8">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Scoreboard
              players={gamePlayers}
              showStats={showTeamStats}
              setShowStats={setShowTeamStats}
              gameId={currentGame.id}
            />
            <Button onClick={() => setShowTeamStats(true)} className="ml-4">
              Ver Estadísticas por Equipo
            </Button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Columna izquierda: Control de voz y lista de eventos */}
            <div className="space-y-4">
              <VoiceControl />
              <EventList />
            </div>

            {/* Columna central: Jugadores del equipo local */}
            <div className="space-y-4">
              <h2 className="text-xl font-bold">Equipo Local</h2>
              <PlayerStats
                players={gamePlayers}
                gameId={currentGame.id}
                teamId={currentGame.homeTeamId}
              />
            </div>

            {/* Columna derecha: Jugadores del equipo visitante */}
            <div className="space-y-4">
              <h2 className="text-xl font-bold">Equipo Visitante</h2>
              <PlayerStats
                players={gamePlayers}
                gameId={currentGame.id}
                teamId={currentGame.awayTeamId}
              />
            </div>
          </div>

          <TeamStatsDialog
            isOpen={showTeamStats}
            onClose={() => setShowTeamStats(false)}
            players={gamePlayers}
          />
        </div>
      </div>
    </div>
  );
}