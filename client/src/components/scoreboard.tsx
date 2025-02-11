import { Card } from "@/components/ui/card";
import { useTeamNames } from "@/contexts/TeamContext";
import { TeamStatsDialog } from "./team-stats-dialog";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Flag } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import type { Player, Game } from "@shared/schema";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useState } from "react";

interface ScoreboardProps {
  players: Player[];
  showStats: boolean;
  setShowStats: (show: boolean) => void;
  gameId?: number;
}

export function Scoreboard({ players, showStats, setShowStats, gameId }: ScoreboardProps) {
  const { teamNames, selectedTeams } = useTeamNames();
  const { toast } = useToast();
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);

  const { data: games = [] } = useQuery<Game[]>({
    queryKey: ["/api/games"],
  });

  const currentGame = gameId ? games.find(g => g.id === gameId) : undefined;
  const isGameFinished = currentGame?.status === "finished";

  const finishGame = useMutation({
    mutationFn: async () => {
      if (!gameId) throw new Error("No game ID provided");

      const res = await fetch(`/api/games/${gameId}/finish`, {
        method: "POST",
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/games"] });
      toast({ title: "Partido finalizado correctamente" });
    },
    onError: (error: Error) => {
      toast({
        title: "Error al finalizar el partido",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const getTeamScore = (team: "home" | "away") => {
    const teamId = team === "home" ? selectedTeams.home : selectedTeams.away;
    return players
      .filter(p => p.team === teamId?.toString())
      .reduce((sum, p) => sum + p.points, 0);
  };

  const homeScore = getTeamScore("home");
  const awayScore = getTeamScore("away");

  return (
    <>
      <Card className="p-8 bg-white shadow-lg w-full">
        <div className="flex justify-between items-start">
          <div className="flex justify-between items-center flex-1">
            {/* Local Team */}
            <div className="text-center flex-1">
              <h2 className="text-3xl font-bold text-[#C9082A] mb-2">{teamNames.home}</h2>
              <AnimatePresence mode="wait">
                <motion.div
                  key={homeScore}
                  initial={{ y: -20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 20, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 300, damping: 25 }}
                  className="text-6xl font-bold"
                >
                  {homeScore}
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="text-2xl font-bold px-8">VS</div>

            {/* Away Team */}
            <div className="text-center flex-1">
              <h2 className="text-3xl font-bold text-[#17408B] mb-2">{teamNames.away}</h2>
              <AnimatePresence mode="wait">
                <motion.div
                  key={awayScore}
                  initial={{ y: -20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 20, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 300, damping: 25 }}
                  className="text-6xl font-bold"
                >
                  {awayScore}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Finish Game Button */}
          {gameId && !isGameFinished && (
            <Button
              variant="destructive"
              className="ml-8"
              onClick={() => setShowFinishConfirm(true)}
            >
              <Flag className="w-4 h-4 mr-2" />
              Finalizar Partido
            </Button>
          )}
        </div>

        <TeamStatsDialog
          isOpen={showStats}
          onClose={() => setShowStats(false)}
          players={players}
        />
      </Card>

      {/* Confirmation Dialog */}
      <AlertDialog open={showFinishConfirm} onOpenChange={setShowFinishConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Finalizar el partido?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. Una vez finalizado el partido, no se podrán registrar más eventos.
              {"\n"}
              Resultado final: {teamNames.home} {homeScore} - {awayScore} {teamNames.away}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                finishGame.mutate();
                setShowFinishConfirm(false);
              }}
            >
              Finalizar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}