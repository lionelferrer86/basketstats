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
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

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
    addPlayer.mutate({
      name: playerName,
      number: parseInt(playerNumber),
      team: selectedTeam
    });
  };

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Configuración de Equipos</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="names" className="w-full">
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
              </div>

              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  Cerrar
                </Button>
                <Button 
                  type="submit"
                  className={selectedTeam === "home" ? "bg-[#C9082A]" : "bg-[#17408B]"}
                >
                  Añadir Jugador
                </Button>
              </div>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}