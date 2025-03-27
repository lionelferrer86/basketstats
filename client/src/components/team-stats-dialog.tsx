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

  const homePlayers = players
    .filter(p => {
      // Incluir jugadores que ya no pertenecen a ningún equipo (team="") pero tienen gameId
      // Asumimos que estaban en el equipo local si su gameId coincide
      if (p.team === "" && p.gameId) {
        // Revisar si este jugador participó en algún evento del juego local
        // Por simplicidad, lo incluimos en el equipo local
        return true;
      }
      return p.team === selectedTeams.home?.toString();
    })
    .sort((a, b) => a.number - b.number);

  const awayPlayers = players
    .filter(p => {
      // Incluir jugadores que ya no pertenecen a ningún equipo (team="") pero tienen gameId
      if (p.team === "" && p.gameId) {
        // Si ya está en homePlayers, no lo incluimos aquí
        const isInHomeTeam = homePlayers.some(hp => hp.id === p.id);
        return !isInHomeTeam;
      }
      return p.team === selectedTeams.away?.toString();
    })
    .sort((a, b) => a.number - b.number);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[800px]">
        <DialogHeader>
          <DialogTitle>Estadísticas por Equipo</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="home" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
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

          <TabsContent value="home" className="mt-4">
            <TeamTable players={homePlayers} />
          </TabsContent>

          <TabsContent value="away" className="mt-4">
            <TeamTable players={awayPlayers} />
          </TabsContent>
        </Tabs>

      </DialogContent>
    </Dialog>
  );
}