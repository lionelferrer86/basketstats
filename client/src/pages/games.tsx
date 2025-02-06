import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Team, Game } from "@shared/schema";
import { PlayCircle, Clock, CheckCircle, Eye, Users } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useTeamNames } from "@/contexts/TeamContext";
import { PlayerStats } from "@/components/player-stats";
import { VoiceControl } from "@/components/voice-control";
import { TeamStatsDialog } from "@/components/team-stats-dialog";
import { EventList } from "@/components/event-list";
import { Scoreboard } from "@/components/scoreboard";

export default function GamesPage() {
  const [homeTeam, setHomeTeam] = useState<string>();
  const [awayTeam, setAwayTeam] = useState<string>();
  const [showTeamStats, setShowTeamStats] = useState(false);
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const { teamNames, selectedTeams, setTeamNames, setSelectedTeams } = useTeamNames();

  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  const { data: games = [] } = useQuery<Game[]>({
    queryKey: ["/api/games"],
  });

  const { data: players = [] } = useQuery({
    queryKey: ["/api/players"],
    enabled: !!selectedTeams.home || !!selectedTeams.away,
  });

  // Obtener el juego activo basado en los equipos seleccionados
  const activeGame = games.find(
    g => 
      (g.homeTeamId === selectedTeams.home && g.awayTeamId === selectedTeams.away) &&
      g.status !== "finished"
  );

  const createGame = useMutation({
    mutationFn: async (game: { homeTeamId: number; awayTeamId: number; status: string }) => {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(game),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/games"] });
      setHomeTeam(undefined);
      setAwayTeam(undefined);
      toast({ title: "Juego creado correctamente" });
    },
    onError: (error: Error) => {
      toast({
        title: "Error al crear el juego",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateGameStatus = useMutation({
    mutationFn: async ({ gameId, status }: { gameId: number; status: string }) => {
      const res = await fetch(`/api/games/${gameId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/games"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error al actualizar el estado del juego",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleCreateGame = () => {
    if (!homeTeam || !awayTeam) {
      toast({
        title: "Selecciona dos equipos para comenzar",
        variant: "destructive",
      });
      return;
    }

    if (homeTeam === awayTeam) {
      toast({
        title: "Selecciona equipos diferentes",
        variant: "destructive",
      });
      return;
    }

    createGame.mutate({
      homeTeamId: parseInt(homeTeam),
      awayTeamId: parseInt(awayTeam),
      status: "pending"
    });
  };

  const getTeamName = (teamId: number) => {
    return teams.find(t => t.id === teamId)?.name || "Equipo desconocido";
  };

  const getGameStatus = (status: string) => {
    switch (status) {
      case "pending":
        return <span className="text-yellow-600 flex items-center gap-1"><Clock className="w-4 h-4" /> Pendiente</span>;
      case "in_progress":
        return <span className="text-green-600 flex items-center gap-1"><PlayCircle className="w-4 h-4" /> En progreso</span>;
      case "finished":
        return <span className="text-blue-600 flex items-center gap-1"><CheckCircle className="w-4 h-4" /> Finalizado</span>;
      default:
        return status;
    }
  };

  const handleStartGame = async (gameId: number) => {
    const game = games.find(g => g.id === gameId);
    if (!game) return;

    const homeTeamData = teams.find(t => t.id === game.homeTeamId);
    const awayTeamData = teams.find(t => t.id === game.awayTeamId);

    if (!homeTeamData || !awayTeamData) return;

    try {
      await updateGameStatus.mutateAsync({ gameId, status: "in_progress" });

      setTeamNames({
        home: homeTeamData.name,
        away: awayTeamData.name
      });

      setSelectedTeams({
        home: homeTeamData.id,
        away: awayTeamData.id
      });
    } catch (error) {
      // El manejo de errores ya está en la mutación
    }
  };

  const handleViewGame = (game: Game) => {
    const homeTeamData = teams.find(t => t.id === game.homeTeamId);
    const awayTeamData = teams.find(t => t.id === game.awayTeamId);

    if (!homeTeamData || !awayTeamData) return;

    setTeamNames({
      home: homeTeamData.name,
      away: awayTeamData.name
    });

    setSelectedTeams({
      home: homeTeamData.id,
      away: awayTeamData.id
    });
  };

  // Si hay equipos seleccionados y un juego activo, mostrar la interfaz del partido
  if (selectedTeams.home && selectedTeams.away && activeGame) {
    return (
      <div className="min-h-screen bg-[#F4F4F4] pb-8">
        <div className="container mx-auto px-4 py-8">
          <div className="mb-8">
            <Scoreboard
              players={players || []}
              showStats={showTeamStats}
              setShowStats={setShowTeamStats}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Columna izquierda: Lista de eventos y control de voz */}
            <div className="space-y-4">
              <EventList />
              <VoiceControl />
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

          <div className="mt-4 flex justify-center">
            <Button onClick={() => setShowTeamStats(true)}>
              Ver Estadísticas por Equipo
            </Button>
          </div>

          <TeamStatsDialog
            isOpen={showTeamStats}
            onClose={() => setShowTeamStats(false)}
            players={players || []}
          />
        </div>
      </div>
    );
  }

  if (teams.length < 2) {
    return (
      <div className="min-h-screen bg-[#F4F4F4] text-[#333333]">
        <div className="container mx-auto px-4 py-8">
          <div className="text-center max-w-2xl mx-auto">
            <h1 className="text-2xl font-bold mb-4">¡Bienvenido al Gestor de Partidos!</h1>
            <p className="text-gray-600 mb-8">
              Para comenzar a registrar partidos, necesitas tener al menos dos equipos creados. 
              Dirígete a la sección de administración de equipos para crear tus equipos.
            </p>
            <Button 
              onClick={() => navigate("/teams")}
              size="lg"
              className="flex items-center gap-2"
            >
              <Users className="w-5 h-5" />
              Ir a Administrar Equipos
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F4F4] text-[#333333]">
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-6">Partidos</h1>

        {/* Crear nuevo partido */}
        <Card className="p-6 mb-8">
          <h2 className="text-xl font-bold mb-4">Crear Nuevo Partido</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                Equipo Local
              </label>
              <Select
                value={homeTeam}
                onValueChange={setHomeTeam}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el equipo local" />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={team.id.toString()}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                Equipo Visitante
              </label>
              <Select
                value={awayTeam}
                onValueChange={setAwayTeam}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el equipo visitante" />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={team.id.toString()}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button 
            onClick={handleCreateGame}
            className="w-full"
            disabled={!homeTeam || !awayTeam}
          >
            <PlayCircle className="w-4 h-4 mr-2" />
            Crear Partido
          </Button>
        </Card>

        {/* Lista de partidos */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {games.map((game) => (
            <Card
              key={game.id}
              className="p-4"
            >
              <div className="mb-2 flex justify-between items-center">
                <div className="text-sm text-gray-500">
                  {format(new Date(game.createdAt), "d 'de' MMMM, yyyy", { locale: es })}
                </div>
                {getGameStatus(game.status)}
              </div>
              <div className="text-center mb-4">
                <div className="font-bold">{getTeamName(game.homeTeamId)}</div>
                <div className="text-2xl font-bold my-2">
                  {game.homeScore} - {game.awayScore}
                </div>
                <div className="font-bold">{getTeamName(game.awayTeamId)}</div>
              </div>
              <div className="space-y-2">
                {game.status === "pending" && (
                  <Button
                    onClick={() => handleStartGame(game.id)}
                    className="w-full bg-green-600 hover:bg-green-700"
                  >
                    <PlayCircle className="w-4 h-4 mr-2" />
                    Iniciar Partido
                  </Button>
                )}
                <Button
                  onClick={() => handleViewGame(game)}
                  variant="outline"
                  className="w-full"
                >
                  <Eye className="w-4 h-4 mr-2" />
                  Ver Partido
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}