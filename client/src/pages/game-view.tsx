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

  // Get current game
  const { data: currentGame, isLoading: isLoadingGame } = useQuery<Game>({
    queryKey: ["/api/games", Number(id)],
    enabled: !!id,
  });

  // Get teams
  const { data: teams = [] } = useQuery<any>({
    queryKey: ["/api/teams"],
  });

  // Get game players
  const { data: gamePlayers = [], isLoading: isLoadingPlayers } = useQuery<GamePlayer[]>({
    queryKey: ["/api/games", Number(id), "players"],
    enabled: !!id,
  });

  useEffect(() => {
    if (currentGame && teams.length > 0) {
      const homeTeam = teams.find((t: any) => t.id === currentGame.homeTeamId);
      const awayTeam = teams.find((t: any) => t.id === currentGame.awayTeamId);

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

  if (isLoadingGame || isLoadingPlayers || !currentGame) {
    return <div className="p-8 text-center">Cargando...</div>;
  }

  // Ensure we have valid team IDs and filter players
  const homePlayers = gamePlayers
    .filter(p => p.team === String(currentGame.homeTeamId))
    .filter(p => p.name && p.number) // Ensure players have required data
    .sort((a, b) => a.number - b.number);

  const awayPlayers = gamePlayers
    .filter(p => p.team === String(currentGame.awayTeamId))
    .filter(p => p.name && p.number) // Ensure players have required data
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
              <h2 className="text-xl font-bold">{teamNames.home}</h2>
              <PlayerStats
                players={homePlayers}
                gameId={currentGame.id}
              />
            </div>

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