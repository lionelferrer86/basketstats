import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Mic, MicOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

interface VoiceCommandResult {
  playerId: number;
  eventType: string;
  points?: number;
  rebounds?: number;
}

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

  const processVoiceCommand = (command: string): VoiceCommandResult | null => {
    console.log("Comando de voz recibido:", command);
    command = command.toLowerCase().trim();

    // Convertir números en texto a dígitos
    const numberMap: { [key: string]: string } = {
      'uno': '1', 'dos': '2', 'tres': '3',
      'un': '1', 'una': '1',
      'one': '1', 'two': '2', 'three': '3'
    };

    // Reemplazar números en texto por dígitos
    Object.entries(numberMap).forEach(([text, digit]) => {
      command = command.replace(new RegExp(text, 'g'), digit);
    });

    console.log("Comando procesado:", command);

    // Patrones para puntos
    const pointsPatterns = [
      /jugador\s*(\d+)\s*anota\s*(2|3)\s*puntos/,
      /jugador\s*(\d+)\s*hace\s*(2|3)\s*puntos/,
      /jugador\s*(\d+)\s*(2|3)\s*puntos/
    ];

    // Patrones para rebotes
    const reboundPatterns = [
      /jugador\s*(\d+)\s*rebote/,
      /rebote\s*(?:para|del)\s*(?:el)?\s*jugador\s*(\d+)/,
      /jugador\s*(\d+)\s*captura\s*(?:el)?\s*rebote/
    ];

    // Verificar patrones de puntos
    for (const pattern of pointsPatterns) {
      const match = command.match(pattern);
      if (match) {
        console.log("Coincidencia encontrada para puntos:", match);
        const [_, playerId, points] = match;
        return {
          playerId: parseInt(playerId),
          eventType: `Anotación de ${points} puntos`,
          points: parseInt(points)
        };
      }
    }

    // Verificar patrones de rebotes
    for (const pattern of reboundPatterns) {
      const match = command.match(pattern);
      if (match) {
        console.log("Coincidencia encontrada para rebote:", match);
        const [_, playerId] = match;
        return {
          playerId: parseInt(playerId),
          eventType: "Capturó un rebote",
          rebounds: 1
        };
      }
    }

    console.log("No se encontró coincidencia para el comando");
    return null;
  };

  useEffect(() => {
    if (typeof window !== "undefined" && "webkitSpeechRecognition" in window) {
      const recognition = new window.webkitSpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'es-ES';

      recognition.onresult = (event: any) => {
        const lastResult = Array.from(event.results).pop();
        if (lastResult && lastResult.isFinal) {
          const command = lastResult[0].transcript;
          console.log("Procesando comando:", command);
          const result = processVoiceCommand(command);
          if (result) {
            console.log("Enviando evento:", result);
            addEvent.mutate(result);
          } else {
            toast({
              title: "Comando no reconocido",
              description: "Intenta diciendo: 'jugador 1 anota 2 puntos' o 'rebote para el jugador 1'",
              variant: "destructive"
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
      toast({ 
        title: "Control de voz activado",
        description: "Prueba diciendo:\n- 'jugador 1 anota 2 puntos'\n- 'rebote para el jugador 1'"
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
          ? "Escuchando comandos... Di por ejemplo:\n- 'jugador 1 anota 2 puntos'\n- 'rebote para el jugador 1'"
          : "Haz clic en el micrófono para activar el control de voz"
        }
      </div>
    </Card>
  );
}