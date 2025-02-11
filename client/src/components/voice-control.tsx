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

interface CommandDebug {
  transcription: string;
  interpretation: any;
  status: 'pending' | 'success' | 'error';
  error?: string;
  audioBlob?: Blob;
}

export function VoiceControl() {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [commandDebug, setCommandDebug] = useState<CommandDebug | null>(null);
  const [showErrorDialog, setShowErrorDialog] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioBufferRef = useRef<Blob[]>([]);
  const recordingTimeoutRef = useRef<NodeJS.Timeout>();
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
      setErrorMessage(error.message);
      setShowErrorDialog(true);
      setCommandDebug(prev => prev ? { ...prev, status: 'error', error: error.message } : null);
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

      setCommandDebug({
        transcription: "Transcribiendo...",
        interpretation: null,
        status: 'pending',
        audioBlob
      });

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

      setCommandDebug(prev => ({
        ...prev!,
        transcription: transcription.text,
        status: 'pending'
      }));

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
        throw new Error(error.message);
      }

      const interpretation = await interpretResponse.json();

      if (!interpretation || !interpretation.playerId || !interpretation.eventType) {
        throw new Error("No se pudo interpretar la orden correctamente. Por favor, intenta de nuevo con más claridad.");
      }

      setCommandDebug(prev => prev ? { ...prev, interpretation } : null);

      const numericPlayerId = typeof interpretation.playerId === 'string'
        ? parseInt(interpretation.playerId)
        : interpretation.playerId;

      const player = players.find(p =>
        p.number === numericPlayerId &&
        p.team === (interpretation.team === 'home' ? selectedTeams.home?.toString() : selectedTeams.away?.toString())
      );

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
      setErrorMessage(error.message);
      setShowErrorDialog(true);
      setCommandDebug(prev => prev ? {
        ...prev,
        status: 'error',
        error: error.message
      } : null);
    } finally {
      setIsProcessing(false);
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
      audioBufferRef.current = [];

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm'
      });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioBufferRef.current.push(event.data);
        }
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
      mediaRecorderRef.current.start(100); // Capturar datos cada 100ms
      setIsRecording(true);

      // Detener la grabación después de 3 segundos
      recordingTimeoutRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === "recording") {
          stopRecording();
        }
      }, 3000);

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
    }

    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      setIsRecording(false);

      if (audioBufferRef.current.length > 0) {
        processAudioBuffer();
      }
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
      if (recordingTimeoutRef.current) {
        clearTimeout(recordingTimeoutRef.current);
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
              disabled={!activeGame || isProcessing}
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
              <div className="flex items-center justify-between">
                <span>Grabando{isProcessing ? " y procesando..." : "..."}</span>
                {isProcessing && <div className="animate-spin h-4 w-4 border-2 border-[#C9082A] border-t-transparent rounded-full" />}
              </div>
              <div className="w-full bg-gray-200 rounded-full h-1.5">
                <div
                  className="bg-[#C9082A] h-1.5 rounded-full transition-all duration-100"
                  style={{
                    width: isRecording ? "100%" : "0%",
                    transition: "width 3s linear"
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

      <Dialog open={showErrorDialog} onOpenChange={setShowErrorDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Error al procesar la orden</DialogTitle>
          </DialogHeader>
          <div className="p-4 text-red-600">
            {errorMessage}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}