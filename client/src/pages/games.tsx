import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card } from "@/components/ui/card";
import type { Team, Game } from "@shared/schema";
import { CreateGameForm } from "@/components/create-game-form";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export default function GamesPage() {
  const [, navigate] = useLocation();

  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  const { data: games = [] } = useQuery<Game[]>({
    queryKey: ["/api/games"],
  });

  const getTeamName = (teamId: number) => {
    return teams.find(t => t.id === teamId)?.name || "Equipo desconocido";
  };

  const getGameStatus = (status: string) => {
    switch (status) {
      case "pending":
        return <span className="text-yellow-600">Pendiente</span>;
      case "in_progress":
        return <span className="text-green-600">En progreso</span>;
      case "finished":
        return <span className="text-blue-600">Finalizado</span>;
      default:
        return status;
    }
  };

  if (teams.length < 2) {
    return (
      <div className="min-h-screen bg-[#F4F4F4] text-[#333333]">
        <div className="container mx-auto px-4 py-8">
          <div className="text-center max-w-2xl mx-auto">
            <h1 className="text-2xl font-bold mb-4">¡Bienvenido al Gestor de Partidos!</h1>
            <p className="text-gray-600 mb-8">
              Para comenzar a registrar partidos, necesitas tener al menos dos equipos creados.
            </p>
            <Button onClick={() => navigate("/teams")}>
              Ir a Crear Equipos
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

        <div className="mb-8">
          <CreateGameForm />
        </div>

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

              <Button
                onClick={() => navigate(`/games/${game.id}`)}
                className="w-full"
                variant="outline"
              >
                <Eye className="w-4 h-4 mr-2" />
                Ver Partido
              </Button>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}