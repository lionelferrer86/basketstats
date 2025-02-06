import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Users, BarChart2, Trophy } from "lucide-react";

export function NavBar() {
  const [location] = useLocation();

  return (
    <div className="bg-white shadow-md py-2">
      <div className="container mx-auto px-4 flex justify-between items-center">
        <div className="flex gap-4">
          <Link href="/games">
            <Button
              variant={location === "/games" ? "default" : "outline"}
              className="flex items-center gap-2"
            >
              <Trophy className="h-4 w-4" />
              Partidos
            </Button>
          </Link>
          <Link href="/teams">
            <Button
              variant={location === "/teams" ? "default" : "outline"}
              className="flex items-center gap-2"
            >
              <Users className="h-4 w-4" />
              Administrar Equipos
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}