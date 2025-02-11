import { useQuery } from "@tanstack/react-query";
import { useParams } from "wouter";
import type { Game, Player, Team } from "@shared/schema";
import { PlayerStats } from "@/components/player-stats";
import { VoiceControl } from "@/components/voice-control";
import { TeamStatsDialog } from "@/components/team-stats-dialog";
import { EventList } from "@/components/event-list";
import { Scoreboard } from "@/components/scoreboard";
import { useTeamNames } from "@/contexts/TeamContext";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Flag, BarChart2 } from "lucide-react";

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
  const { data: players = [], isLoading: isLoadingPlayers } = useQuery<Player[]>({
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
    return (
      <div className="p-8 text-center">
        Error: No se encontraron los equipos del partido
      </div>
    );
  }

  // Filtrar jugadores por equipo
  const homePlayers = players
    .filter(p => parseInt(p.team) === currentGame.homeTeamId)
    .sort((a, b) => a.number - b.number);

  const awayPlayers = players
    .filter(p => parseInt(p.team) === currentGame.awayTeamId)
    .sort((a, b) => a.number - b.number);

  return (
    <div className="min-h-screen bg-[#F4F4F4] pb-8">
      <div className="container mx-auto px-4 py-8">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Scoreboard
              game={currentGame}
              players={players}
              showStats={showTeamStats}
              setShowStats={setShowTeamStats}
            />
            <div className="flex flex-col gap-2">
              <Button
                onClick={() => {
                  fetch(`/api/games/${currentGame.id}/finish`, {
                    method: "POST",
                  });
                }}
                className="ml-4 bg-[#C9082A] hover:bg-opacity-90"
              >
                <Flag className="h-4 w-4 mr-2" />
                Finalizar Partido
              </Button>
              <Button onClick={() => setShowTeamStats(true)} className="ml-4">
                <BarChart2 className="h-4 w-4 mr-2" />
                Ver Estadísticas por Equipo
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="space-y-4">
              <VoiceControl />
              <EventList />
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full" style={{ backgroundColor: homeTeam.color }} />
                <h2 className="text-xl font-bold text-[#333333]">{homeTeam.name}</h2>
              </div>
              <PlayerStats
                players={homePlayers}
                gameId={currentGame.id}
              />
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full" style={{ backgroundColor: awayTeam.color }} />
                <h2 className="text-xl font-bold text-[#333333]">{awayTeam.name}</h2>
              </div>
              <PlayerStats
                players={awayPlayers}
                gameId={currentGame.id}
              />
            </div>
          </div>

          <TeamStatsDialog
            isOpen={showTeamStats}
            onClose={() => setShowTeamStats(false)}
            players={players}
          />
        </div>
      </div>
    </div>
  );
}