import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { format } from "date-fns";
import type { GameEvent } from "@shared/schema";

export function EventList() {
  const { data: events = [] } = useQuery<GameEvent[]>({
    queryKey: ["/api/events"]
  });

  return (
    <Card className="p-4">
      <h2 className="text-xl font-bold mb-4">Game Events</h2>
      <div className="space-y-2 max-h-[400px] overflow-y-auto">
        {events.map(event => (
          <div 
            key={event.id} 
            className="p-2 bg-gray-50 rounded flex justify-between"
          >
            <div>{event.eventType}</div>
            <div className="text-sm text-gray-500">
              {format(new Date(event.timestamp), "HH:mm:ss")}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
