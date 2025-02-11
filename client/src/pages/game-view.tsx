import { useQuery } from "@tanstack/react-query";
import { useParams } from "wouter";
import type { Game, GamePlayer, Team } from "@shared/schema";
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

  // Get current game
  const { data: currentGame, isLoading: isLoadingGame } = useQuery<Game>({
    queryKey: ["/api/games", Number(id)],
    enabled: !!id,
  });

  // Get teams
  const { data: teams = [], isLoading: isLoadingTeams } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Get game players
  const { data: gamePlayers = [], isLoading: isLoadingPlayers } = useQuery<GamePlayer[]>({
    queryKey: ["/api/games", Number(id), "players"],
    enabled: !!id,
  });

  useEffect(() => {
    if (currentGame && teams.length > 0) {
      const homeTeam = teams.find((t) => t.id === currentGame.homeTeamId);
      const awayTeam = teams.find((t) => t.id === currentGame.awayTeamId);

      if (homeTeam && awayTeam) {
        setTeamNames({
          home: homeTeam.name,
          away: awayTeam.name
        });

        setSelectedTeams({
          home: currentGame.homeTeamId,
          away: currentGame.awayTeamId
        });
      }
    }
  }, [currentGame, teams, setTeamNames, setSelectedTeams]);

  // Show loading state while any data is being fetched
  if (isLoadingGame || isLoadingTeams || isLoadingPlayers) {
    return <div className="p-8 text-center">Cargando...</div>;
  }

  // Show error if game is not found
  if (!currentGame) {
    return <div className="p-8 text-center">Error: No se encontró el partido</div>;
  }

  // Debug log para verificar los datos
  console.log('Datos del juego y equipos:', {
    currentGame: {
      id: currentGame.id,
      homeTeamId: currentGame.homeTeamId,
      awayTeamId: currentGame.awayTeamId,
      type: {
        homeId: typeof currentGame.homeTeamId,
        awayId: typeof currentGame.awayTeamId
      }
    },
    equiposDisponibles: teams.map(t => ({
      id: t.id,
      type: typeof t.id,
      name: t.name
    }))
  });

  // Encontrar los equipos usando conversión explícita a número
  const homeTeam = teams.find(t => Number(t.id) === Number(currentGame.homeTeamId));
  const awayTeam = teams.find(t => Number(t.id) === Number(currentGame.awayTeamId));

  // Show error if teams are not found
  if (!homeTeam || !awayTeam) {
    console.log('Error al encontrar equipos:', {
      equipoBuscado: {
        local: currentGame.homeTeamId,
        visitante: currentGame.awayTeamId
      },
      equiposEncontrados: {
        local: homeTeam,
        visitante: awayTeam
      }
    });
    return <div className="p-8 text-center">Error: No se encontraron los equipos (Local: {currentGame.homeTeamId}, Visitante: {currentGame.awayTeamId})</div>;
  }

  // Filter players based on team IDs using string comparison
  const homePlayers = gamePlayers
    .filter(p => p.team === homeTeam.id.toString())
    .sort((a, b) => a.number - b.number);

  const awayPlayers = gamePlayers
    .filter(p => p.team === awayTeam.id.toString())
    .sort((a, b) => a.number - b.number);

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
            <div className="space-y-4">
              <VoiceControl />
              <EventList />
            </div>

            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#333333]">{homeTeam.name}</h2>
              <div className="w-8 h-8 rounded-full mb-2" style={{ backgroundColor: homeTeam.color }} />
              <PlayerStats
                players={homePlayers}
                gameId={currentGame.id}
              />
            </div>

            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#333333]">{awayTeam.name}</h2>
              <div className="w-8 h-8 rounded-full mb-2" style={{ backgroundColor: awayTeam.color }} />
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