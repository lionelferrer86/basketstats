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

interface TeamSettingsProps {
  onClose: () => void;
}

export function TeamSettings({ onClose }: TeamSettingsProps) {
  const { teamNames, setTeamNames } = useTeamNames();
  const [homeTeam, setHomeTeam] = useState(teamNames.home);
  const [awayTeam, setAwayTeam] = useState(teamNames.away);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTeamNames({
      home: homeTeam || 'Local',
      away: awayTeam || 'Visitante'
    });
    onClose();
  };

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Configuración de Equipos</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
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
      </DialogContent>
    </Dialog>
  );
}