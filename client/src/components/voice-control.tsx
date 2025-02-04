import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Mic, MicOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

export function VoiceControl() {
  const [isListening, setIsListening] = useState(false);
  const [recognition, setRecognition] = useState<any>(null);
  const { toast } = useToast();

  const addEvent = useMutation({
    mutationFn: async (event: { playerId: number; eventType: string; points?: number; rebounds?: number }) => {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event),
      });
      if (!res.ok) throw new Error("Failed to add event");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      queryClient.invalidateQueries({ queryKey: ["/api/players"] });
      toast({ title: "Evento registrado correctamente" });
    },
    onError: () => {
      toast({
        title: "Error al registrar evento",
        variant: "destructive"
      });
    }
  });

  const interpretCommand = useMutation({
    mutationFn: async (command: string) => {
      const res = await fetch("/api/interpret-command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command }),
      });
      if (!res.ok) throw new Error("Failed to interpret command");
      return res.json();
    },
    onSuccess: (data) => {
      if (data) {
        addEvent.mutate(data);
      } else {
        toast({
          title: "Comando no reconocido",
          description: "Intenta describir la acción del jugador de otra manera",
          variant: "destructive"
        });
      }
    },
    onError: () => {
      toast({
        title: "Error al interpretar el comando",
        description: "Hubo un problema al procesar el comando de voz",
        variant: "destructive"
      });
    }
  });

  useEffect(() => {
    if (typeof window !== "undefined" && "webkitSpeechRecognition" in window) {
      const recognition = new window.webkitSpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'es-ES';

      recognition.onresult = async (event: any) => {
        const lastResult = Array.from(event.results).pop();
        if (lastResult && lastResult.isFinal) {
          const command = lastResult[0].transcript;
          console.log("Comando recibido:", command);
          interpretCommand.mutate(command);
        }
      };

      setRecognition(recognition);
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

    if (isListening) {
      recognition.stop();
      toast({ title: "Control de voz desactivado" });
    } else {
      recognition.start();
      toast({ 
        title: "Control de voz activado",
        description: "Puedes describir las acciones del juego naturalmente.\nPor ejemplo:\n- 'El número 5 hizo una canasta de dos'\n- 'Smith atrapó el rebote'"
      });
    }
    setIsListening(!isListening);
  };

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Control de Voz</h2>
        <button
          onClick={toggleListening}
          className={`p-2 rounded-full ${
            isListening ? "bg-[#C9082A]" : "bg-[#17408B]"
          } text-white hover:opacity-90 transition-opacity`}
        >
          {isListening ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6" />}
        </button>
      </div>

      <div className="mt-4 text-sm text-gray-500">
        {isListening 
          ? "Escuchando... Describe las acciones del juego naturalmente"
          : "Haz clic en el micrófono para activar el control de voz"
        }
      </div>
    </Card>
  );
}