import { useState, useEffect } from "react";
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

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        // Verificar si el navegador soporta reconocimiento de voz
        if ("webkitSpeechRecognition" in window) {
          const SpeechRecognition = (window as any).webkitSpeechRecognition;
          const recognition = new SpeechRecognition();

          recognition.continuous = false;
          recognition.interimResults = false;
          recognition.lang = 'es-ES';

          recognition.onstart = () => {
            console.log("Reconocimiento de voz iniciado");
            setIsListening(true);
          };

          recognition.onresult = (event: any) => {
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

          recognition.onerror = (event: any) => {
            console.error("Error en reconocimiento:", event);
            let errorMessage = "Hubo un problema al capturar el audio";

            if (event.error === 'not-allowed') {
              errorMessage = "No se otorgaron permisos para el micrófono";
            } else if (event.error === 'no-speech') {
              errorMessage = "No se detectó ningún comando de voz";
            }

            toast({
              title: "Error en el reconocimiento de voz",
              description: errorMessage,
              variant: "destructive"
            });
            setIsListening(false);
          };

          recognition.onend = () => {
            console.log("Reconocimiento de voz finalizado");
            setIsListening(false);
          };

          setRecognition(recognition);
        } else {
          console.error("El navegador no soporta reconocimiento de voz");
          toast({
            title: "Navegador no compatible",
            description: "Tu navegador no soporta el reconocimiento de voz",
            variant: "destructive"
          });
        }
      } catch (error) {
        console.error("Error al inicializar el reconocimiento de voz:", error);
        toast({
          title: "Error de inicialización",
          description: "No se pudo inicializar el reconocimiento de voz",
          variant: "destructive"
        });
      }
    }

    return () => {
      if (recognition) {
        recognition.stop();
      }
    };
  }, []);

  const toggleListening = () => {
    if (!recognition) {
      toast({
        title: "El reconocimiento de voz no está soportado en este navegador",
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
        recognition.start();
        toast({ 
          title: "Control de voz activado",
          description: `Puedes decir:\n- 'tres puntos para el 22 de ${teamNames.home}'\n- 'el 5 de ${teamNames.away} hace una canasta'\n- 'rebote para el 22 de ${teamNames.home}'`
        });
      }
    } catch (error) {
      console.error("Error al toggle reconocimiento:", error);
      toast({
        title: "Error al activar/desactivar el reconocimiento",
        description: "Hubo un problema con el control de voz",
        variant: "destructive"
      });
      setIsListening(false);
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
          >
            {isListening ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <div className="p-3 text-sm text-gray-500">
        {isListening 
          ? `Escuchando... Di por ejemplo:\n'3 puntos para el 22 de ${teamNames.home}' o 'rebote para el 22 de ${teamNames.away}'`
          : "Haz clic en el micrófono para activar el control de voz"
        }
      </div>
    </Card>
  );
}