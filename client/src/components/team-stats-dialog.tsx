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
import { useTeamNames } from "@/contexts/TeamContext";
import type { Player } from "@shared/schema";

interface TeamStatsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  players: Player[];
}

interface TeamTableProps {
  players: Player[];
  teamName: string;
  teamColor: string;
}

function TeamTable({ players, teamName, teamColor }: TeamTableProps) {
  // Calcular totales
  const totals = players.reduce(
    (acc, player) => ({
      points: acc.points + player.points,
      twoPointShots: acc.twoPointShots + player.twoPointShots,
      threePointShots: acc.threePointShots + player.threePointShots,
      rebounds: acc.rebounds + player.rebounds,
      assists: acc.assists + player.assists,
    }),
    { points: 0, twoPointShots: 0, threePointShots: 0, rebounds: 0, assists: 0 }
  );

  return (
    <div className="space-y-2">
      <h3 className={`text-xl font-bold ${teamColor}`}>{teamName}</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Jugador</TableHead>
            <TableHead className="text-right">Puntos</TableHead>
            <TableHead className="text-right">Tiros 2P</TableHead>
            <TableHead className="text-right">Tiros 3P</TableHead>
            <TableHead className="text-right">Rebotes</TableHead>
            <TableHead className="text-right">Asistencias</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {players.map((player) => (
            <TableRow key={player.id}>
              <TableCell className="font-medium">
                #{player.number} {player.name}
              </TableCell>
              <TableCell className="text-right">{player.points}</TableCell>
              <TableCell className="text-right">{player.twoPointShots}</TableCell>
              <TableCell className="text-right">{player.threePointShots}</TableCell>
              <TableCell className="text-right">{player.rebounds}</TableCell>
              <TableCell className="text-right">{player.assists}</TableCell>
            </TableRow>
          ))}
          {/* Fila de totales */}
          <TableRow className="font-bold">
            <TableCell>TOTAL EQUIPO</TableCell>
            <TableCell className="text-right">{totals.points}</TableCell>
            <TableCell className="text-right">{totals.twoPointShots}</TableCell>
            <TableCell className="text-right">{totals.threePointShots}</TableCell>
            <TableCell className="text-right">{totals.rebounds}</TableCell>
            <TableCell className="text-right">{totals.assists}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}

export function TeamStatsDialog({ isOpen, onClose, players }: TeamStatsDialogProps) {
  const { teamNames } = useTeamNames();

  const homePlayers = players.filter(p => p.team === "home");
  const awayPlayers = players.filter(p => p.team === "away");

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[800px]">
        <DialogHeader>
          <DialogTitle>Estadísticas por Equipo</DialogTitle>
        </DialogHeader>
        <div className="space-y-6">
          <TeamTable 
            players={homePlayers} 
            teamName={teamNames.home}
            teamColor="text-[#C9082A]"
          />
          <TeamTable 
            players={awayPlayers} 
            teamName={teamNames.away}
            teamColor="text-[#17408B]"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}