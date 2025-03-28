import { useState, useRef, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Mic, MicOff, HelpCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useTeamNames } from "@/contexts/TeamContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Game, Player } from "@shared/schema";

// Extender la interfaz Window para poder utilizar una propiedad global temporal
declare global {
  interface Window {
    selectedTeamTemp?: 'home' | 'away';
  }
}

export function VoiceControl() {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [activeTeam, setActiveTeam] = useState<'home' | 'away' | null>(null);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioBufferRef = useRef<Blob[]>([]);
  const recordingTimeoutRef = useRef<NodeJS.Timeout>();
  const { toast } = useToast();
  const { teamNames, selectedTeams } = useTeamNames();

  const { data: games = [] } = useQuery<Game[]>({
    queryKey: ["/api/games"],
  });

  // Obtener el juego activo entre los equipos seleccionados
  // Primero buscar un partido en progreso (prioridad)
  const inProgressGame = games.find(
    g =>
      g.homeTeamId === selectedTeams.home &&
      g.awayTeamId === selectedTeams.away &&
      g.status === "in_progress"
  );
  
  // Si no hay partido en progreso, buscar partido pendiente
  const pendingGame = games.find(
    g =>
      g.homeTeamId === selectedTeams.home &&
      g.awayTeamId === selectedTeams.away &&
      g.status === "pending"
  );
  
  // Si no hay en progreso ni pendiente, mostrar el finalizado (solo para información)
  const finishedGame = games.find(
    g =>
      g.homeTeamId === selectedTeams.home &&
      g.awayTeamId === selectedTeams.away &&
      g.status === "finished"
  );
  
  // Usar el partido en progreso, luego el pendiente, luego el finalizado
  const currentGame = inProgressGame || pendingGame || finishedGame;
  
  // Determinar si el partido actual está finalizado
  const isGameFinished = currentGame?.status === "finished";
  
  // Solo para acciones, usar el juego si está activo (in_progress)
  const activeGame = inProgressGame || pendingGame;

  const { data: players = [] } = useQuery<Player[]>({
    queryKey: [`/api/games/${activeGame?.id}/players`],
    enabled: !!activeGame?.id,
  });

  const addEvent = useMutation({
    mutationFn: async ({
      playerId,
      team,
      eventType,
      points,
      rebounds,
      assists,
    }: {
      playerId: number;
      team: string;
      eventType: string;
      points?: number;
      rebounds?: number;
      assists?: number;
    }) => {
      if (!activeGame) {
        throw new Error("No hay un juego activo");
      }

      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerId,
          team,
          eventType,
          points,
          rebounds,
          assists,
          gameId: activeGame.id
        }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      queryClient.invalidateQueries({ queryKey: [`/api/games/${activeGame?.id}/players`] });
      queryClient.invalidateQueries({ queryKey: [`/api/games/${activeGame?.id}`] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error al registrar evento",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Agregamos una variable de clase para almacenar el último equipo seleccionado
  // Esto nos asegura que incluso si el estado de React cambia, mantendremos el valor correcto
  let lastSelectedTeam: 'home' | 'away' | null = null;
  
  // Esto lo llamamos cuando se hace click en un botón de equipo
  const setLastSelectedTeam = (team: 'home' | 'away') => {
    lastSelectedTeam = team;
    console.log(`Equipo seleccionado manualmente actualizado a: ${team}`);
  };
  
  const processAudioBuffer = async () => {
    if (audioBufferRef.current.length === 0) return;

    // FUNDAMENTAL: Usamos el equipo guardado en nuestra variable local, 
    // pero si no existe, usamos el estado de React como respaldo
    const teamToUse = lastSelectedTeam || activeTeam;
    
    console.log(`----- PROCESAMIENTO DE AUDIO -----`);
    console.log(`Equipo seleccionado (variable local): ${lastSelectedTeam}`);
    console.log(`Equipo activo (estado React): ${activeTeam}`);
    console.log(`EQUIPO QUE SE USARÁ PARA PROCESAR: ${teamToUse}`);

    try {
      setIsProcessing(true);
      // Usar el formato webm para mantener compatibilidad con OpenAI
      const mimeType = 'audio/webm';
      const fileExtension = 'webm';
      
      console.log(`Procesando audio con formato: ${mimeType}, extensión: ${fileExtension}`);
      
      const audioBlob = new Blob(audioBufferRef.current, {
        type: mimeType
      });
      audioBufferRef.current = [];

      const formData = new FormData();
      formData.append('file', audioBlob, `audio.${fileExtension}`);
      formData.append('model', 'whisper-1');
      formData.append('language', 'es');
      formData.append('response_format', 'json');

      const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_OPENAI_API_KEY}`.trim(),
        },
        body: formData
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`Error de OpenAI: ${error.error?.message || 'Error al transcribir el audio'}`);
      }

      const transcription = await response.json();

      if (!transcription.text) {
        throw new Error("No se pudo transcribir el audio");
      }

      if (transcription.text.trim().length < 5) {
        throw new Error("La orden es demasiado corta, por favor intenta de nuevo");
      }

      // Verificar que tenemos un equipo válido para usar
      if (!teamToUse) {
        throw new Error("No se pudo determinar el equipo activo. Por favor, selecciona un equipo e intenta de nuevo.");
      }

      // Usamos el equipo capturado en nuestra variable local o el estado en su defecto
      console.log(`Procesando comando para el equipo: ${teamToUse} (${teamToUse === 'home' ? teamNames.home : teamNames.away})`);
      
      // Enviamos el comando al API, usando el equipo capturado inicialmente
      const interpretResponse = await fetch("/api/interpret-command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          command: transcription.text,
          teamNames,
          gameId: activeGame?.id,
          preselectedTeam: teamToUse // El equipo seleccionado manualmente
        }),
      });

      if (!interpretResponse.ok) {
        const error = await interpretResponse.json();
        throw new Error(error.message);
      }

      const interpretation = await interpretResponse.json();

      if (!interpretation || !interpretation.playerId || !interpretation.eventType) {
        throw new Error("No se pudo interpretar la orden correctamente. Por favor, intenta de nuevo con más claridad.");
      }

      const numericPlayerId = typeof interpretation.playerId === 'string'
        ? parseInt(interpretation.playerId)
        : interpretation.playerId;

      console.log("Buscando jugador:", { 
        number: numericPlayerId, 
        team: interpretation.team,
        homeTeam: selectedTeams.home?.toString(),
        awayTeam: selectedTeams.away?.toString()
      });
      
      console.log("Jugadores disponibles:", players.map(p => ({ id: p.id, name: p.name, number: p.number, team: p.team })));
      
      // Corregir la comparación para permitir que funcione con cualquier equipo
      const player = players.find(p => {
        const isCorrectNumber = p.number === numericPlayerId;
        const isHomeTeam = interpretation.team === 'home' && p.team === selectedTeams.home?.toString();
        const isAwayTeam = interpretation.team === 'away' && p.team === selectedTeams.away?.toString();
        
        return isCorrectNumber && (isHomeTeam || isAwayTeam);
      });

      if (!player) {
        throw new Error(`No se encontró el jugador número ${numericPlayerId}`);
      }

      const teamId = interpretation.team === 'home' ?
        selectedTeams.home?.toString() :
        selectedTeams.away?.toString();

      if (!teamId) {
        throw new Error("Error al determinar el equipo");
      }

      const eventData = {
        playerId: player.id,
        team: teamId,
        eventType: interpretation.eventType,
        points: interpretation.points,
        rebounds: interpretation.rebounds,
        assists: interpretation.assists
      };

      await addEvent.mutateAsync(eventData);

      toast({
        title: "Orden procesada correctamente",
        description: `Se registró ${interpretation.eventType} para ${player.name}`
      });

    } catch (error: any) {
      toast({
        title: "Error al procesar la orden",
        description: error.message,
        variant: "destructive"
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true
      });

      setHasPermission(true);
      audioBufferRef.current = [];

      // Usar un formato específico compatible con OpenAI
      let mimeType = 'audio/webm';
      
      // Intentar usar audio/webm con el codec opus que es ampliamente soportado
      if (MediaRecorder.isTypeSupported('audio/webm; codecs=opus')) {
        mimeType = 'audio/webm; codecs=opus';
      }
      
      console.log(`Usando formato de grabación: ${mimeType}`);
      
      // Usar el formato detectado
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: mimeType
      });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioBufferRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        
        // Emitir evento de grabación detenida
        if (typeof window !== 'undefined') {
          const event = new CustomEvent('voice-recording-stopped');
          window.dispatchEvent(event);
        }
        
        if (audioBufferRef.current.length > 0) {
          processAudioBuffer();
        }
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorderRef.current.start(100);
      setIsRecording(true);
      
      // Emitir evento de grabación iniciada
      // Importante: Usar el equipo seleccionado actual, no el estado activeTeam
      // que podría no estar actualizado todavía en el renderizado
      if (typeof window !== 'undefined') {
        // Usar window.selectedTeamTemp (definido en toggleRecording) o lastSelectedTeam o activeTeam
        const teamToEmit = window.selectedTeamTemp || lastSelectedTeam || activeTeam;
        const event = new CustomEvent('voice-recording-started', { 
          detail: { team: teamToEmit } 
        });
        window.dispatchEvent(event);
      }

      // Establecer un tiempo máximo de grabación (5 segundos)
      recordingTimeoutRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === "recording") {
          mediaRecorderRef.current.stop();
          setIsRecording(false);
        }
      }, 5000);

      toast({
        title: "Control de voz activado",
        description: "Di tu orden claramente (máximo 5 segundos)"
      });
    } catch (error: any) {
      console.error("Error al iniciar la grabación:", error);
      setHasPermission(false);
      toast({
        title: "Error al activar el micrófono",
        description: error.message,
        variant: "destructive"
      });
    }
  };

  const stopRecording = () => {
    if (recordingTimeoutRef.current) {
      clearTimeout(recordingTimeoutRef.current);
      recordingTimeoutRef.current = undefined;
    }

    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const toggleRecording = async (selectedTeam?: 'home' | 'away') => {
    // Verificar si hay un juego activo
    if (!activeGame) {
      toast({
        title: "No hay un juego activo",
        description: "Inicia un juego desde la página de partidos",
        variant: "destructive"
      });
      return;
    }

    // Si ya estábamos grabando, detener la grabación
    if (isRecording) {
      stopRecording();
      return;
    }
    
    // LÓGICA FUNDAMENTAL: 
    // Siempre que se presiona un botón de equipo específico, usamos ESE equipo explícitamente
    if (selectedTeam) {
      console.log(`=== USUARIO SELECCIONÓ EXPLÍCITAMENTE EL EQUIPO: ${selectedTeam} ===`);
      
      // 1. Actualizar el estado local inmediatamente
      setActiveTeam(selectedTeam);
      
      // 2. IMPORTANTE: Guardar el equipo seleccionado en nuestra variable global
      // para asegurar que no se pierda durante el procesamiento asíncrono
      setLastSelectedTeam(selectedTeam);
      
      // 3. IMPORTANTE: Actualizar la variable en el contexto para que esté disponible
      // para cualquier componente que la necesite antes del siguiente render
      window.selectedTeamTemp = selectedTeam;
      
      console.log(`Iniciando grabación para equipo (método directo): ${selectedTeam}`);
      
      // 4. Comenzar grabación con el equipo seleccionado explícitamente
      // No usamos activeTeam porque podría no estar actualizado todavía
      startRecording();
    } else {
      // Si no se proporciona un equipo, verificar que tengamos uno activo
      if (!activeTeam) {
        toast({
          title: "No hay un equipo seleccionado",
          description: "Selecciona un equipo e intenta de nuevo",
          variant: "destructive"
        });
        return;
      }
      await startRecording();
    }
  };

  useEffect(() => {
    // Escuchar el evento personalizado para iniciar la grabación desde el Scoreboard
    const handleStartRecording = (event: CustomEvent) => {
      const { team } = event.detail;
      if (team && (team === 'home' || team === 'away')) {
        toggleRecording(team);
      }
    };
    
    // Escuchar el evento para detener la grabación desde el Scoreboard
    const handleStopRecording = () => {
      if (isRecording) {
        stopRecording();
      }
    };

    // Añadir los event listeners
    window.addEventListener('start-voice-recording', handleStartRecording as EventListener);
    window.addEventListener('stop-voice-recording', handleStopRecording as EventListener);

    return () => {
      // Limpiar los event listeners al desmontar el componente
      window.removeEventListener('start-voice-recording', handleStartRecording as EventListener);
      window.removeEventListener('stop-voice-recording', handleStopRecording as EventListener);
      
      if (recordingTimeoutRef.current) {
        clearTimeout(recordingTimeoutRef.current);
      }
      if (mediaRecorderRef.current && isRecording) {
        mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [isRecording]);

  // Buscar colores de los equipos
  const getTeamColor = (isHome: boolean) => {
    if (!currentGame) return "#17408B"; // Color por defecto
    
    const teamId = isHome ? currentGame.homeTeamId : currentGame.awayTeamId;
    if (isHome) {
      return "#17408B"; // Color del equipo local (NBA blue)
    } else {
      return "#C9082A"; // Color del equipo visitante (NBA red)
    }
  };

  return (
    <div>
      {/* Modal de ayuda */}
      <Dialog open={showHelpModal} onOpenChange={setShowHelpModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center">
              <Mic className="h-4 w-4 mr-2 text-[#C9082A]" />
              Ayuda del Control de Voz
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <h4 className="font-medium">Cómo usar el control de voz:</h4>
            <ol className="list-decimal pl-5 space-y-2">
              <li>Haz clic en el botón <strong>"Registrar evento"</strong> debajo de los puntos del equipo correspondiente.</li>
              <li>El botón cambiará a <strong>"Detener grabación"</strong> mientras estés grabando.</li>
              <li>Di tu comando de voz claramente (tienes 5 segundos).</li>
              <li>La grabación se detendrá automáticamente o puedes hacer clic nuevamente en el botón para detenerla antes.</li>
            </ol>
            
            <h4 className="font-medium mt-4">Ejemplos de comandos:</h4>
            <ul className="list-disc pl-5 space-y-1">
              <li>"Triple para el 21"</li>
              <li>"Falta del 10"</li>
              <li>"Rebote para el 15"</li>
              <li>"Canasta del 23"</li>
              <li>"Asistencia del 5"</li>
            </ul>
            
            <p className="text-xs italic mt-3">No necesitas mencionar el nombre del equipo ya que el sistema lo infiere del botón que seleccionaste.</p>
          </div>
        </DialogContent>
      </Dialog>
      
      {/* Tarjeta principal */}
      <Card className="h-auto">
        <div className="p-3 border-b">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <Mic className="h-5 w-5 mr-2 text-[#C9082A]" />
              <h2 className="text-lg font-bold">Control de Voz</h2>
            </div>
            <div className="flex items-center gap-2">
              {isRecording && (
                <button
                  onClick={() => stopRecording()}
                  className="p-2 rounded-full bg-gray-600 text-white hover:opacity-90"
                  disabled={!activeGame || isProcessing}
                >
                  <MicOff className="h-5 w-5" />
                </button>
              )}
              <button 
                onClick={() => setShowHelpModal(true)}
                className="p-2 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors"
              >
                <HelpCircle className="h-5 w-5 text-gray-500" />
              </button>
            </div>
          </div>
        </div>

        <div className="p-3 text-sm text-gray-500">
          {!currentGame ? (
            "Selecciona un juego para usar el control de voz"
          ) : isGameFinished && !activeGame ? (
            "El partido ha finalizado, no se pueden registrar más eventos. Puedes iniciar uno nuevo entre estos equipos desde la página de partidos."
          ) : !activeGame ? (
            "El juego requiere ser activado. Ve a la página de partidos y cambia su estado a 'En progreso'."
          ) : isRecording ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span>
                  <Mic className="h-4 w-4 inline-block mr-1 text-[#C9082A]" />
                  Grabando para equipo: <strong>{activeTeam === 'home' ? teamNames.home : teamNames.away}</strong>
                  {isProcessing ? " (procesando...)" : ""}
                </span>
                {isProcessing && <div className="animate-spin h-4 w-4 border-2 border-[#C9082A] border-t-transparent rounded-full" />}
              </div>
              
              {/* Barra de progreso de 5 segundos */}
              <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#C9082A] to-[#17408B] animate-progress"
                  style={{
                    animationDuration: '5s',
                    animationIterationCount: '1',
                    animationFillMode: 'forwards'
                  }}
                />
              </div>
              
              {/* Comandos disponibles */}
              <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-200 mt-2">
                <p className="font-medium text-sm mb-2">Comandos disponibles:</p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center text-sm text-gray-700">
                    <span className="inline-block w-2 h-2 bg-green-500 rounded-full mr-2"></span>
                    "Triple para el 10"
                  </div>
                  <div className="flex items-center text-sm text-gray-700">
                    <span className="inline-block w-2 h-2 bg-blue-500 rounded-full mr-2"></span>
                    "Rebote para el 21"
                  </div>
                  <div className="flex items-center text-sm text-gray-700">
                    <span className="inline-block w-2 h-2 bg-orange-500 rounded-full mr-2"></span>
                    "Canasta del 15"
                  </div>
                  <div className="flex items-center text-sm text-gray-700">
                    <span className="inline-block w-2 h-2 bg-red-500 rounded-full mr-2"></span>
                    "Falta del 22"
                  </div>
                </div>
                <p className="text-xs mt-3 text-gray-500 border-t border-gray-200 pt-2">
                  El sistema asignará la acción al equipo 
                  <span className={`${activeTeam === 'home' ? 'text-[#C9082A]' : 'text-[#17408B]'} font-medium`}> {activeTeam === 'home' ? teamNames.home : teamNames.away}</span>
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-medium">
                  <span className="inline-block w-2 h-2 bg-green-500 rounded-full mr-2"></span>
                  Estado: listo para grabar
                </p>
                <button
                  onClick={() => setShowHelpModal(true)}
                  className="text-sm text-blue-600 hover:underline"
                >
                  ¿Cómo funciona?
                </button>
              </div>
              
              <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-200">
                <p className="text-sm text-gray-700">
                  Haz clic en el botón <strong>"Registrar evento"</strong> debajo de los puntos del equipo correspondiente y di tu comando claramente.
                </p>
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}