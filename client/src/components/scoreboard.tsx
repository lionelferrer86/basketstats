import { Card } from "@/components/ui/card";
import { useTeamNames } from "@/contexts/TeamContext";
import { TeamStatsDialog } from "./team-stats-dialog";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Flag } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import type { Player as GamePlayer, Game } from "@shared/schema";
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
  game: Game;
  players: GamePlayer[];
  showStats: boolean;
  setShowStats: (show: boolean) => void;
}

export function Scoreboard({ game, players, showStats, setShowStats }: ScoreboardProps) {
  const { teamNames } = useTeamNames();
  const { toast } = useToast();
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);

  const isGameFinished = game.status === "finished";

  const finishGame = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/games/${game.id}/finish`, {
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
                  key={game.homeScore}
                  initial={{ y: -20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 20, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 300, damping: 25 }}
                  className="text-6xl font-bold"
                >
                  {game.homeScore}
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="text-2xl font-bold px-8">VS</div>

            {/* Away Team */}
            <div className="text-center flex-1">
              <h2 className="text-3xl font-bold text-[#17408B] mb-2">{teamNames.away}</h2>
              <AnimatePresence mode="wait">
                <motion.div
                  key={game.awayScore}
                  initial={{ y: -20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 20, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 300, damping: 25 }}
                  className="text-6xl font-bold"
                >
                  {game.awayScore}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Finish Game Button */}
          {!isGameFinished && (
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
              Resultado final: {teamNames.home} {game.homeScore} - {game.awayScore} {teamNames.away}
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