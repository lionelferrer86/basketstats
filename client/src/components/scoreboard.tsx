import { Card } from "@/components/ui/card";
import { useTeamNames } from "@/contexts/TeamContext";
import { TeamStatsDialog } from "./team-stats-dialog";
import { motion, AnimatePresence } from "framer-motion";
import type { Player as GamePlayer, Game } from "@shared/schema";
import { AlertTriangle, Mic, MicOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { useState, useEffect } from "react";

interface ScoreboardProps {
  game: Game;
  players: GamePlayer[];
  showStats: boolean;
  setShowStats: (show: boolean) => void;
  onStartRecording?: (team: 'home' | 'away') => void;
}

export function Scoreboard({ 
  game,
  players,
  showStats,
  setShowStats,
  onStartRecording
}: ScoreboardProps) {
  const { teamNames } = useTeamNames();
  const { userRole } = useAuth();
  const isAdmin = userRole === UserRole.ADMIN;
  const isGameActive = game.status === "in_progress";

  const homeInBonus = game.homeFoulsInQuarter >= 5;
  const awayInBonus = game.awayFoulsInQuarter >= 5;
  
  // Estados para controlar si los equipos están grabando
  const [isHomeRecording, setIsHomeRecording] = useState(false);
  const [isAwayRecording, setIsAwayRecording] = useState(false);
  
  // Escuchar eventos de grabación iniciada y finalizada
  useEffect(() => {
    const handleRecordingStarted = (e: CustomEvent) => {
      const team = e.detail?.team;
      if (team === 'home') {
        setIsHomeRecording(true);
        setIsAwayRecording(false);
      } else if (team === 'away') {
        setIsAwayRecording(true);
        setIsHomeRecording(false);
      }
    };
    
    const handleRecordingStopped = () => {
      setIsHomeRecording(false);
      setIsAwayRecording(false);
    };
    
    window.addEventListener('voice-recording-started', handleRecordingStarted as EventListener);
    window.addEventListener('voice-recording-stopped', handleRecordingStopped as EventListener);
    
    return () => {
      window.removeEventListener('voice-recording-started', handleRecordingStarted as EventListener);
      window.removeEventListener('voice-recording-stopped', handleRecordingStopped as EventListener);
    };
  }, []);
  
  // Función para manejar el clic en los botones de grabación
  const handleRecordButtonClick = (team: 'home' | 'away') => {
    // Si ya está grabando para este equipo, emitir un evento para detener la grabación
    if ((team === 'home' && isHomeRecording) || (team === 'away' && isAwayRecording)) {
      const event = new CustomEvent('stop-voice-recording');
      window.dispatchEvent(event);
    } else {
      // Si no está grabando, iniciar la grabación
      if (onStartRecording) {
        onStartRecording(team);
      }
    }
  };

  return (
    <>
      <Card className="p-8 bg-white shadow-lg w-full">
        <div className="flex justify-between items-start">
          <div className="flex flex-col md:flex-row justify-between items-center flex-1">
            {/* Local Team - En dispositivos móviles: nombres y puntuación a la izquierda, botones a la derecha */}
            <div className="w-full mb-6 md:mb-0 md:text-center md:flex-1">
              <div className="flex flex-row items-center md:justify-center gap-2">
                <h2 className="text-3xl font-bold text-[#C9082A] mb-2">{teamNames.home}</h2>
                {homeInBonus && (
                  <div className="relative">
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full"
                    />
                    <span title="Equipo en bonus">
                      <AlertTriangle className="w-6 h-6 text-red-500" />
                    </span>
                  </div>
                )}
              </div>
              
              <div className="flex flex-row items-center justify-between md:justify-center md:flex-col">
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
                
                {/* Botón de registro para equipo local - A la derecha en móvil */}
                {isAdmin && isGameActive && onStartRecording && (
                  <div className="md:mt-4 md:flex md:justify-center">
                    <Button
                      onClick={() => handleRecordButtonClick('home')}
                      className={`p-2 ml-4 md:ml-0 rounded flex items-center justify-center gap-2 text-white ${isHomeRecording ? 'animate-pulse' : ''}`}
                      style={{ 
                        backgroundColor: isHomeRecording ? "#ff5252" : "#C9082A",
                        boxShadow: isHomeRecording ? "0 0 15px rgba(201, 8, 42, 0.7)" : "none"
                      }}
                    >
                      {isHomeRecording ? (
                        <>
                          <MicOff className="h-5 w-5 animate-bounce" />
                          <span className="hidden md:inline">Detener grabación</span>
                          <span className="md:hidden">Detener</span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-5 w-5" />
                          <span className="hidden md:inline">Registrar evento</span>
                          <span className="md:hidden">Registrar</span>
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            </div>

            <div className="text-2xl font-bold px-8 hidden md:block">VS</div>
            
            {/* Línea divisoria horizontal en móvil */}
            <div className="w-full h-px bg-gray-300 my-4 md:hidden"></div>

            {/* Away Team - En dispositivos móviles: nombres y puntuación a la izquierda, botones a la derecha */}
            <div className="w-full md:text-center md:flex-1">
              <div className="flex flex-row items-center md:justify-center gap-2">
                <h2 className="text-3xl font-bold text-[#17408B] mb-2">{teamNames.away}</h2>
                {awayInBonus && (
                  <div className="relative">
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full"
                    />
                    <span title="Equipo en bonus">
                      <AlertTriangle className="w-6 h-6 text-red-500" />
                    </span>
                  </div>
                )}
              </div>
              
              <div className="flex flex-row items-center justify-between md:justify-center md:flex-col">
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
                
                {/* Botón de registro para equipo visitante - A la derecha en móvil */}
                {isAdmin && isGameActive && onStartRecording && (
                  <div className="md:mt-4 md:flex md:justify-center">
                    <Button
                      onClick={() => handleRecordButtonClick('away')}
                      className={`p-2 ml-4 md:ml-0 rounded flex items-center justify-center gap-2 text-white ${isAwayRecording ? 'animate-pulse' : ''}`}
                      style={{ 
                        backgroundColor: isAwayRecording ? "#3965c3" : "#17408B",
                        boxShadow: isAwayRecording ? "0 0 15px rgba(23, 64, 139, 0.7)" : "none"
                      }}
                    >
                      {isAwayRecording ? (
                        <>
                          <MicOff className="h-5 w-5 animate-bounce" />
                          <span className="hidden md:inline">Detener grabación</span>
                          <span className="md:hidden">Detener</span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-5 w-5" />
                          <span className="hidden md:inline">Registrar evento</span>
                          <span className="md:hidden">Registrar</span>
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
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