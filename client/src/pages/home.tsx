import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Scoreboard } from "@/components/scoreboard";
import { PlayerStats } from "@/components/player-stats";
import { EventList } from "@/components/event-list";
import { VoiceControl } from "@/components/voice-control";
import { TeamSettings } from "@/components/team-settings";
import { useTeamNames } from "@/contexts/TeamContext";
import { useQuery } from "@tanstack/react-query";
import type { Player } from "@shared/schema";
import { Settings, BarChart2 } from "lucide-react";

export default function Home() {
  const [showTeamSettings, setShowTeamSettings] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const { teamNames } = useTeamNames();

  const { data: players = [] } = useQuery<Player[]>({ 
    queryKey: ["/api/players"],
    refetchInterval: 1000 // Add polling every second
  });

  const homePlayers = players.filter(p => p.team === "home");
  const awayPlayers = players.filter(p => p.team === "away");

  const hasPlayers = homePlayers.length > 0 || awayPlayers.length > 0;

  return (
    <div className="min-h-screen bg-[#F4F4F4] text-[#333333]">
      {/* Top Bar */}
      <div className="bg-white shadow-md py-2">
        <div className="container mx-auto px-4 flex justify-end gap-2">
          {hasPlayers && (
            <>
              <Button
                variant="outline"
                onClick={() => setShowStats(true)}
                className="flex items-center gap-2"
              >
                <BarChart2 className="h-4 w-4" />
                Ver Estadísticas
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowTeamSettings(true)}
                className="flex items-center gap-2"
              >
                <Settings className="h-4 w-4" />
                Configurar Equipos
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        {/* Scoreboard Section */}
        <div className="flex justify-center items-center mb-8">
          <Scoreboard players={players} showStats={showStats} setShowStats={setShowStats} />
        </div>

        {/* Teams Section - Two Columns */}
        {hasPlayers ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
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
          <div className="flex justify-center mb-8">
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

        {/* Controls and Events Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <VoiceControl />
          <EventList />
        </div>

        {/* Team Settings Modal */}
        {showTeamSettings && (
          <TeamSettings onClose={() => setShowTeamSettings(false)} />
        )}
      </div>
    </div>
  );
}