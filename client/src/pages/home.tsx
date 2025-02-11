import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Scoreboard } from "@/components/scoreboard";
import { PlayerStats } from "@/components/player-stats";
import { EventList } from "@/components/event-list";
import { VoiceControl } from "@/components/voice-control";
import { TeamSettings } from "@/components/team-settings";
import { useTeamNames } from "@/contexts/TeamContext";
import { useQuery } from "@tanstack/react-query";
import type { Player, Game } from "@shared/schema";
import { Settings, BarChart2 } from "lucide-react";

export default function Home() {
  const [showTeamSettings, setShowTeamSettings] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const { teamNames, selectedTeams } = useTeamNames();

  const { data: players = [] } = useQuery<Player[]>({ 
    queryKey: ["/api/players"],
    refetchInterval: 1000
  });

  const { data: games = [] } = useQuery<Game[]>({
    queryKey: ["/api/games"],
  });

  // Encontrar el juego activo basado en los equipos seleccionados
  const activeGame = games.find(
    g => 
      g.homeTeamId === selectedTeams.home &&
      g.awayTeamId === selectedTeams.away
  );

  const homePlayers = players
    .filter(p => p.team === selectedTeams.home?.toString())
    .sort((a, b) => a.number - b.number);

  const awayPlayers = players
    .filter(p => p.team === selectedTeams.away?.toString())
    .sort((a, b) => a.number - b.number);

  const hasPlayers = homePlayers.length > 0 || awayPlayers.length > 0;

  return (
    <div className="min-h-screen bg-[#F4F4F4] text-[#333333]">
      <div className="container mx-auto px-4 py-8">
        <div className="mb-4 flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => setShowTeamSettings(true)}
            className="flex items-center gap-2"
          >
            <Settings className="h-4 w-4" />
            Configurar Equipos
          </Button>
          {hasPlayers && (
            <Button
              variant="outline"
              onClick={() => setShowStats(true)}
              className="flex items-center gap-2"
            >
              <BarChart2 className="h-4 w-4" />
              Ver Estadísticas
            </Button>
          )}
        </div>

        <div className="flex gap-8">
          {/* Left Column - Voice Control and Events */}
          <div className="w-80 space-y-6 sticky top-8 self-start">
            <VoiceControl />
            <div className="h-[calc(100vh-20rem)] overflow-y-auto">
              <EventList />
            </div>
          </div>

          {/* Main Content Area */}
          <div className="flex-1">
            {/* Scoreboard Section */}
            <div className="mb-8">
              <Scoreboard 
                players={players} 
                showStats={showStats} 
                setShowStats={setShowStats}
                gameId={activeGame?.id}
              />
            </div>

            {/* Teams Section */}
            {hasPlayers ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Home Team Column */}
                <div className="space-y-6">
                  <h2 className="text-2xl font-bold text-[#C9082A]">{teamNames.home}</h2>
                  <PlayerStats players={homePlayers} />
                </div>

                {/* Away Team Column */}
                <div className="space-y-6">
                  <h2 className="text-2xl font-bold text-[#17408B]">{teamNames.away}</h2>
                  <PlayerStats players={awayPlayers} />
                </div>
              </div>
            ) : (
              <div className="flex justify-center">
                <Button 
                  onClick={() => setShowTeamSettings(true)}
                  className="flex items-center gap-2 text-lg py-6 px-8"
                  size="lg"
                >
                  <Settings className="h-6 w-6" />
                  Configurar Equipos
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Team Settings Modal */}
        {showTeamSettings && (
          <TeamSettings onClose={() => setShowTeamSettings(false)} />
        )}
      </div>
    </div>
  );
}