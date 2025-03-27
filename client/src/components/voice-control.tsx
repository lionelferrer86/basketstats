import { useState, useRef, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Mic, MicOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useTeamNames } from "@/contexts/TeamContext";
import type { Game, Player } from "@shared/schema";

export function VoiceControl() {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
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

  const processAudioBuffer = async () => {
    if (audioBufferRef.current.length === 0) return;

    try {
      setIsProcessing(true);
      const audioBlob = new Blob(audioBufferRef.current, {
        type: 'audio/webm'
      });
      audioBufferRef.current = [];

      const formData = new FormData();
      formData.append('file', audioBlob, 'audio.webm');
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

      const interpretResponse = await fetch("/api/interpret-command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          command: transcription.text,
          teamNames,
          gameId: activeGame?.id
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

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm'
      });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioBufferRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        if (audioBufferRef.current.length > 0) {
          processAudioBuffer();
        }
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorderRef.current.start(100);
      setIsRecording(true);

      recordingTimeoutRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === "recording") {
          mediaRecorderRef.current.stop();
          setIsRecording(false);
        }
      }, 5000);

      toast({
        title: "Control de voz activado",
        description: "Di tu orden claramente"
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

  const toggleRecording = async () => {
    if (!activeGame) {
      toast({
        title: "No hay un juego activo",
        description: "Inicia un juego desde la página de partidos",
        variant: "destructive"
      });
      return;
    }

    if (isRecording) {
      stopRecording();
    } else {
      await startRecording();
    }
  };

  useEffect(() => {
    return () => {
      if (recordingTimeoutRef.current) {
        clearTimeout(recordingTimeoutRef.current);
      }
      if (mediaRecorderRef.current && isRecording) {
        mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  return (
    <Card className="h-auto">
      <div className="p-3 border-b">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Control de Voz</h2>
          <button
            onClick={toggleRecording}
            className={`p-2 rounded-full transition-colors ${
              isRecording
                ? "bg-[#C9082A]"
                : "bg-[#17408B]"
            } text-white hover:opacity-90 disabled:opacity-50`}
            disabled={!activeGame || isProcessing}
          >
            {isRecording ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </button>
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
              <span>Grabando{isProcessing ? " y procesando..." : "..."}</span>
              {isProcessing && <div className="animate-spin h-4 w-4 border-2 border-[#C9082A] border-t-transparent rounded-full" />}
            </div>
            <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
              <div
                className={`h-full bg-[#C9082A] ${isRecording ? 'animate-progress' : ''}`}
                style={{
                  width: '0%'
                }}
              />
            </div>
            <p>Di comandos como:</p>
            <ul className="list-disc pl-4">
              <li>"triple para el jugador 10"</li>
              <li>"rebote para el número 21"</li>
              <li>"canasta del 15"</li>
            </ul>
          </div>
        ) : (
          "Haz clic en el micrófono para activar el control de voz"
        )}
      </div>
    </Card>
  );
}