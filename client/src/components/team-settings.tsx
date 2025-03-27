import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useTeamNames } from "@/contexts/TeamContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { Trash2 } from "lucide-react";
import type { Player } from "@shared/schema";

interface TeamSettingsProps {
  onClose: () => void;
}

export function TeamSettings({ onClose }: TeamSettingsProps) {
  const { teamNames, setTeamNames } = useTeamNames();
  const [homeTeam, setHomeTeam] = useState(teamNames.home);
  const [awayTeam, setAwayTeam] = useState(teamNames.away);
  const [playerName, setPlayerName] = useState("");
  const [playerNumber, setPlayerNumber] = useState("");
  const [selectedTeam, setSelectedTeam] = useState<"home" | "away">("home");
  const { toast } = useToast();

  // Obtener la lista de jugadores
  const { data: players = [] } = useQuery<Player[]>({
    queryKey: ["/api/players"],
  });

  // Filtrar y ordenar jugadores por equipo y número
  const homeTeamPlayers = players
    .filter(p => p.team === "1") // El equipo se almacena como string
    .sort((a, b) => a.number - b.number);
  const awayTeamPlayers = players
    .filter(p => p.team === "2") // El equipo se almacena como string
    .sort((a, b) => a.number - b.number);

  const addPlayer = useMutation({
    mutationFn: async (player: { name: string; number: number; team: string }) => {
      const res = await fetch("/api/players", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(player),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/players"] });
      toast({ title: "Jugador añadido correctamente" });
      setPlayerName("");
      setPlayerNumber("");
    },
    onError: (error: Error) => {
      toast({
        title: "Error al añadir jugador",
        description: error.message,
        variant: "destructive"
      });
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
    },
    onError: (error: Error) => {
      toast({
        title: "Error al eliminar jugador",
        description: error.message,
        variant: "destructive"
      });
    },
  });

  const handleTeamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTeamNames({
      home: homeTeam || 'Local',
      away: awayTeam || 'Visitante'
    });
    toast({ title: "Nombres de equipos actualizados" });
  };

  const handlePlayerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName || !playerNumber) {
      toast({
        title: "Por favor completa todos los campos",
        variant: "destructive"
      });
      return;
    }
    
    // Definimos team como string explícitamente
    const teamId: string = selectedTeam === "home" ? "1" : "2";
    
    addPlayer.mutate({
      name: playerName,
      number: parseInt(playerNumber),
      team: teamId
    });
  };

  const handleDeletePlayer = (player: Player) => {
    if (confirm(`¿Estás seguro de que deseas eliminar a ${player.name}?\n\nNOTA IMPORTANTE:\n- Si el jugador está en un partido en progreso, no podrá ser eliminado\n- Si el jugador está en un partido finalizado, será eliminado del equipo pero se mantendrán sus estadísticas en el partido`)) {
      deletePlayer.mutate(player.id);
    }
  };

  const renderPlayerList = (players: Player[], teamName: string) => {
    if (players.length === 0) {
      return (
        <div className="text-center py-2 text-gray-500">
          No hay jugadores en este equipo
        </div>
      );
    }

    return (
      <div className="space-y-2">
        <h3 className="font-medium">Jugadores de {teamName}</h3>
        {players.map((player) => (
          <div
            key={player.id}
            className="flex items-center justify-between p-2 bg-gray-50 rounded-md"
          >
            <div className="flex items-center gap-2">
              <span className="font-medium">#{player.number}</span>
              <span>{player.name}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleDeletePlayer(player)}
              className="hover:bg-red-100 hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    );
  };

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Configuración de Equipos</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="players" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="names">Nombres</TabsTrigger>
            <TabsTrigger value="players">Jugadores</TabsTrigger>
          </TabsList>

          <TabsContent value="names">
            <form onSubmit={handleTeamSubmit} className="space-y-4">
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Nombre Equipo Local
                  </label>
                  <Input
                    type="text"
                    value={homeTeam}
                    onChange={(e) => setHomeTeam(e.target.value)}
                    placeholder="Local"
                    className="w-full"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Nombre Equipo Visitante
                  </label>
                  <Input
                    type="text"
                    value={awayTeam}
                    onChange={(e) => setAwayTeam(e.target.value)}
                    placeholder="Visitante"
                    className="w-full"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit">
                  Guardar Cambios
                </Button>
              </div>
            </form>
          </TabsContent>

          <TabsContent value="players">
            <form onSubmit={handlePlayerSubmit} className="space-y-4">
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Equipo
                  </label>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant={selectedTeam === "home" ? "default" : "outline"}
                      className={`flex-1 ${selectedTeam === "home" ? "bg-[#C9082A]" : ""}`}
                      onClick={() => setSelectedTeam("home")}
                    >
                      {teamNames.home}
                    </Button>
                    <Button
                      type="button"
                      variant={selectedTeam === "away" ? "default" : "outline"}
                      className={`flex-1 ${selectedTeam === "away" ? "bg-[#17408B]" : ""}`}
                      onClick={() => setSelectedTeam("away")}
                    >
                      {teamNames.away}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Nombre del Jugador
                  </label>
                  <Input
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Nombre"
                    className="w-full"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Número
                  </label>
                  <Input
                    type="number"
                    value={playerNumber}
                    onChange={(e) => setPlayerNumber(e.target.value)}
                    placeholder="23"
                    min="0"
                    max="99"
                    className="w-full"
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    className={selectedTeam === "home" ? "bg-[#C9082A]" : "bg-[#17408B]"}
                  >
                    Añadir Jugador
                  </Button>
                </div>

                <div className="border-t pt-4">
                  {/* Lista de jugadores del equipo local */}
                  {renderPlayerList(homeTeamPlayers, teamNames.home)}

                  {/* Lista de jugadores del equipo visitante */}
                  {renderPlayerList(awayTeamPlayers, teamNames.away)}
                </div>
              </div>

              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  Cerrar
                </Button>
              </div>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}