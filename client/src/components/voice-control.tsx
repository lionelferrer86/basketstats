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

const SILENCE_THRESHOLD = -40; // dB (menos restrictivo)
const SILENCE_DURATION = 750; // ms (más rápido)
const MIN_RECORDING_DURATION = 300; // ms (permitir grabaciones más cortas)

export function VoiceControl() {
  const [isRecording, setIsRecording] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const silenceStartRef = useRef<number | null>(null);
  const recordingStartRef = useRef<number | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const { toast } = useToast();
  const { teamNames, selectedTeams } = useTeamNames();

  const { data: games = [] } = useQuery<Game[]>({
    queryKey: ["/api/games"],
  });

  const activeGame = games.find(
    g => 
      g.homeTeamId === selectedTeams.home &&
      g.awayTeamId === selectedTeams.away &&
      g.status !== "finished"
  );

  const addEvent = useMutation({
    mutationFn: async ({
      player,
      eventType,
      points,
      rebounds,
      assists,
    }: {
      player: { id: number; team: string };
      eventType: string;
      points?: number;
      rebounds?: number;
      assists?: number;
    }) => {
      if (!activeGame) {
        throw new Error("No hay un juego activo");
      }

      console.log("Enviando evento:", { player, eventType, points, rebounds, assists });
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerId: player.id,
          team: player.team,
          eventType,
          points,
          rebounds,
          assists,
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

      // Buscar el jugador en la lista de jugadores del juego actual
      const players = await queryClient.fetchQuery({ 
        queryKey: [`/api/games/${activeGame?.id}/players`]
      });

      const player = players.find(p => 
        p.number === interpretation.playerId && 
        p.team === interpretation.team
      );

      if (!player) {
        throw new Error(`No se encontró el jugador número ${interpretation.playerId}`);
      }

      // Emular la misma estructura que usan los botones
      await addEvent.mutateAsync({
        player: {
          id: player.id,
          team: interpretation.team
        },
        eventType: interpretation.eventType,
        points: interpretation.points,
        rebounds: interpretation.rebounds,
        assists: interpretation.assists
      });

      // Generar mensaje descriptivo basado en el tipo de evento
      let description = "";
      const teamName = interpretation.team === "home" ? teamNames.home : teamNames.away;

      switch (interpretation.eventType) {
        case "Anotación de 3 puntos":
          description = `Se anotaron 3 puntos para ${player.name} del equipo ${teamName}`;
          break;
        case "Anotación de 2 puntos":
          description = `Se anotaron 2 puntos para ${player.name} del equipo ${teamName}`;
          break;
        case "Capturó un rebote":
          description = `Se registró un rebote para ${player.name} del equipo ${teamName}`;
          break;
        case "Dio una asistencia":
          description = `Se registró una asistencia para ${player.name} del equipo ${teamName}`;
          break;
        case "falta":
          description = `Se registró una falta para ${player.name} del equipo ${teamName}`;
          break;
        default:
          description = `Se registró la acción para ${player.name} del equipo ${teamName}`;
      }

      toast({ 
        title: "Comando procesado correctamente",
        description
      });
    } catch (error: any) {
      console.error("Error procesando el comando de voz:", error);
      toast({
        title: "Error al procesar el comando de voz",
        description: error.message,
        variant: "destructive"
      });
    } finally {
      // Asegurar que la grabación se detenga y el estado se limpie
      if (mediaRecorderRef.current && isRecording) {
        mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
        setIsRecording(false);
      }
      silenceStartRef.current = null;
      recordingStartRef.current = null;
    }
  };

  const checkForSilence = () => {
    if (!analyserRef.current || !recordingStartRef.current) return;

    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
    analyserRef.current.getByteFrequencyData(dataArray);

    const average = dataArray.reduce((acc, value) => acc + value, 0) / dataArray.length;
    const dB = 20 * Math.log10(average / 255);

    const currentTime = Date.now();
    const recordingDuration = currentTime - recordingStartRef.current;

    if (dB < SILENCE_THRESHOLD) {
      if (!silenceStartRef.current) {
        silenceStartRef.current = currentTime;
      } else if (currentTime - silenceStartRef.current > SILENCE_DURATION) {
        // Solo detener si ha pasado el tiempo mínimo de grabación
        if (recordingDuration > MIN_RECORDING_DURATION) {
          stopRecording();
          return;
        }
      }
    } else {
      silenceStartRef.current = null;
    }

    if (isRecording) {
      requestAnimationFrame(checkForSilence);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setHasPermission(true);

      audioContextRef.current = new (window.AudioContext)();
      analyserRef.current = audioContextRef.current.createAnalyser();
      const source = audioContextRef.current.createMediaStreamSource(stream);
      source.connect(analyserRef.current);
      analyserRef.current.fftSize = 2048;

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm'
      });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        if (audioChunksRef.current.length === 0) {
          console.log("No hay datos de audio para procesar");
          return;
        }

        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        audioChunksRef.current = [];

        if (audioContextRef.current) {
          audioContextRef.current.close();
          audioContextRef.current = null;
        }

        await processAudioCommand(audioBlob);
      };

      mediaRecorderRef.current = mediaRecorder;
      recordingStartRef.current = Date.now();
      mediaRecorderRef.current.start();
      setIsRecording(true);
      requestAnimationFrame(checkForSilence);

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
      silenceStartRef.current = null;
      recordingStartRef.current = null;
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
    return () => {
      if (mediaRecorderRef.current && isRecording) {
        mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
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
            className={`p-2 rounded-full transition-all duration-200 ${
              isRecording 
                ? "bg-[#C9082A] animate-pulse" 
                : "bg-[#17408B]"
            } text-white hover:opacity-90 disabled:opacity-50`}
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