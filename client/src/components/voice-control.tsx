import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Mic, MicOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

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
    }
  });

  useEffect(() => {
    if (typeof window !== "undefined" && "webkitSpeechRecognition" in window) {
      const recognition = new webkitSpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      
      recognition.onresult = (event) => {
        const command = event.results[event.results.length - 1][0].transcript.toLowerCase();
        
        // Example commands:
        // "player 23 scores 2 points"
        // "player 10 gets a rebound"
        // "player 5 assists"
        
        if (command.includes("scores")) {
          const match = command.match(/player (\d+) scores (\d+)/);
          if (match) {
            const [_, playerId, points] = match;
            addEvent.mutate({
              playerId: parseInt(playerId),
              eventType: `Scored ${points} points`,
              points: parseInt(points)
            });
          }
        }
        // Add more command parsing as needed
      };

      setRecognition(recognition);
    }
  }, []);

  const toggleListening = () => {
    if (!recognition) {
      toast({
        title: "Voice recognition not supported",
        variant: "destructive"
      });
      return;
    }

    if (isListening) {
      recognition.stop();
    } else {
      recognition.start();
    }
    setIsListening(!isListening);
  };

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Voice Control</h2>
        <button
          onClick={toggleListening}
          className={`p-2 rounded-full ${
            isListening ? "bg-[#C9082A]" : "bg-[#17408B]"
          } text-white`}
        >
          {isListening ? <Mic /> : <MicOff />}
        </button>
      </div>
      
      <div className="mt-4 text-sm text-gray-500">
        {isListening 
          ? "Listening for commands..."
          : "Click the microphone to start voice control"
        }
      </div>
    </Card>
  );
}
