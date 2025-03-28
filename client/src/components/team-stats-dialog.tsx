import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTeamNames } from "@/contexts/TeamContext";
import type { Player } from "@shared/schema";

interface TeamStatsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  players: Player[];
}

function TeamTable({ players }: { players: Player[] }) {
  // Calculate totals
  const totals = players.reduce(
    (acc, player) => ({
      points: acc.points + (player.points || 0),
      twoPointShots: acc.twoPointShots + (player.twoPointShots || 0),
      threePointShots: acc.threePointShots + (player.threePointShots || 0),
      onePointShots: acc.onePointShots + (player.onePointShots || 0),
      rebounds: acc.rebounds + (player.rebounds || 0),
      assists: acc.assists + (player.assists || 0),
      blocks: acc.blocks + (player.blocks || 0),
      fouls: acc.fouls + (player.fouls || 0),
    }),
    { points: 0, twoPointShots: 0, threePointShots: 0, onePointShots: 0, rebounds: 0, assists: 0, blocks: 0, fouls: 0 }
  );

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Jugador</TableHead>
          <TableHead className="text-right">Puntos</TableHead>
          <TableHead className="text-right">Tiros 1P</TableHead>
          <TableHead className="text-right">Tiros 2P</TableHead>
          <TableHead className="text-right">Tiros 3P</TableHead>
          <TableHead className="text-right">Rebotes</TableHead>
          <TableHead className="text-right">Asistencias</TableHead>
          <TableHead className="text-right">Tapones</TableHead>
          <TableHead className="text-right">Faltas</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {players.map((player) => (
          <TableRow key={player.id}>
            <TableCell className="font-medium">
              #{player.number} {player.name}
            </TableCell>
            <TableCell className="text-right">{player.points || 0}</TableCell>
            <TableCell className="text-right">{player.onePointShots || 0}</TableCell>
            <TableCell className="text-right">{player.twoPointShots || 0}</TableCell>
            <TableCell className="text-right">{player.threePointShots || 0}</TableCell>
            <TableCell className="text-right">{player.rebounds || 0}</TableCell>
            <TableCell className="text-right">{player.assists || 0}</TableCell>
            <TableCell className="text-right">{player.blocks || 0}</TableCell>
            <TableCell className="text-right">{player.fouls || 0}</TableCell>
          </TableRow>
        ))}
        {/* Total row */}
        <TableRow className="font-bold bg-gray-50">
          <TableCell>TOTAL EQUIPO</TableCell>
          <TableCell className="text-right">{totals.points}</TableCell>
          <TableCell className="text-right">{totals.onePointShots}</TableCell>
          <TableCell className="text-right">{totals.twoPointShots}</TableCell>
          <TableCell className="text-right">{totals.threePointShots}</TableCell>
          <TableCell className="text-right">{totals.rebounds}</TableCell>
          <TableCell className="text-right">{totals.assists}</TableCell>
          <TableCell className="text-right">{totals.blocks}</TableCell>
          <TableCell className="text-right">{totals.fouls}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

export function TeamStatsDialog({ isOpen, onClose, players }: TeamStatsDialogProps) {
  const { teamNames, selectedTeams } = useTeamNames();

  // Verificar si tenemos los equipos seleccionados
  if (!selectedTeams?.home || !selectedTeams?.away) {
    return null;
  }

  // Identificar jugadores por equipo, incluyendo los eliminados
  const homePlayers = players
    .filter(p => {
      // Jugador normal asignado al equipo
      if (p.team === selectedTeams.home?.toString()) {
        return true;
      }
      
      // Jugador eliminado (team="") pero que participó en un juego
      if (p.team === "" && p.gameId) {
        // Si un jugador tiene gameId pero no tiene team, buscamos en qué equipo jugó
        // basándonos en si tiene estadísticas acumuladas
        if (p.points > 0 || p.rebounds > 0 || p.assists > 0 || p.blocks > 0 || p.fouls > 0) {
          // Incluir el jugador si su último equipo conocido fue el equipo local
          const team = p.team; // originalmente era un ID de equipo antes de ser ""
          return true; // Lo incluimos si tiene estadísticas, asumiendo que jugó para el equipo local
        }
      }
      return false;
    })
    .sort((a, b) => a.number - b.number);

  const awayPlayers = players
    .filter(p => {
      // Jugador normal asignado al equipo
      if (p.team === selectedTeams.away?.toString()) {
        return true;
      }
      
      // Jugador eliminado (team="") pero que participó en un juego
      if (p.team === "" && p.gameId) {
        // Incluimos al jugador eliminado solo si NO está en el equipo local
        // Esto es una aproximación ya que no tenemos forma directa de saber
        const isInHomeTeam = homePlayers.some(hp => hp.id === p.id);
        return !isInHomeTeam && (p.points > 0 || p.rebounds > 0 || p.assists > 0 || p.blocks > 0 || p.fouls > 0);
      }
      return false;
    })
    .sort((a, b) => a.number - b.number);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Estadísticas por Equipo</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="home" className="w-full">
          <TabsList className="grid w-full grid-cols-2 sticky top-0 z-10 bg-white">
            <TabsTrigger
              value="home"
              className="data-[state=active]:bg-[#C9082A] data-[state=active]:text-white"
            >
              {teamNames.home}
            </TabsTrigger>
            <TabsTrigger
              value="away"
              className="data-[state=active]:bg-[#17408B] data-[state=active]:text-white"
            >
              {teamNames.away}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="home" className="mt-4 overflow-x-auto">
            <div className="min-w-[600px]">
              <TeamTable players={homePlayers} />
            </div>
          </TabsContent>

          <TabsContent value="away" className="mt-4 overflow-x-auto">
            <div className="min-w-[600px]">
              <TeamTable players={awayPlayers} />
            </div>
          </TabsContent>
        </Tabs>

      </DialogContent>
    </Dialog>
  );
}