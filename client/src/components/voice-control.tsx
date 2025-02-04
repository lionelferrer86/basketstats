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

  useEffect(() => {
    if (typeof window !== "undefined" && "webkitSpeechRecognition" in window) {
      const recognition = new window.webkitSpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        const command = event.results[event.results.length - 1][0].transcript.toLowerCase();
        console.log("Voice command:", command);

        if (command.includes("scores")) {
          const match = command.match(/player (\d+) scores (2|3)/);
          if (match) {
            const [_, playerId, points] = match;
            addEvent.mutate({
              playerId: parseInt(playerId),
              eventType: `Scored ${points} points`,
              points: parseInt(points)
            });
          }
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
      toast({ title: "Control de voz activado - prueba diciendo 'player 1 scores 2' o 'player 1 scores 3'" });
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
          ? "Escuchando comandos... Prueba diciendo 'player 1 scores 2' o 'player 1 scores 3'"
          : "Haz clic en el micrófono para iniciar el control de voz"
        }
      </div>
    </Card>
  );
}