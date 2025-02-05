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

export function TeamStatsDialog({ isOpen, onClose, players }: TeamStatsDialogProps) {
  const { teamNames } = useTeamNames();

  const getTeamStats = (team: "home" | "away") => {
    const teamPlayers = players.filter(p => p.team === team);
    return {
      points: teamPlayers.reduce((sum, p) => sum + p.points, 0),
      twoPointShots: teamPlayers.reduce((sum, p) => sum + p.twoPointShots, 0),
      threePointShots: teamPlayers.reduce((sum, p) => sum + p.threePointShots, 0),
      rebounds: teamPlayers.reduce((sum, p) => sum + p.rebounds, 0),
      assists: teamPlayers.reduce((sum, p) => sum + p.assists, 0),
    };
  };

  const homeStats = getTeamStats("home");
  const awayStats = getTeamStats("away");

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Estadísticas del Partido</DialogTitle>
        </DialogHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[200px]">Estadística</TableHead>
              <TableHead className="text-[#C9082A]">{teamNames.home}</TableHead>
              <TableHead className="text-[#17408B]">{teamNames.away}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-medium">Puntos Totales</TableCell>
              <TableCell>{homeStats.points}</TableCell>
              <TableCell>{awayStats.points}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-medium">Tiros de 2 pts</TableCell>
              <TableCell>{homeStats.twoPointShots}</TableCell>
              <TableCell>{awayStats.twoPointShots}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-medium">Tiros de 3 pts</TableCell>
              <TableCell>{homeStats.threePointShots}</TableCell>
              <TableCell>{awayStats.threePointShots}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-medium">Rebotes</TableCell>
              <TableCell>{homeStats.rebounds}</TableCell>
              <TableCell>{awayStats.rebounds}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-medium">Asistencias</TableCell>
              <TableCell>{homeStats.assists}</TableCell>
              <TableCell>{awayStats.assists}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </DialogContent>
    </Dialog>
  );
}
