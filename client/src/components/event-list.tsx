import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import type { GameEvent } from "@shared/schema";
import { useTeamNames } from "@/contexts/TeamContext";

export function EventList() {
  const { data: events = [] } = useQuery<GameEvent[]>({
    queryKey: ["/api/events"]
  });
  const { teamNames } = useTeamNames();

  // Función para reemplazar "Local" y "Visitante" con los nombres personalizados
  const formatEventMessage = (message: string) => {
    return message
      .replace(/^Local:/, `${teamNames.home}:`)
      .replace(/^Visitante:/, `${teamNames.away}:`);
  };

  // Ordenar eventos por timestamp de forma descendente (más reciente primero)
  const sortedEvents = [...events].sort((a, b) => 
    new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return (
    <Card className="p-4">
      <h2 className="text-xl font-bold mb-4">Eventos del Juego</h2>
      <div className="space-y-2 max-h-[400px] overflow-y-auto">
        {sortedEvents.map(event => (
          <div 
            key={event.id} 
            className="p-3 bg-gray-50 rounded flex justify-between items-center"
          >
            <div className="flex-1">
              <span className="text-gray-900">{formatEventMessage(event.eventType)}</span>
            </div>
            <div className="text-sm text-gray-500 ml-2">
              {format(new Date(event.timestamp), "HH:mm:ss", { locale: es })}
            </div>
          </div>
        ))}
        {sortedEvents.length === 0 && (
          <div className="text-center text-gray-500 py-4">
            No hay eventos registrados
          </div>
        )}
      </div>
    </Card>
  );
}