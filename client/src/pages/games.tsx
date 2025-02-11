import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Team, Game } from "@shared/schema";
import { PlayCircle, Clock, CheckCircle, Eye, Users, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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

export default function GamesPage() {
  const [homeTeam, setHomeTeam] = useState<string>();
  const [awayTeam, setAwayTeam] = useState<string>();
  const [gameToDelete, setGameToDelete] = useState<number | null>(null);
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const { setTeamNames, setSelectedTeams } = useTeamNames();

  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  const { data: games = [] } = useQuery<Game[]>({
    queryKey: ["/api/games"],
  });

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

  const deleteGame = useMutation({
    mutationFn: async (gameId: number) => {
      const res = await fetch(`/api/games/${gameId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/games"] });
      toast({ title: "Juego eliminado correctamente" });
      setGameToDelete(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error al eliminar el juego",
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

  const handleConfirmDelete = () => {
    if (gameToDelete) {
      deleteGame.mutate(gameToDelete);
    }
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
      navigate(`/games/${gameId}`);
    } catch (error) {
      // El manejo de errores ya está en la mutación
    }
  };

  const handleViewGame = (game: Game) => {
    navigate(`/games/${game.id}`);
  };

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
                <div className="flex gap-2">
                  <Button
                    onClick={() => handleViewGame(game)}
                    variant="outline"
                    className="flex-1"
                  >
                    <Eye className="w-4 h-4 mr-2" />
                    Ver Partido
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="destructive"
                        size="icon"
                        onClick={() => setGameToDelete(game.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>¿Estás seguro?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Esta acción eliminará permanentemente el partido y todos sus registros asociados.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setGameToDelete(null)}>
                          Cancelar
                        </AlertDialogCancel>
                        <AlertDialogAction onClick={handleConfirmDelete}>
                          Eliminar
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}