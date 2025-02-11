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
  const { teamNames, selectedTeams, setTeamNames, setSelectedTeams } = useTeamNames();

  // Obtener el juego actual
  const { data: currentGame, isLoading: isLoadingGame } = useQuery<Game>({
    queryKey: ["/api/games", Number(id)],
    enabled: !!id,
  });

  // Obtener los equipos
  const { data: teams = [] } = useQuery({
    queryKey: ["/api/teams"],
  });

  // Obtener los jugadores del juego
  const { data: gamePlayers = [], isLoading: isLoadingPlayers } = useQuery<GamePlayer[]>({
    queryKey: ["/api/games", Number(id), "players"],
    enabled: !!id,
  });

  console.log('Current Game:', currentGame); // Debugging
  console.log('Game Players:', gamePlayers); // Debugging

  useEffect(() => {
    if (currentGame && teams.length > 0) {
      const homeTeam = teams.find(t => t.id === currentGame.homeTeamId);
      const awayTeam = teams.find(t => t.id === currentGame.awayTeamId);

      if (homeTeam && awayTeam) {
        setTeamNames({
          home: homeTeam.name,
          away: awayTeam.name
        });

        setSelectedTeams({
          home: homeTeam.id,
          away: awayTeam.id
        });
      }
    }
  }, [currentGame, teams, setTeamNames, setSelectedTeams]);

  if (isLoadingGame || isLoadingPlayers || !currentGame) {
    return <div className="p-8 text-center">Cargando...</div>;
  }

  // Asegurarse de que currentGame existe antes de filtrar los jugadores
  const homePlayers = gamePlayers.filter(p => 
    currentGame && p.team === String(currentGame.homeTeamId)
  );
  const awayPlayers = gamePlayers.filter(p => 
    currentGame && p.team === String(currentGame.awayTeamId)
  );

  console.log('Home Players:', homePlayers); // Debugging
  console.log('Away Players:', awayPlayers); // Debugging

  return (
    <div className="min-h-screen bg-[#F4F4F4] pb-8">
      <div className="container mx-auto px-4 py-8">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Scoreboard
              game={currentGame}
              players={gamePlayers}
              showStats={showTeamStats}
              setShowStats={setShowTeamStats}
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
              <h2 className="text-xl font-bold">{teamNames.home}</h2>
              <PlayerStats
                players={homePlayers}
                gameId={currentGame.id}
              />
            </div>

            {/* Columna derecha: Jugadores del equipo visitante */}
            <div className="space-y-4">
              <h2 className="text-xl font-bold">{teamNames.away}</h2>
              <PlayerStats
                players={awayPlayers}
                gameId={currentGame.id}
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