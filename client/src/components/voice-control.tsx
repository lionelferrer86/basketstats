import { useState, useRef, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Mic, MicOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useTeamNames } from "@/contexts/TeamContext";
import type { Game } from "@shared/schema";
import AudioRecorder from 'audio-recorder-polyfill';

// Configurar el polyfill para navegadores que no soporten MediaRecorder
window.MediaRecorder = AudioRecorder;

export function VoiceControl() {
  const [isRecording, setIsRecording] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const { toast } = useToast();
  const { teamNames, selectedTeams } = useTeamNames();

  // Obtener el juego activo
  const { data: games = [] } = useQuery<Game[]>({
    queryKey: ["/api/games"],
  });

  // Encontrar el juego activo basado en los equipos seleccionados
  const activeGame = games.find(
    g => 
      (g.homeTeamId === selectedTeams.home && g.awayTeamId === selectedTeams.away) &&
      g.status !== "finished"
  );

  const addEvent = useMutation({
    mutationFn: async (event: { playerId: number; eventType: string; points?: number; rebounds?: number; assists?: number; team: string }) => {
      if (!activeGame) {
        throw new Error("No hay un juego activo");
      }

      console.log("Enviando evento:", event);
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...event,
          gameId: activeGame.id
        }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Error al registrar evento");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      queryClient.invalidateQueries({ queryKey: ["/api/players"] });
      queryClient.invalidateQueries({ queryKey: [`/api/games/${activeGame?.id}`] });
      toast({ title: "Evento registrado correctamente" });
    },
    onError: (error: Error) => {
      toast({
        title: "Error al registrar evento",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const processAudioCommand = async (audioBlob: Blob) => {
    try {
      const formData = new FormData();
      formData.append('file', audioBlob, 'audio.webm');
      formData.append('model', 'whisper-1');

      console.log("Enviando audio a OpenAI para transcripción...");
      const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_OPENAI_API_KEY}`,
        },
        body: formData
      });

      if (!response.ok) {
        const error = await response.json();
        console.error("Error en la transcripción:", error);
        throw new Error(`Error de OpenAI: ${error.error?.message || 'Error al transcribir el audio'}`);
      }

      const transcription = await response.json();
      console.log("Transcripción recibida:", transcription);

      if (!transcription.text) {
        throw new Error("No se pudo transcribir el audio");
      }

      // Interpretar el comando transcrito
      console.log("Enviando comando para interpretación:", transcription.text);
      const interpretResponse = await fetch("/api/interpret-command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          command: transcription.text,
          teamNames 
        }),
      });

      if (!interpretResponse.ok) {
        const error = await interpretResponse.json();
        console.error("Error en la interpretación:", error);
        throw new Error(error.message);
      }

      const interpretation = await interpretResponse.json();
      console.log("Interpretación recibida:", interpretation);

      if (!interpretation) {
        throw new Error("No se pudo interpretar el comando de voz");
      }

      if (!interpretation.playerId || !interpretation.team || !interpretation.eventType) {
        throw new Error("La interpretación no contiene toda la información necesaria");
      }

      // Usar la misma estructura de evento que los botones
      await addEvent.mutateAsync({
        playerId: interpretation.playerId,
        team: interpretation.team,
        eventType: interpretation.eventType,
        points: interpretation.points,
        rebounds: interpretation.rebounds,
        assists: interpretation.assists
      });

      toast({ 
        title: "Comando procesado correctamente",
        description: `Se registró la acción para el jugador ${interpretation.playerId}`
      });
    } catch (error: any) {
      console.error("Error procesando el comando de voz:", error);
      toast({
        title: "Error al procesar el comando de voz",
        description: error.message,
        variant: "destructive"
      });
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setHasPermission(true);

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm'
      });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        audioChunksRef.current = [];
        await processAudioCommand(audioBlob);
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorderRef.current.start();
      setIsRecording(true);

      toast({ 
        title: "Control de voz activado",
        description: "Grabando... Di un comando claro y conciso"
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
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      setIsRecording(false);
      toast({ title: "Procesando comando de voz..." });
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
    // Limpiar al desmontar
    return () => {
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
            className={`p-2 rounded-full ${
              isRecording ? "bg-[#C9082A]" : "bg-[#17408B]"
            } text-white hover:opacity-90 transition-opacity disabled:opacity-50`}
            disabled={!activeGame}
          >
            {isRecording ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <div className="p-3 text-sm text-gray-500">
        {!activeGame ? (
          "Selecciona un juego activo para usar el control de voz"
        ) : isRecording ? (
          <div className="space-y-2">
            <p>Grabando... Di un comando como:</p>
            <ul className="list-disc pl-4">
              <li>"tres puntos para el jugador 10"</li>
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