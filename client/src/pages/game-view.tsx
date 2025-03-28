import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams } from "wouter";
import type { Game, Player, Team, GameEvent } from "@shared/schema";
import { PlayerStats } from "@/components/player-stats";
import { VoiceControl } from "@/components/voice-control";
import { TeamStatsDialog } from "@/components/team-stats-dialog";
import { EventList } from "@/components/event-list";
import { Scoreboard } from "@/components/scoreboard";
import { useTeamNames } from "@/contexts/TeamContext";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Flag, BarChart2, Timer, BookOpen } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { GameChronicleDialog } from "@/components/game-chronicle-dialog";
import { ConfirmationDialog } from "@/components/confirmation-dialog";


export default function GameView() {
  const { id } = useParams();
  const [showTeamStats, setShowTeamStats] = useState(false);
  const { setTeamNames, setSelectedTeams } = useTeamNames();
  const { toast } = useToast();
  const { userRole } = useAuth(); // Obtener el rol del usuario
  const [showChronicle, setShowChronicle] = useState(false);
  const [chronicle, setChronicle] = useState("");
  const wsRef = useRef<WebSocket | null>(null);
  
  // Estados para controlar los diálogos de confirmación
  const [showFinishQuarterConfirm, setShowFinishQuarterConfirm] = useState(false);
  const [showFinishGameConfirm, setShowFinishGameConfirm] = useState(false);
  
  // Estado para guardar errores del servidor al cargar el juego
  const [gameLoadError, setGameLoadError] = useState<string | null>(null);
  
  // Verificar si el usuario tiene permisos de administrador
  const isAdmin = userRole === UserRole.ADMIN;

  // Get current game
  const { data: currentGame, isLoading: isLoadingGame, error } = useQuery<Game>({
    queryKey: [`/api/games/${id}`],
    enabled: !!id,
    onSuccess: () => {
      // Limpiar cualquier error anterior
      setGameLoadError(null);
    },
    onError: (error: any) => {
      console.error("Error al cargar el partido:", error);
      toast({
        title: "Error al cargar el partido",
        description: error.message || "Hubo un error al cargar el partido",
        variant: "destructive",
      });
      setGameLoadError(error.message || "Hubo un error al cargar el partido");
    },
  });

  // Get teams
  const { data: teams = [], isLoading: isLoadingTeams } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Get game players
  const { data: players = [], isLoading: isLoadingPlayers } = useQuery<Player[]>({
    queryKey: [`/api/games/${id}/players`],
    enabled: !!id,
  });

  // Get game events
  const { data: gameEvents = [] } = useQuery<GameEvent[]>({
    queryKey: [`/api/games/${id}/events`],
    enabled: !!id,
  });

  const finishGame = useMutation({
    mutationFn: async () => {
      // Obtener el token de autenticación
      const token = localStorage.getItem('auth_token');
      
      if (!token) {
        throw new Error("Debes iniciar sesión como administrador para finalizar el partido");
      }

      // Configurar los headers con el token de autenticación
      const headers = {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      };
      
      const res = await fetch(`/api/games/${currentGame?.id}/finish`, {
        method: "POST",
        headers
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: (data) => {
      // Invalidar las consultas inmediatamente para actualizar la interfaz
      queryClient.invalidateQueries({ queryKey: [`/api/games/${id}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/games"] });
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      
      // Actualizar manualmente el estado del juego para mostrar/ocultar botones inmediatamente
      if (currentGame) {
        queryClient.setQueryData([`/api/games/${id}`], {
          ...currentGame,
          status: "finished",
          endTime: new Date()
        });
      }
      
      toast({ title: "Partido finalizado correctamente" });
    },
    onError: (error: Error) => {
      toast({
        title: "Error al finalizar el partido",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const nextQuarter = useMutation({
    mutationFn: async () => {
      // Obtener el token de autenticación
      const token = localStorage.getItem('auth_token');
      
      if (!token) {
        throw new Error("Debes iniciar sesión como administrador para avanzar al siguiente cuarto");
      }

      // Configurar los headers con el token de autenticación
      const headers = {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      };
      
      const res = await fetch(`/api/games/${currentGame?.id}/next-quarter`, {
        method: "POST",
        headers
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Error al avanzar al siguiente cuarto");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/games/${id}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      const quarterNum = currentGame?.quarter || 1;
      const quarterDescription = quarterNum <= 4 
        ? `${quarterNum}º Cuarto`
        : `Over Time ${quarterNum - 4}`;
      toast({ title: `Fin del ${quarterDescription}` });
    },
    onError: (error: Error) => {
      toast({
        title: "Error al avanzar al siguiente cuarto",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const getChronicle = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/games/${currentGame?.id}/chronicle`);
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: (data) => {
      setChronicle(data.chronicle);
      setShowChronicle(true);
    },
    onError: (error: Error) => {
      toast({
        title: "Error al generar la crónica",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Configurar conexión WebSocket
  useEffect(() => {
    if (!id) return;

    // Crear conexión WebSocket
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      console.log("WebSocket conectado en GameView");
      
      // Suscribirse a actualizaciones del juego actual
      socket.send(JSON.stringify({
        type: 'subscribe',
        gameId: parseInt(id)
      }));
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log("GameView WebSocket mensaje recibido:", data);

        // Si se actualizó el juego, invalidar la caché
        if (data.type === 'game-update') {
          queryClient.invalidateQueries({ queryKey: [`/api/games/${id}`] });
          // También invalidar eventos para asegurar que los nuevos eventos aparezcan
          queryClient.invalidateQueries({ queryKey: [`/api/games/${id}/events`] });
        }
        
        // Si se actualizaron las estadísticas de los jugadores, invalidar la caché
        if (data.type === 'new-event' || data.type === 'game-update') {
          queryClient.invalidateQueries({ queryKey: [`/api/games/${id}/players`] });
          queryClient.invalidateQueries({ queryKey: [`/api/games/${id}/events`] });
        }
        
        // Si se actualizaron los jugadores, actualizar la caché
        if (data.type === 'players-update') {
          console.log('Recibida actualización de jugadores:', data.data.length, 'jugadores');
          queryClient.setQueryData([`/api/games/${id}/players`], data.data);
        }
        
        // Si el juego terminó, mostrar toast y generar crónica automáticamente
        if (data.type === 'game-finished') {
          // Invalida inmediatamente las consultas para refrescar la interfaz
          queryClient.invalidateQueries({ queryKey: [`/api/games/${id}`] });
          queryClient.invalidateQueries({ queryKey: [`/api/games/${id}/events`] });
          
          toast({
            title: "El partido ha finalizado",
            description: "Se generará la crónica del partido automáticamente"
          });
          
          // Retrasar un poco para asegurar que la UI se actualice primero
          setTimeout(() => {
            // Generar crónica automáticamente
            getChronicle.mutate();
          }, 1000);
        }
      } catch (error) {
        console.error("Error procesando mensaje de WebSocket:", error);
      }
    };

    socket.onerror = (error) => {
      console.error("Error de WebSocket en GameView:", error);
    };

    socket.onclose = () => {
      console.log("WebSocket desconectado en GameView");
    };

    // Limpieza al desmontar el componente
    return () => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    };
  }, [id, queryClient, toast]);

  useEffect(() => {
    if (currentGame && teams.length > 0) {
      const homeTeam = teams.find((t) => t.id === currentGame.homeTeamId);
      const awayTeam = teams.find((t) => t.id === currentGame.awayTeamId);

      if (homeTeam && awayTeam) {
        setTeamNames({
          home: homeTeam.name,
          away: awayTeam.name
        });

        setSelectedTeams({
          home: homeTeam.id,
          away: awayTeam.id 
        });
      }
    }
  }, [currentGame, teams, setTeamNames, setSelectedTeams]);

  if (isLoadingGame || isLoadingTeams || isLoadingPlayers) {
    return <div className="p-8 text-center">Cargando...</div>;
  }

  // Mostrar error de carga del partido si existe
  if (gameLoadError) {
    return (
      <div className="p-8 text-center">
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
          <p className="font-bold">Error al cargar el partido</p>
          <p>{gameLoadError}</p>
        </div>
        <Button onClick={() => window.location.href = "/games"} className="mt-4">
          Volver a la lista de partidos
        </Button>
      </div>
    );
  }

  if (!currentGame) {
    return <div className="p-8 text-center">Error: No se encontró el partido</div>;
  }

  // Encontrar los equipos
  const homeTeam = teams.find(t => t.id === currentGame.homeTeamId);
  const awayTeam = teams.find(t => t.id === currentGame.awayTeamId);

  if (!homeTeam || !awayTeam) {
    return (
      <div className="p-8 text-center">
        Error: No se encontraron los equipos del partido
      </div>
    );
  }

  const isGameFinished = currentGame.status === "finished";
  const quarterDescription = currentGame.quarter <= 4 
    ? `${currentGame.quarter}º Cuarto`
    : `Over Time ${currentGame.quarter - 4}`;

  // Buscar eventos de eliminación de jugadores para determinar el equipo original
  const deletionEvents = gameEvents.filter((e: GameEvent) => e.eventType === "player_deleted");
  
  // Crear un mapa para obtener rápidamente el equipo original de un jugador eliminado
  const originalTeamMap = new Map<number, string>();
  deletionEvents.forEach((event: GameEvent) => {
    if (event.playerId) {
      originalTeamMap.set(event.playerId, event.team || "");
    }
  });
  
  // Filtrar jugadores por equipo
  const homePlayers = players
    .filter(p => {
      // Si el jugador pertenece al equipo local por su campo team, incluirlo directamente
      if (p.team === currentGame.homeTeamId.toString()) {
        return true;
      }
      
      // Para jugadores "eliminados" (team="") en juegos finalizados
      if (isGameFinished && p.team === "" && p.gameId === currentGame.id) {
        // Buscar su equipo original usando el mapa de eventos de eliminación
        const originalTeam = originalTeamMap.get(p.id);
        if (originalTeam) {
          // Si el equipo original coincide con el equipo local, mostrarlo aquí
          return originalTeam === currentGame.homeTeamId.toString();
        }
        
        // Si no hay evento de eliminación, usar una heurística basada en estadísticas
        // Pero solo si no está ya asignado a un equipo por el mapa
        const playerEvents = gameEvents.filter((e: GameEvent) => e.playerId === p.id && e.eventType !== "player_deleted");
        if (playerEvents.length > 0) {
          const lastEvent = playerEvents.reduce((latest: GameEvent, event: GameEvent) => 
            new Date(event.timestamp) > new Date(latest.timestamp) ? event : latest, playerEvents[0]
          );
          return lastEvent.team === currentGame.homeTeamId.toString();
        }
      }
      
      return false;
    })
    .sort((a, b) => a.number - b.number);

  const awayPlayers = players
    .filter(p => {
      // Si el jugador pertenece al equipo visitante por su campo team, incluirlo directamente
      if (p.team === currentGame.awayTeamId.toString()) {
        return true;
      }
      
      // Para jugadores "eliminados" (team="") en juegos finalizados
      if (isGameFinished && p.team === "" && p.gameId === currentGame.id) {
        // Buscar su equipo original usando el mapa de eventos de eliminación
        const originalTeam = originalTeamMap.get(p.id);
        if (originalTeam) {
          // Si el equipo original coincide con el equipo visitante, mostrarlo aquí
          return originalTeam === currentGame.awayTeamId.toString();
        }
        
        // Si no hay evento de eliminación, usar una heurística basada en estadísticas
        // Pero solo si no está ya asignado a un equipo por el mapa
        const playerEvents = gameEvents.filter((e: GameEvent) => e.playerId === p.id && e.eventType !== "player_deleted");
        if (playerEvents.length > 0) {
          const lastEvent = playerEvents.reduce((latest: GameEvent, event: GameEvent) => 
            new Date(event.timestamp) > new Date(latest.timestamp) ? event : latest, playerEvents[0]
          );
          return lastEvent.team === currentGame.awayTeamId.toString();
        }
      }
      
      return false;
    })
    .sort((a, b) => a.number - b.number);

  return (
    <div className="min-h-screen bg-[#F4F4F4] pb-8">
      <div className="container mx-auto px-4 py-8">
        <div className="space-y-4">
          {/* Botones de control en móvil - mostrados arriba del marcador */}
          <div className="mb-4 flex flex-wrap justify-center gap-2 md:hidden">
            {/* Mostrar botones de control del partido solo para administradores */}
            {isAdmin && !isGameFinished ? (
              <>
                <Button 
                  onClick={() => setShowFinishQuarterConfirm(true)}
                  className="bg-[#17408B] hover:bg-opacity-90"
                >
                  <Timer className="h-4 w-4 mr-2" />
                  Finalizar {quarterDescription}
                </Button>
                <Button
                  onClick={() => setShowFinishGameConfirm(true)}
                  className="bg-[#C9082A] hover:bg-opacity-90"
                >
                  <Flag className="h-4 w-4 mr-2" />
                  Finalizar Partido
                </Button>
              </>
            ) : isGameFinished ? (
              <Button
                onClick={() => getChronicle.mutate()}
                className="bg-[#17408B] hover:bg-opacity-90"
                disabled={getChronicle.isPending}
              >
                <BookOpen className="h-4 w-4 mr-2" />
                {getChronicle.isPending ? "Generando..." : "Leer Crónica"}
              </Button>
            ) : null}
            <Button onClick={() => setShowTeamStats(true)}>
              <BarChart2 className="h-4 w-4 mr-2" />
              Ver Estadísticas por Equipo
            </Button>
          </div>

          {/* Layout para pantallas medianas y grandes */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between">
            <Scoreboard
              game={currentGame}
              players={players}
              showStats={showTeamStats}
              setShowStats={setShowTeamStats}
              onStartRecording={(team) => {
                // Buscar la referencia al componente VoiceControl y llamar a su método toggleRecording
                if (typeof window !== 'undefined') {
                  const event = new CustomEvent('start-voice-recording', { detail: { team } });
                  window.dispatchEvent(event);
                }
              }}
            />
            {/* Botones de control para pantallas medianas y grandes */}
            <div className="hidden md:flex md:flex-col gap-2">
              {/* Mostrar botones de control del partido solo para administradores */}
              {isAdmin && !isGameFinished ? (
                <>
                  <Button 
                    onClick={() => setShowFinishQuarterConfirm(true)}
                    className="ml-4 bg-[#17408B] hover:bg-opacity-90"
                  >
                    <Timer className="h-4 w-4 mr-2" />
                    Finalizar {quarterDescription}
                  </Button>
                  <Button
                    onClick={() => setShowFinishGameConfirm(true)}
                    className="ml-4 bg-[#C9082A] hover:bg-opacity-90"
                  >
                    <Flag className="h-4 w-4 mr-2" />
                    Finalizar Partido
                  </Button>
                </>
              ) : isGameFinished ? (
                <Button
                  onClick={() => getChronicle.mutate()}
                  className="ml-4 bg-[#17408B] hover:bg-opacity-90"
                  disabled={getChronicle.isPending}
                >
                  <BookOpen className="h-4 w-4 mr-2" />
                  {getChronicle.isPending ? "Generando..." : "Leer Crónica"}
                </Button>
              ) : null}
              <Button onClick={() => setShowTeamStats(true)} className="ml-4">
                <BarChart2 className="h-4 w-4 mr-2" />
                Ver Estadísticas por Equipo
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="space-y-4">
              {/* Mostrar el control de voz solo para administradores */}
              {isAdmin && <VoiceControl />}
              <EventList />
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full" style={{ backgroundColor: homeTeam.color }} />
                <h2 className="text-xl font-bold text-[#333333]">{homeTeam.name}</h2>
              </div>
              <PlayerStats
                players={homePlayers}
                gameId={currentGame.id}
              />
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full" style={{ backgroundColor: awayTeam.color }} />
                <h2 className="text-xl font-bold text-[#333333]">{awayTeam.name}</h2>
              </div>
              <PlayerStats
                players={awayPlayers}
                gameId={currentGame.id}
              />
            </div>
          </div>

          <TeamStatsDialog
            isOpen={showTeamStats}
            onClose={() => setShowTeamStats(false)}
            players={players}
          />
          <GameChronicleDialog
            isOpen={showChronicle}
            onClose={() => setShowChronicle(false)}
            chronicle={chronicle}
          />
          
          {/* Diálogo de confirmación para finalizar cuarto */}
          <ConfirmationDialog
            isOpen={showFinishQuarterConfirm}
            onClose={() => setShowFinishQuarterConfirm(false)}
            onConfirm={() => nextQuarter.mutate()}
            title={`Finalizar ${quarterDescription}`}
            description={`¿Estás seguro de que deseas finalizar el ${quarterDescription}? Esta acción no se puede deshacer.`}
            confirmText="Finalizar Cuarto"
            variant="default"
          />
          
          {/* Diálogo de confirmación para finalizar partido */}
          <ConfirmationDialog
            isOpen={showFinishGameConfirm}
            onClose={() => setShowFinishGameConfirm(false)}
            onConfirm={() => finishGame.mutate()}
            title="Finalizar Partido"
            description="¿Estás seguro de que deseas finalizar el partido? Esta acción no se puede deshacer y se generará la crónica del partido automáticamente."
            confirmText="Finalizar Partido"
            variant="destructive"
          />
        </div>
      </div>
    </div>
  );
}