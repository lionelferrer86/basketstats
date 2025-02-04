import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Mic, MicOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

declare global {
  interface Window {
    webkitSpeechRecognition: new () => SpeechRecognition;
  }
}

interface SpeechRecognitionEvent {
  results: {
    [key: number]: {
      [key: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: (event: SpeechRecognitionEvent) => void;
  start: () => void;
  stop: () => void;
}

export function VoiceControl() {
  const [isListening, setIsListening] = useState(false);
  const [recognition, setRecognition] = useState<SpeechRecognition | null>(null);
  const { toast } = useToast();

  const addEvent = useMutation({
    mutationFn: async (event: { playerId: number; eventType: string; points?: number }) => {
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

  const processVoiceCommand = (command: string) => {
    console.log("Comando de voz:", command);
    command = command.toLowerCase().trim();

    // Convertir números en texto a dígitos
    const numberMap: { [key: string]: string } = {
      'uno': '1', 'dos': '2', 'tres': '3',
      'one': '1', 'two': '2', 'three': '3'
    };

    // Reemplazar números en texto por dígitos
    Object.entries(numberMap).forEach(([text, digit]) => {
      command = command.replace(new RegExp(text, 'g'), digit);
    });

    // Intentar diferentes patrones de comando
    const patterns = [
      /jugador\s*(\d+)\s*anota\s*(2|3)\s*puntos/,
      /jugador\s*(\d+)\s*hace\s*(2|3)\s*puntos/,
      /jugador\s*(\d+)\s*(2|3)\s*puntos/
    ];

    for (const pattern of patterns) {
      const match = command.match(pattern);
      if (match) {
        const [_, playerId, points] = match;
        addEvent.mutate({
          playerId: parseInt(playerId),
          eventType: `Anotó ${points} puntos`,
          points: parseInt(points)
        });
        return;
      }
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined" && "webkitSpeechRecognition" in window) {
      const recognition = new window.webkitSpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'es-ES';

      recognition.onresult = (event) => {
        const lastResult = event.results[event.results.length - 1];
        if (lastResult.isFinal) {
          const command = lastResult[0].transcript;
          processVoiceCommand(command);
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
      toast({ title: "Control de voz activado - prueba diciendo 'jugador 1 anota 2 puntos' o 'jugador 1 anota 3 puntos'" });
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
          ? "Escuchando comandos... Prueba diciendo 'jugador 1 anota 2 puntos' o 'jugador 1 anota 3 puntos'"
          : "Haz clic en el micrófono para iniciar el control de voz"
        }
      </div>
    </Card>
  );
}