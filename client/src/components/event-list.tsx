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

  const formatEventMessage = (message: string) => {
    return message
      .replace(/^Local:/, `${teamNames.home}:`)
      .replace(/^Visitante:/, `${teamNames.away}:`);
  };

  const sortedEvents = [...events].sort((a, b) => 
    new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return (
    <Card className="h-full">
      <div className="p-4 border-b">
        <h2 className="text-xl font-bold">Eventos del Juego</h2>
      </div>
      <div className="p-2 space-y-2 overflow-y-auto">
        {sortedEvents.map(event => (
          <div 
            key={event.id} 
            className="p-2 bg-gray-50 rounded flex justify-between items-start text-sm"
          >
            <div className="flex-1 pr-2">
              <span className="text-gray-900">{formatEventMessage(event.eventType)}</span>
            </div>
            <div className="text-xs text-gray-500 whitespace-nowrap">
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