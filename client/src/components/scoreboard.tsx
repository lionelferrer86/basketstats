import { Card } from "@/components/ui/card";
import { useTeamNames } from "@/contexts/TeamContext";
import { TeamStatsDialog } from "./team-stats-dialog";
import { motion, AnimatePresence } from "framer-motion";
import type { Player as GamePlayer, Game } from "@shared/schema";
import { AlertTriangle } from "lucide-react";

interface ScoreboardProps {
  game: Game;
  players: GamePlayer[];
  showStats: boolean;
  setShowStats: (show: boolean) => void;
}

export function Scoreboard({ game, players, showStats, setShowStats }: ScoreboardProps) {
  const { teamNames } = useTeamNames();

  const homeInBonus = game.homeFoulsInQuarter >= 5;
  const awayInBonus = game.awayFoulsInQuarter >= 5;

  return (
    <>
      <Card className="p-8 bg-white shadow-lg w-full">
        <div className="flex justify-between items-start">
          <div className="flex justify-between items-center flex-1">
            {/* Local Team */}
            <div className="text-center flex-1">
              <div className="flex items-center justify-center gap-2">
                <h2 className="text-3xl font-bold text-[#C9082A] mb-2">{teamNames.home}</h2>
                {homeInBonus && (
                  <div className="relative">
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full"
                    />
                    <AlertTriangle 
                      className="w-6 h-6 text-red-500" 
                      title="Equipo en bonus"
                    />
                  </div>
                )}
              </div>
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
              <div className="flex items-center justify-center gap-2">
                <h2 className="text-3xl font-bold text-[#17408B] mb-2">{teamNames.away}</h2>
                {awayInBonus && (
                  <div className="relative">
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full"
                    />
                    <AlertTriangle 
                      className="w-6 h-6 text-red-500" 
                      title="Equipo en bonus"
                    />
                  </div>
                )}
              </div>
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
        </div>

        <TeamStatsDialog
          isOpen={showStats}
          onClose={() => setShowStats(false)}
          players={players}
        />
      </Card>
    </>
  );
}