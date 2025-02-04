import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { useTeamNames } from "@/contexts/TeamContext";

export function TeamSettings() {
  const { teamNames, setTeamNames } = useTeamNames();
  const [homeTeam, setHomeTeam] = useState(teamNames.home);
  const [awayTeam, setAwayTeam] = useState(teamNames.away);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTeamNames({
      home: homeTeam || 'Local',
      away: awayTeam || 'Visitante'
    });
  };

  return (
    <Card className="p-4">
      <h2 className="text-xl font-bold mb-4">Configuración de Equipos</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">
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

        <div>
          <label className="block text-sm font-medium mb-1">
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

        <button
          type="submit"
          className="w-full px-4 py-2 bg-gray-800 text-white rounded shadow-md hover:bg-opacity-90 transition-colors font-semibold"
        >
          Guardar Cambios
        </button>
      </form>
    </Card>
  );
}
