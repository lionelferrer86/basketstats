import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

interface AddPlayerFormProps {
  currentTeam: number;
  teamName: string;
  teamColor: string;
  onClose?: () => void;
}

export function AddPlayerForm({ currentTeam, teamName, teamColor, onClose }: AddPlayerFormProps) {
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const { toast } = useToast();

  const addPlayer = useMutation({
    mutationFn: async (player: { name: string; number: number; team: string }) => {
      const token = localStorage.getItem('auth_token');
      const res = await fetch("/api/players", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": token ? `Bearer ${token}` : '' 
        },
        body: JSON.stringify(player),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/players"] });
      toast({ title: "Jugador añadido correctamente" });
      setName("");
      setNumber("");
      if (onClose) onClose();
    },
    onError: (error: Error) => {
      toast({
        title: "Error al añadir jugador",
        description: error.message,
        variant: "destructive"
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !number) {
      toast({
        title: "Por favor completa todos los campos",
        variant: "destructive"
      });
      return;
    }
    addPlayer.mutate({
      name,
      number: parseInt(number),
      team: currentTeam.toString() 
    });
  };

  return (
    <Card className="p-4">
      <h2 className="text-xl font-bold mb-4">Añadir Jugador a {teamName}</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">
            Nombre del Jugador
          </label>
          <Input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre"
            className="w-full"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">
            Número
          </label>
          <Input
            type="number"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="23"
            min="0"
            max="99"
            className="w-full"
          />
        </div>

        <button
          type="submit"
          className={`w-full px-4 py-2 text-white rounded shadow-md hover:bg-opacity-90 transition-colors font-semibold`}
          style={{ backgroundColor: teamColor }}
        >
          Añadir Jugador
        </button>
      </form>
    </Card>
  );
}