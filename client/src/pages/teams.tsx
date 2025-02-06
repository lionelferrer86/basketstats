import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { Team, Player } from "@shared/schema";
import { Plus, Trash2, UserPlus, PlayCircle } from "lucide-react";
import { AddPlayerForm } from "@/components/add-player-form";
import { useTeamNames } from "@/contexts/TeamContext";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function TeamsPage() {
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamColor, setNewTeamColor] = useState("#000000");
  const [selectedTeam, setSelectedTeam] = useState<{ id: number; color: string; name: string } | null>(null);
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const { setTeamNames, setSelectedTeams } = useTeamNames();

  const [homeTeam, setHomeTeam] = useState<string>();
  const [awayTeam, setAwayTeam] = useState<string>();

  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  const { data: players = [] } = useQuery<Player[]>({
    queryKey: ["/api/players"],
  });

  const createTeam = useMutation({
    mutationFn: async (team: { name: string; color: string }) => {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(team),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      setNewTeamName("");
      setNewTeamColor("#000000");
      toast({ title: "Equipo creado correctamente" });
    },
    onError: (error: Error) => {
      toast({
        title: "Error al crear el equipo",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName || !newTeamColor) {
      toast({
        title: "Por favor completa todos los campos",
        variant: "destructive",
      });
      return;
    }
    createTeam.mutate({
      name: newTeamName,
      color: newTeamColor,
    });
  };

  const getTeamPlayers = (teamId: number) => {
    return players.filter(p => p.team === teamId.toString());
  };

  const handleStartGame = () => {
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

    const homeTeamData = teams.find(t => t.id.toString() === homeTeam);
    const awayTeamData = teams.find(t => t.id.toString() === awayTeam);

    if (!homeTeamData || !awayTeamData) return;

    setTeamNames({
      home: homeTeamData.name,
      away: awayTeamData.name
    });

    setSelectedTeams({
      home: homeTeamData.id,
      away: awayTeamData.id
    });

    navigate("/");
  };

  return (
    <div className="min-h-screen bg-[#F4F4F4] text-[#333333]">
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-6">Administración de Equipos</h1>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
          {/* Formulario para crear equipo */}
          <Card className="p-6">
            <h2 className="text-xl font-bold mb-4">Crear Nuevo Equipo</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">
                  Nombre del Equipo
                </label>
                <Input
                  type="text"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="Nombre del equipo"
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">
                  Color del Equipo
                </label>
                <Input
                  type="color"
                  value={newTeamColor}
                  onChange={(e) => setNewTeamColor(e.target.value)}
                  className="w-full h-10"
                />
              </div>
              <Button type="submit" className="w-full">
                <Plus className="w-4 h-4 mr-2" />
                Crear Equipo
              </Button>
            </form>
          </Card>

          {/* Selector de equipos para el juego */}
          <Card className="p-6">
            <h2 className="text-xl font-bold mb-4">Comenzar Juego</h2>
            {teams.length >= 2 ? (
              <>
                <div className="space-y-4 mb-4">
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
                  onClick={handleStartGame}
                  className="w-full"
                  disabled={!homeTeam || !awayTeam}
                >
                  <PlayCircle className="w-4 h-4 mr-2" />
                  Comenzar Juego
                </Button>
              </>
            ) : (
              <div className="text-center text-gray-500">
                Necesitas crear al menos dos equipos para poder comenzar un juego
              </div>
            )}
          </Card>
        </div>

        {/* Lista de equipos */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {teams.map((team) => (
            <Card
              key={team.id}
              className="p-4"
              style={{ borderLeft: `4px solid ${team.color}` }}
            >
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2">
                  <div
                    className="w-4 h-4 rounded-full"
                    style={{ backgroundColor: team.color }}
                  />
                  <span className="font-medium">{team.name}</span>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="hover:bg-blue-100 hover:text-blue-600"
                    onClick={() => setSelectedTeam(team)}
                  >
                    <UserPlus className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="hover:bg-red-100 hover:text-red-600"
                    onClick={() => {
                      // TODO: Implementar eliminación de equipo
                      toast({
                        title: "Próximamente",
                        description: "La eliminación de equipos estará disponible pronto",
                      });
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* Lista de jugadores del equipo */}
              <div className="space-y-2">
                {getTeamPlayers(team.id).map((player) => (
                  <div
                    key={player.id}
                    className="flex justify-between items-center p-2 bg-gray-50 rounded"
                  >
                    <span>#{player.number} {player.name}</span>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>

        {/* Modal para añadir jugador */}
        <Dialog open={!!selectedTeam} onOpenChange={() => setSelectedTeam(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Añadir Jugador</DialogTitle>
            </DialogHeader>
            {selectedTeam && (
              <AddPlayerForm
                currentTeam={selectedTeam.id.toString()}
                teamName={selectedTeam.name}
                teamColor={selectedTeam.color}
                onClose={() => setSelectedTeam(null)}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}