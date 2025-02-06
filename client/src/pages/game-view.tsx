import { useQuery } from "@tanstack/react-query";
import { useParams } from "wouter";
import type { Game, Player } from "@shared/schema";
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

  const { data: games = [] } = useQuery<Game[]>({
    queryKey: ["/api/games"],
  });

  const { data: players = [] } = useQuery<Player[]>({
    queryKey: ["/api/players"],
    enabled: !!selectedTeams.home || !!selectedTeams.away,
  });

  const { data: teams = [] } = useQuery({
    queryKey: ["/api/teams"],
  });

  // Encontrar el juego actual
  const currentGame = games.find(g => g.id === Number(id));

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
  }, [currentGame, teams]);

  if (!currentGame || !selectedTeams.home || !selectedTeams.away) {
    return <div className="p-8 text-center">Cargando...</div>;
  }

  return (
    <div className="min-h-screen bg-[#F4F4F4] pb-8">
      <div className="container mx-auto px-4 py-8">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Scoreboard
              players={players || []}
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
              {/* Control de voz con altura fija */}
              <div className="h-[200px]">
                <VoiceControl />
              </div>
              {/* Lista de eventos ocupa el espacio restante */}
              <div className="flex-grow">
                <EventList />
              </div>
            </div>

            {/* Columna central: Jugadores del equipo local */}
            <div className="space-y-4">
              <h2 className="text-xl font-bold">{teamNames.home}</h2>
              <PlayerStats
                players={players?.filter(p => p.team === selectedTeams.home?.toString()) || []}
              />
            </div>

            {/* Columna derecha: Jugadores del equipo visitante */}
            <div className="space-y-4">
              <h2 className="text-xl font-bold">{teamNames.away}</h2>
              <PlayerStats
                players={players?.filter(p => p.team === selectedTeams.away?.toString()) || []}
              />
            </div>
          </div>

          <TeamStatsDialog
            isOpen={showTeamStats}
            onClose={() => setShowTeamStats(false)}
            players={players || []}
          />
        </div>
      </div>
    </div>
  );
}