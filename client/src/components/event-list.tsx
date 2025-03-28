import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import type { GameEvent, Game } from "@shared/schema";
import { useTeamNames } from "@/contexts/TeamContext";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { motion, AnimatePresence } from "framer-motion";
import { useParams } from "wouter";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export function EventList() {
  const { id: gameId } = useParams();
  const { userRole } = useAuth(); // Obtener el rol del usuario
  const isAdmin = userRole === UserRole.ADMIN; // Verificar si el usuario es administrador
  
  const { data: events = [] } = useQuery<GameEvent[]>({
    queryKey: [`/api/games/${gameId}/events`],
    enabled: !!gameId
  });
  
  // Obtener el estado actual del juego
  const { data: currentGame } = useQuery<Game>({
    queryKey: [`/api/games/${gameId}`],
    enabled: !!gameId
  });
  
  const { teamNames } = useTeamNames();
  const queryClient = useQueryClient();
  const wsRef = useRef<WebSocket | null>(null);
  const { toast } = useToast();
  const [deleting, setDeleting] = useState(false);
  
  // Verificar si el juego está finalizado
  const isGameFinished = currentGame?.status === "finished";
  
  // Mutación para eliminar un evento
  const deleteEventMutation = useMutation({
    mutationFn: async (eventId: number) => {
      return await apiRequest("DELETE", `/api/events/${eventId}`);
    },
    onSuccess: () => {
      toast({
        title: "Evento eliminado",
        description: "El evento ha sido eliminado correctamente",
        variant: "default"
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "No se pudo eliminar el evento",
        variant: "destructive"
      });
    }
  });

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
          queryClient.invalidateQueries({ queryKey: [`/api/games/${gameId}/events`] });
        }
        
        // Si se actualizó el juego, actualizar la caché del juego
        if (data.type === 'game-update') {
          queryClient.invalidateQueries({ queryKey: [`/api/games/${gameId}`] });
        }
        
        // Si se eliminó un evento, actualizar la caché
        if (data.type === 'event-deleted') {
          queryClient.invalidateQueries({ queryKey: [`/api/games/${gameId}/events`] });
          queryClient.invalidateQueries({ queryKey: [`/api/games/${gameId}`] });
          queryClient.invalidateQueries({ queryKey: [`/api/games/${gameId}/players`] });
        }
        
        // Si se actualizaron los jugadores
        if (data.type === 'players-update') {
          queryClient.invalidateQueries({ queryKey: [`/api/games/${gameId}/players`] });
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

  const sortedEvents = [...events].sort((a, b) => 
    new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  
  // Función para manejar la eliminación de un evento
  const handleDeleteEvent = (eventId: number) => {
    if (deleting || deleteEventMutation.isPending) return;
    
    setDeleting(true);
    deleteEventMutation.mutate(eventId, {
      onSettled: () => setDeleting(false)
    });
  };
  
  // Determinar si un evento se puede eliminar (solo permitir eliminar los últimos 3 eventos)
  const isDeleteAllowed = (index: number, event: GameEvent) => {
    // Si el juego está finalizado, no permitir borrar ningún evento
    if (isGameFinished) {
      return false;
    }
    
    // No permitir eliminar eventos de finalización de partido o cuartos
    if (event.eventType.includes("Fin del partido") || 
        event.eventType.includes("Fin del") || 
        event.eventType.includes("cuarto") ||
        event.eventType.includes("Over Time")) {
      return false;
    }
    
    // Solo mostrar botones de eliminación para los primeros 3 eventos (los más recientes)
    return index < 3;
  };

  return (
    <Card className="h-auto">
      <div className="p-4 border-b">
        <h2 className="text-xl font-bold">Eventos del Juego</h2>
      </div>
      <div className="p-2 overflow-y-auto" style={{ maxHeight: '400px', height: 'fit-content' }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {sortedEvents.map((event, index) => (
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
              <div className="flex items-center gap-2">
                <div className="text-xs text-gray-500 whitespace-nowrap">
                  {format(new Date(event.timestamp), "HH:mm:ss", { locale: es })}
                </div>
                {/* Mostrar el botón de eliminar solo si el usuario es administrador y el evento es eliminable */}
                {isAdmin && isDeleteAllowed(index, event) && (
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-6 w-6 text-red-600 hover:text-red-800 hover:bg-red-100" 
                    onClick={() => handleDeleteEvent(event.id)}
                    disabled={deleting || deleteEventMutation.isPending}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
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