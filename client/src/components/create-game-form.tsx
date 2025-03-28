import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import type { Team } from "@shared/schema";
import { useLocation } from "wouter";

export function CreateGameForm() {
  const [homeTeamId, setHomeTeamId] = useState<string>("");
  const [awayTeamId, setAwayTeamId] = useState<string>("");
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  const createGame = useMutation({
    mutationFn: async (data: { homeTeamId: number; awayTeamId: number }) => {
      // Obtener el token de autenticación
      const token = localStorage.getItem('auth_token');
      
      if (!token) {
        throw new Error("Debes iniciar sesión como administrador para crear un partido");
      }

      // Configurar los headers con el token de autenticación
      const headers = {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      };
      
      // Primero creamos el juego en estado 'pending'
      const createRes = await fetch("/api/games", {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...data,
          status: "pending"
        }),
      });

      if (!createRes.ok) {
        const error = await createRes.json();
        throw new Error(error.message || "Error al crear el partido");
      }

      const game = await createRes.json();

      // Luego actualizamos el estado a 'in_progress' usando el mismo token
      const updateRes = await fetch(`/api/games/${game.id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ status: "in_progress" }),
      });

      if (!updateRes.ok) {
        const error = await updateRes.json();
        throw new Error(error.message);
      }

      return game;
    },
    onSuccess: (game) => {
      queryClient.invalidateQueries({ queryKey: ["/api/games"] });
      toast({ title: "Partido creado correctamente" });
      navigate(`/games/${game.id}`);
    },
    onError: (error: Error) => {
      toast({
        title: "Error al crear el partido",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!homeTeamId || !awayTeamId) {
      toast({
        title: "Selecciona ambos equipos",
        variant: "destructive",
      });
      return;
    }

    if (homeTeamId === awayTeamId) {
      toast({
        title: "Selecciona equipos diferentes",
        variant: "destructive",
      });
      return;
    }

    createGame.mutate({
      homeTeamId: parseInt(homeTeamId),
      awayTeamId: parseInt(awayTeamId),
    });
  };

  return (
    <Card className="p-6">
      <h2 className="text-2xl font-bold mb-6">Crear Nuevo Partido</h2>
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Equipo Local</label>
            <Select value={homeTeamId} onValueChange={setHomeTeamId}>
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

          <div className="space-y-2">
            <label className="text-sm font-medium">Equipo Visitante</label>
            <Select value={awayTeamId} onValueChange={setAwayTeamId}>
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
          type="submit"
          className="w-full"
          disabled={createGame.isPending}
        >
          Comenzar Partido
        </Button>
      </form>
    </Card>
  );
}