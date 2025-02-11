import { useState, useEffect, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Mic, MicOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useTeamNames } from "@/contexts/TeamContext";
import type { Game } from "@shared/schema";

export function VoiceControl() {
  const [isListening, setIsListening] = useState(false);
  const [recognition, setRecognition] = useState<any>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const retryCountRef = useRef(0);
  const maxRetries = 3;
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
    mutationFn: async (event: { playerId: number; eventType: string; points?: number; rebounds?: number; assists?: number; team?: string }) => {
      if (!activeGame) {
        throw new Error("No hay un juego activo");
      }

      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...event,
          team: event.team || selectedTeams.home?.toString(),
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

  const interpretCommand = useMutation({
    mutationFn: async (command: string) => {
      const res = await fetch("/api/interpret-command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          command,
          teamNames 
        }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: (data) => {
      if (data) {
        addEvent.mutate(data);
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Error al interpretar el comando",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Verificar permisos del micrófono
  const checkMicrophonePermission = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      setHasPermission(true);
      return true;
    } catch (error) {
      console.error("Error al verificar permisos del micrófono:", error);
      setHasPermission(false);
      return false;
    }
  };

  const initializeRecognition = () => {
    if (!("webkitSpeechRecognition" in window)) {
      throw new Error("Tu navegador no soporta el reconocimiento de voz");
    }

    const SpeechRecognition = (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();

    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'es-ES';

    recognition.onstart = () => {
      console.log("Reconocimiento de voz iniciado");
      setIsListening(true);
      retryCountRef.current = 0; // Reiniciar contador de intentos al iniciar exitosamente
      setIsReconnecting(false);
    };

    recognition.onresult = (event: { results: SpeechRecognitionResultList }) => {
      console.log("Resultado recibido:", event);
      const results = Array.from(event.results);
      if (results.length > 0) {
        const lastResult = results[results.length - 1];
        if (lastResult.isFinal) {
          const command = lastResult[0].transcript.trim();
          console.log("Comando recibido:", command);

          if (command) {
            interpretCommand.mutate(command);
          }
        }
      }
    };

    recognition.onerror = (event: { error: string }) => {
      console.error("Error en reconocimiento:", event);
      let errorMessage = "Hubo un problema al capturar el audio";

      switch (event.error) {
        case 'not-allowed':
          errorMessage = "No se otorgaron permisos para el micrófono";
          setIsListening(false);
          break;
        case 'no-speech':
          errorMessage = "No se detectó ningún comando de voz";
          setIsListening(false);
          break;
        case 'audio-capture':
          errorMessage = "No se pudo acceder al micrófono";
          setIsListening(false);
          break;
        case 'network':
          retryCountRef.current += 1;
          if (retryCountRef.current <= maxRetries) {
            errorMessage = `Error de red al procesar el audio. Intento ${retryCountRef.current} de ${maxRetries}...`;
            setIsReconnecting(true);
            // Intentar reiniciar el reconocimiento después de un error de red con delay progresivo
            setTimeout(() => {
              if (recognition) {
                try {
                  recognition.start();
                } catch (error) {
                  console.error("Error al reiniciar el reconocimiento:", error);
                  setIsListening(false);
                  setIsReconnecting(false);
                }
              }
            }, 2000 * retryCountRef.current); // Incrementar el delay con cada intento
          } else {
            errorMessage = "Se alcanzó el límite de intentos de reconexión. Por favor, intenta de nuevo más tarde.";
            setIsListening(false);
            setIsReconnecting(false);
          }
          break;
        default:
          errorMessage = `Error: ${event.error}`;
          setIsListening(false);
      }

      toast({
        title: "Error en el reconocimiento de voz",
        description: errorMessage,
        variant: "destructive"
      });
    };

    recognition.onend = () => {
      console.log("Reconocimiento de voz finalizado");
      if (!isReconnecting) {
        setIsListening(false);
      }
    };

    return recognition;
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const setupRecognition = async () => {
        try {
          // Verificar permisos del micrófono
          const hasPermission = await checkMicrophonePermission();
          if (!hasPermission) {
            throw new Error("No se otorgaron permisos para el micrófono");
          }

          const recognition = initializeRecognition();
          setRecognition(recognition);
        } catch (error: any) {
          console.error("Error al inicializar el reconocimiento de voz:", error);
          toast({
            title: "Error de inicialización",
            description: error.message || "No se pudo inicializar el reconocimiento de voz",
            variant: "destructive"
          });
          setIsListening(false);
        }
      };

      setupRecognition();
    }

    return () => {
      if (recognition) {
        recognition.stop();
      }
    };
  }, []);

  const toggleListening = async () => {
    if (!recognition) {
      toast({
        title: "El reconocimiento de voz no está disponible",
        description: "Tu navegador no soporta esta funcionalidad o no se ha podido inicializar",
        variant: "destructive"
      });
      return;
    }

    if (!activeGame) {
      toast({
        title: "No hay un juego activo",
        description: "Inicia un juego desde la página de partidos",
        variant: "destructive"
      });
      return;
    }

    try {
      if (isListening) {
        recognition.stop();
        toast({ title: "Control de voz desactivado" });
      } else {
        // Verificar permisos antes de iniciar
        const hasPermission = await checkMicrophonePermission();
        if (!hasPermission) {
          throw new Error("No se otorgaron permisos para el micrófono");
        }

        retryCountRef.current = 0; // Reiniciar contador de intentos
        recognition.start();
        toast({ 
          title: "Control de voz activado",
          description: `Puedes decir:\n- 'tres puntos para el 22 de ${teamNames.home}'\n- 'el 5 de ${teamNames.away} hace una canasta'\n- 'rebote para el 22 de ${teamNames.home}'`
        });
      }
    } catch (error: any) {
      console.error("Error al toggle reconocimiento:", error);
      toast({
        title: "Error al activar/desactivar el reconocimiento",
        description: error.message || "Hubo un problema con el control de voz",
        variant: "destructive"
      });
      setIsListening(false);
      setIsReconnecting(false);
    }
  };

  return (
    <Card className="h-auto">
      <div className="p-3 border-b">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Control de Voz</h2>
          <button
            onClick={toggleListening}
            className={`p-2 rounded-full ${
              isListening ? "bg-[#C9082A]" : "bg-[#17408B]"
            } text-white hover:opacity-90 transition-opacity`}
            disabled={isReconnecting}
          >
            {isListening ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <div className="p-3 text-sm text-gray-500">
        {isListening 
          ? isReconnecting
            ? "Reconectando el servicio de voz..."
            : `Escuchando... Di por ejemplo:\n'3 puntos para el 22 de ${teamNames.home}' o 'rebote para el 22 de ${teamNames.away}'`
          : "Haz clic en el micrófono para activar el control de voz"
        }
      </div>
    </Card>
  );
}