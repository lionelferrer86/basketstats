import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import type { GameEvent } from "@shared/schema";
import { useTeamNames } from "@/contexts/TeamContext";
import { motion, AnimatePresence } from "framer-motion";
import { useParams } from "wouter";
import { useEffect, useRef } from "react";

export function EventList() {
  const { id: gameId } = useParams();
  const { data: events = [] } = useQuery<GameEvent[]>({
    queryKey: ["/api/events"]
  });
  const { teamNames } = useTeamNames();
  const queryClient = useQueryClient();
  const wsRef = useRef<WebSocket | null>(null);

  // Configurar conexión WebSocket
  useEffect(() => {
    if (!gameId) return;

    // Crear conexión WebSocket
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      console.log("WebSocket conectado");
      
      // Suscribirse a actualizaciones del juego actual
      socket.send(JSON.stringify({
        type: 'subscribe',
        gameId: parseInt(gameId)
      }));
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log("WebSocket mensaje recibido:", data);

        // Si es un nuevo evento, actualizar la caché de eventos
        if (data.type === 'new-event') {
          queryClient.invalidateQueries({ queryKey: ["/api/events"] });
        }
        
        // Si se actualizó el juego, actualizar la caché del juego
        if (data.type === 'game-update') {
          queryClient.invalidateQueries({ queryKey: [`/api/games/${gameId}`] });
        }
      } catch (error) {
        console.error("Error procesando mensaje de WebSocket:", error);
      }
    };

    socket.onerror = (error) => {
      console.error("Error de WebSocket:", error);
    };

    socket.onclose = () => {
      console.log("WebSocket desconectado");
    };

    // Limpieza al desmontar el componente
    return () => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    };
  }, [gameId, queryClient]);

  // Filtrar eventos solo para este juego
  const gameEvents = events.filter(event => event.gameId === Number(gameId));

  const formatEventMessage = (message: string) => {
    return message
      .replace(/^Local:/, `${teamNames.home}:`)
      .replace(/^Visitante:/, `${teamNames.away}:`);
  };

  const getEventStyle = (event: GameEvent) => {
    // Si es un evento de límite de faltas colectivas, mostrar en rojo
    if (event.eventType.includes('Límite de faltas colectivas')) {
      return 'bg-red-50 text-red-700';
    }
    // Si es el fin de un cuarto, mostrar en verde
    if (event.eventType.includes('Fin del')) {
      return 'bg-green-50 text-green-700';
    }
    // Si es una falta personal que resulta en expulsión (5 faltas)
    const faltaMatch = event.eventType.match(/cometió una falta \((\d+)/);
    if (faltaMatch) {
      const numFaltas = parseInt(faltaMatch[1]);
      if (numFaltas === 5) return 'bg-red-50 text-red-700';
      if (numFaltas === 4) return 'bg-yellow-50 text-yellow-700';
    }
    return 'bg-gray-50';
  };

  const sortedEvents = [...gameEvents].sort((a, b) => 
    new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return (
    <Card className="h-auto">
      <div className="p-4 border-b">
        <h2 className="text-xl font-bold">Eventos del Juego</h2>
      </div>
      <div className="p-2 overflow-y-auto" style={{ maxHeight: '400px', height: 'fit-content' }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {sortedEvents.map(event => (
            <motion.div 
              key={event.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
              layout
              className={`p-2 rounded flex justify-between items-start text-sm ${getEventStyle(event)} mb-2`}
            >
              <div className="flex-1 pr-2">
                <span>{formatEventMessage(event.eventType)}</span>
              </div>
              <div className="text-xs text-gray-500 whitespace-nowrap">
                {format(new Date(event.timestamp), "HH:mm:ss", { locale: es })}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {sortedEvents.length === 0 && (
          <div className="text-center text-gray-500 py-4">
            No hay eventos registrados
          </div>
        )}
      </div>
    </Card>
  );
}