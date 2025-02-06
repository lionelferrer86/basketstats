import { Card } from "@/components/ui/card";
import { useTeamNames } from "@/contexts/TeamContext";
import { TeamStatsDialog } from "./team-stats-dialog";
import { motion, AnimatePresence } from "framer-motion";
import type { Player } from "@shared/schema";

interface ScoreboardProps {
  players: Player[];
  showStats: boolean;
  setShowStats: (show: boolean) => void;
}

export function Scoreboard({ players, showStats, setShowStats }: ScoreboardProps) {
  const { teamNames, selectedTeams } = useTeamNames();

  const getTeamScore = (team: "home" | "away") => {
    const teamId = team === "home" ? selectedTeams.home : selectedTeams.away;
    return players
      .filter(p => p.team === teamId?.toString())
      .reduce((sum, p) => sum + p.points, 0);
  };

  const homeScore = getTeamScore("home");
  const awayScore = getTeamScore("away");

  return (
    <Card className="p-8 bg-white shadow-lg w-full">
      <div className="flex justify-between items-center">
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

      <TeamStatsDialog
        isOpen={showStats}
        onClose={() => setShowStats(false)}
        players={players}
      />
    </Card>
  );
}