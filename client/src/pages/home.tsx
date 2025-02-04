import { useState } from "react";
import { Scoreboard } from "@/components/scoreboard";
import { PlayerStats } from "@/components/player-stats";
import { EventList } from "@/components/event-list";
import { VoiceControl } from "@/components/voice-control";
import { AddPlayerForm } from "@/components/add-player-form";
import { TeamSettings } from "@/components/team-settings";
import { useTeamNames } from "@/contexts/TeamContext";
import { useQuery } from "@tanstack/react-query";
import type { Player } from "@shared/schema";

export default function Home() {
  const [selectedTeam, setSelectedTeam] = useState<"home" | "away">("home");
  const { teamNames } = useTeamNames();

  const { data: players = [] } = useQuery<Player[]>({ 
    queryKey: ["/api/players"],
    refetchInterval: 1000 // Add polling every second
  });

  // Filtrar jugadores por equipo seleccionado
  const teamPlayers = players.filter(p => p.team === selectedTeam);

  return (
    <div className="min-h-screen bg-[#F4F4F4] text-[#333333]">
      <div className="container mx-auto px-4 py-8">
        <Scoreboard players={players} />

        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-6">
            <div className="flex gap-4">
              <button
                className={`px-4 py-2 rounded ${
                  selectedTeam === "home" 
                    ? "bg-[#C9082A] text-white" 
                    : "bg-white"
                } hover:opacity-90 transition-colors`}
                onClick={() => setSelectedTeam("home")}
              >
                {teamNames.home}
              </button>
              <button
                className={`px-4 py-2 rounded ${
                  selectedTeam === "away" 
                    ? "bg-[#17408B] text-white" 
                    : "bg-white"
                } hover:opacity-90 transition-colors`}
                onClick={() => setSelectedTeam("away")}
              >
                {teamNames.away}
              </button>
            </div>
            <PlayerStats players={teamPlayers} />
            <AddPlayerForm currentTeam={selectedTeam} />
          </div>

          <div className="space-y-6">
            <TeamSettings />
            <VoiceControl />
            <EventList />
          </div>
        </div>
      </div>
    </div>
  );
}