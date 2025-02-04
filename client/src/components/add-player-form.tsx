import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

export function AddPlayerForm() {
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [team, setTeam] = useState("home");
  const { toast } = useToast();

  const addPlayer = useMutation({
    mutationFn: async (player: { name: string; number: number; team: string }) => {
      const res = await fetch("/api/players", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(player),
      });
      if (!res.ok) throw new Error("Failed to add player");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/players"] });
      toast({ title: "Jugador añadido correctamente" });
      setName("");
      setNumber("");
    },
    onError: () => {
      toast({
        title: "Error al añadir jugador",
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
      team
    });
  };

  return (
    <Card className="p-4">
      <h2 className="text-xl font-bold mb-4">Añadir Jugador</h2>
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

        <div>
          <label className="block text-sm font-medium mb-1">
            Equipo
          </label>
          <Select value={team} onValueChange={setTeam}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Selecciona el equipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="home">Local</SelectItem>
              <SelectItem value="away">Visitante</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <button
          type="submit"
          className="w-full px-4 py-2 bg-[#C9082A] text-white rounded shadow-md hover:bg-opacity-90 transition-colors font-semibold"
        >
          Añadir Jugador
        </button>
      </form>
    </Card>
  );
}