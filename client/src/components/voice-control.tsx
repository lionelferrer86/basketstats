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
    if (typeof window !== "undefined" && "webkitSpeechRecognition" in window) {
      const recognition = new (window as any).webkitSpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'es-ES';

      recognition.onresult = async (event: any) => {
        const lastResult = Array.from(event.results).pop();
        if (lastResult && lastResult.isFinal) {
          const command = lastResult[0].transcript.trim();
          console.log("Comando recibido:", command);

          recognition.stop();
          setIsListening(false);

          if (command) {
            interpretCommand.mutate(command);
          }
        }
      };

      recognition.onerror = (event: any) => {
        console.error("Error en reconocimiento:", event);
        toast({
          title: "Error en el reconocimiento de voz",
          description: "Hubo un problema al capturar el audio",
          variant: "destructive"
        });
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      setRecognition(recognition);

      return () => {
        if (recognition) {
          recognition.stop();
          recognition.onresult = null;
          recognition.onerror = null;
          recognition.onend = null;
        }
      };
    }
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
    setIsListening(!isListening);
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