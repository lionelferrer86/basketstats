import { useState, useRef, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Mic, MicOff } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useTeamNames } from "@/contexts/TeamContext";
import type { Game, Player } from "@shared/schema";

// No necesitamos el polyfill ya que usaremos la API nativa

interface CommandDebug {
  transcription: string;
  interpretation: any;
  status: 'pending' | 'success' | 'error';
  error?: string;
  audioBlob?: Blob;
}

export function VoiceControl() {
  const [isRecording, setIsRecording] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [commandDebug, setCommandDebug] = useState<CommandDebug | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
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

      console.log("Creando evento con datos:", {
        playerId,
        team,
        eventType,
        points,
        rebounds,
        assists,
        gameId: activeGame.id
      });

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
      setCommandDebug(prev => prev ? { ...prev, status: 'success' } : null);
    },
    onError: (error: Error) => {
      console.error("Error en addEvent:", error);
      toast({
        title: "Error al registrar evento",
        description: error.message,
        variant: "destructive"
      });
      setCommandDebug(prev => prev ? { ...prev, status: 'error', error: error.message } : null);
    }
  });

  const processAudioCommand = async (audioBlob: Blob) => {
    try {
      console.log("Iniciando procesamiento de audio, tamaño:", audioBlob.size);
      const formData = new FormData();
      formData.append('file', audioBlob, 'audio.webm');
      formData.append('model', 'whisper-1');
      formData.append('language', 'es');
      formData.append('response_format', 'json');

      setCommandDebug({
        transcription: "Transcribiendo...",
        interpretation: null,
        status: 'pending',
        audioBlob
      });

      console.log("Enviando audio a OpenAI para transcripción...");
      const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_OPENAI_API_KEY}`.trim(),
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

      setCommandDebug(prev => ({
        ...prev!,
        transcription: transcription.text,
        status: 'pending'
      }));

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

      setCommandDebug(prev => prev ? { ...prev, interpretation } : null);

      if (!interpretation) {
        throw new Error("No se pudo interpretar el comando de voz");
      }

      if (!interpretation.playerId || !interpretation.team || !interpretation.eventType) {
        console.error("Interpretación incompleta:", interpretation);
        throw new Error("La interpretación no contiene toda la información necesaria");
      }

      const numericPlayerId = typeof interpretation.playerId === 'string'
        ? parseInt(interpretation.playerId)
        : interpretation.playerId;

      const player = players.find(p =>
        p.number === numericPlayerId &&
        p.team === (interpretation.team === 'home' ? selectedTeams.home?.toString() : selectedTeams.away?.toString())
      );

      if (!player) {
        console.error("Jugador no encontrado:", {
          playerId: numericPlayerId,
          team: interpretation.team,
          availablePlayers: players
        });
        throw new Error(`No se encontró el jugador número ${numericPlayerId} en el equipo indicado`);
      }

      console.log("Jugador encontrado:", player);

      const teamId = interpretation.team === 'home' ?
        selectedTeams.home?.toString() :
        selectedTeams.away?.toString();

      if (!teamId) {
        throw new Error("Error al determinar el ID del equipo");
      }

      const eventData = {
        playerId: player.id,
        team: teamId,
        eventType: interpretation.eventType,
        points: interpretation.points,
        rebounds: interpretation.rebounds,
        assists: interpretation.assists
      };

      console.log("Enviando evento:", eventData);
      await addEvent.mutateAsync(eventData);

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
      setCommandDebug(prev => prev ? {
        ...prev,
        status: 'error',
        error: error.message
      } : null);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          sampleSize: 16,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      setHasPermission(true);
      audioChunksRef.current = [];

      // Create AudioContext for silence detection
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm'
      });

      console.log("MediaRecorder configurado con:", {
        mimeType: mediaRecorder.mimeType,
        state: mediaRecorder.state
      });

      let silenceStart: number | null = null;
      let recordingTimeout: NodeJS.Timeout;
      const SILENCE_THRESHOLD = -35; // dB - Ajustado para ser más sensible
      const SILENCE_DURATION = 500; // ms - Reducido para una detección más rápida
      const MIN_RECORDING_TIME = 300; // ms - Tiempo mínimo de grabación
      let recordingStartTime = Date.now();

      // Function to detect silence
      const detectSilence = () => {
        const dataArray = new Float32Array(analyser.frequencyBinCount);
        analyser.getFloatTimeDomainData(dataArray);

        // Calculate RMS value with mejor precisión
        let sumSquares = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sumSquares += dataArray[i] * dataArray[i];
        }
        const rms = Math.sqrt(sumSquares / dataArray.length);
        const db = 20 * Math.log10(Math.max(rms, 1e-10)); // Evitar log(0)

        // Log para debug
        console.log("Nivel de audio:", {
          rms: rms.toFixed(4),
          db: db.toFixed(1),
          isSilent: db < SILENCE_THRESHOLD
        });

        const currentTime = Date.now();
        const recordingDuration = currentTime - recordingStartTime;

        if (db < SILENCE_THRESHOLD) {
          if (!silenceStart) {
            silenceStart = currentTime;
          } else if (currentTime - silenceStart > SILENCE_DURATION && recordingDuration > MIN_RECORDING_TIME) {
            console.log("Silencio detectado por:", currentTime - silenceStart, "ms");
            console.log("Duración de la grabación:", recordingDuration, "ms");
            stopRecording();
            return;
          }
        } else {
          silenceStart = null;
        }

        if (mediaRecorderRef.current?.state === "recording") {
          requestAnimationFrame(detectSilence);
        }
      };

      mediaRecorder.ondataavailable = (event) => {
        console.log("Datos de audio disponibles:", event.data.size, "bytes");
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        console.log("MediaRecorder detenido, chunks:", audioChunksRef.current.length);
        const audioBlob = new Blob(audioChunksRef.current, {
          type: mediaRecorder.mimeType
        });
        console.log("Blob de audio creado:", audioBlob.size, "bytes");

        // Limpiar el timeout si existe
        if (recordingTimeout) {
          clearTimeout(recordingTimeout);
        }

        await processAudioCommand(audioBlob);

        // Cerrar el AudioContext
        audioContext.close();
      };

      mediaRecorder.onerror = (event) => {
        console.error("Error en MediaRecorder:", event);
        toast({
          title: "Error en la grabación",
          description: "Hubo un problema al grabar el audio",
          variant: "destructive"
        });
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorderRef.current.start();
      recordingStartTime = Date.now();
      setIsRecording(true);

      // Iniciar detección de silencio
      requestAnimationFrame(detectSilence);

      // Timeout de seguridad (2.5 segundos)
      recordingTimeout = setTimeout(() => {
        if (mediaRecorderRef.current?.state === "recording") {
          console.log("Tiempo máximo alcanzado, deteniendo grabación");
          stopRecording();
        }
      }, 2500);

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
    return () => {
      if (mediaRecorderRef.current && isRecording) {
        mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  return (
    <>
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

      <Dialog open={!!commandDebug} onOpenChange={() => setCommandDebug(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Debug del Comando de Voz
              {commandDebug?.status === 'success' && " ✅"}
              {commandDebug?.status === 'error' && " ❌"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <h3 className="font-medium mb-2">Audio grabado:</h3>
              {commandDebug?.audioBlob && (
                <audio controls src={URL.createObjectURL(commandDebug.audioBlob)} />
              )}
            </div>

            <div>
              <h3 className="font-medium mb-2">Transcripción:</h3>
              <div className="p-2 bg-gray-100 rounded">
                {commandDebug?.transcription}
              </div>
            </div>

            {commandDebug?.interpretation && (
              <div>
                <h3 className="font-medium mb-2">Interpretación:</h3>
                <div className="p-2 bg-gray-100 rounded">
                  <pre className="whitespace-pre-wrap">
                    {JSON.stringify(commandDebug.interpretation, null, 2)}
                  </pre>
                </div>
              </div>
            )}

            {commandDebug?.error && (
              <div>
                <h3 className="font-medium text-red-600 mb-2">Error:</h3>
                <div className="p-2 bg-red-50 text-red-600 rounded">
                  {commandDebug.error}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}