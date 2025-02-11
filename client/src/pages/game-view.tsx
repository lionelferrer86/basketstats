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
  const { setTeamNames, setSelectedTeams } = useTeamNames();

  // Get current game
  const { data: currentGame, isLoading: isLoadingGame } = useQuery<Game>({
    queryKey: [`/api/games/${id}`],
    enabled: !!id,
  });

  // Get teams
  const { data: teams = [], isLoading: isLoadingTeams } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Get game players
  const { data: gamePlayers = [], isLoading: isLoadingPlayers } = useQuery<GamePlayer[]>({
    queryKey: [`/api/games/${id}/players`],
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
          home: homeTeam.id,
          away: awayTeam.id
        });
      }
    }
  }, [currentGame, teams, setTeamNames, setSelectedTeams]);

  if (isLoadingGame || isLoadingTeams || isLoadingPlayers) {
    return <div className="p-8 text-center">Cargando...</div>;
  }

  if (!currentGame) {
    return <div className="p-8 text-center">Error: No se encontró el partido</div>;
  }

  // Encontrar los equipos
  const homeTeam = teams.find(t => t.id === currentGame.homeTeamId);
  const awayTeam = teams.find(t => t.id === currentGame.awayTeamId);

  if (!homeTeam || !awayTeam) {
    console.log('Estado actual:', {
      equipos: teams.map(t => ({ id: t.id, name: t.name })),
      partido: {
        id: currentGame.id,
        equipoLocal: currentGame.homeTeamId,
        equipoVisitante: currentGame.awayTeamId
      }
    });
    return (
      <div className="p-8 text-center">
        Error: No se encontraron los equipos del partido
      </div>
    );
  }

  // Filtrar jugadores por equipo usando IDs
  const homePlayers = gamePlayers
    .filter(p => p.team === currentGame.homeTeamId)
    .sort((a, b) => a.number - b.number);

  const awayPlayers = gamePlayers
    .filter(p => p.team === currentGame.awayTeamId)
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