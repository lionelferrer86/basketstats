import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { Team, Player } from "@shared/schema";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { AddPlayerForm } from "@/components/add-player-form";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

interface DeleteConfirmationProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
}

function DeleteConfirmationDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
}: DeleteConfirmationProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            Eliminar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function TeamsPage() {
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamColor, setNewTeamColor] = useState("#000000");
  const [selectedTeam, setSelectedTeam] = useState<{ id: number; color: string; name: string } | null>(null);
  const [deleteTeamConfirm, setDeleteTeamConfirm] = useState<Team | null>(null);
  const [deletePlayerConfirm, setDeletePlayerConfirm] = useState<Player | null>(null);
  const { toast } = useToast();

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

  const deleteTeam = useMutation({
    mutationFn: async (teamId: number) => {
      const res = await fetch(`/api/teams/${teamId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      toast({ title: "Equipo eliminado correctamente" });
      setDeleteTeamConfirm(null); //added
    },
    onError: (error: Error) => {
      toast({
        title: "Error al eliminar el equipo",
        description: error.message,
        variant: "destructive",
      });
      setDeleteTeamConfirm(null); //added
    },
  });

  const deletePlayer = useMutation({
    mutationFn: async (playerId: number) => {
      const res = await fetch(`/api/players/${playerId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/players"] });
      toast({ title: "Jugador eliminado correctamente" });
      setDeletePlayerConfirm(null); //added
    },
    onError: (error: Error) => {
      toast({
        title: "Error al eliminar el jugador",
        description: error.message,
        variant: "destructive",
      });
      setDeletePlayerConfirm(null); //added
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

  const handleDeleteTeam = (team: Team) => {
    const teamPlayers = players.filter(p => p.team === team.id.toString());
    if (teamPlayers.length > 0) {
      toast({
        title: "No se puede eliminar el equipo",
        description: "Primero debes eliminar todos los jugadores del equipo",
        variant: "destructive",
      });
      return;
    }
    setDeleteTeamConfirm(team);
  };

  const handleDeletePlayer = (player: Player) => {
    setDeletePlayerConfirm(player);
  };

  const getTeamPlayers = (teamId: number) => {
    return players.filter(p => p.team === teamId.toString());
  };

  return (
    <div className="min-h-screen bg-[#F4F4F4] text-[#333333]">
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-6">Administración de Equipos</h1>

        {/* Formulario para crear equipo */}
        <Card className="p-4 mb-8">
          <form onSubmit={handleSubmit} className="flex gap-4 items-end">
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1">
                Nombre del Equipo
              </label>
              <Input
                type="text"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="Nombre del equipo"
              />
            </div>
            <div className="w-32">
              <label className="block text-sm font-medium mb-1">
                Color
              </label>
              <Input
                type="color"
                value={newTeamColor}
                onChange={(e) => setNewTeamColor(e.target.value)}
                className="h-10"
              />
            </div>
            <Button type="submit" className="flex items-center gap-2">
              <Plus className="w-4 h-4" />
              Crear Equipo
            </Button>
          </form>
        </Card>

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
                    onClick={() => handleDeleteTeam(team)}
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
                    className="flex justify-between items-center p-2 bg-gray-50 rounded hover:bg-gray-100"
                  >
                    <span>#{player.number} {player.name}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeletePlayer(player)}
                      className="h-8 w-8 p-0 hover:bg-red-100 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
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

        {/* Diálogo de confirmación para eliminar equipo */}
        <DeleteConfirmationDialog
          isOpen={!!deleteTeamConfirm}
          onClose={() => setDeleteTeamConfirm(null)}
          onConfirm={() => deleteTeamConfirm && deleteTeam.mutate(deleteTeamConfirm.id)}
          title="Eliminar Equipo"
          description={`¿Estás seguro de que deseas eliminar el equipo ${deleteTeamConfirm?.name}?`}
        />

        {/* Diálogo de confirmación para eliminar jugador */}
        <DeleteConfirmationDialog
          isOpen={!!deletePlayerConfirm}
          onClose={() => setDeletePlayerConfirm(null)}
          onConfirm={() => deletePlayerConfirm && deletePlayer.mutate(deletePlayerConfirm.id)}
          title="Eliminar Jugador"
          description={`¿Estás seguro de que deseas eliminar al jugador ${deletePlayerConfirm?.name}?`}
        />
      </div>
    </div>
  );
}