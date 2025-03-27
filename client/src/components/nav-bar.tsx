import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Users, Trophy, LogOut } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

export function NavBar() {
  const [location] = useLocation();
  const { logout } = useAuth();
  const { toast } = useToast();

  const handleLogout = () => {
    logout();
    toast({
      title: "Sesión cerrada",
      description: "Has cerrado sesión correctamente"
    });
  };

  return (
    <div className="bg-white shadow-md py-2 dark:bg-gray-900">
      <div className="container mx-auto px-4 flex justify-between items-center">
        <div className="flex gap-4">
          <Link href="/">
            <Button
              variant={location === "/" ? "default" : "outline"}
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
        <Button 
          variant="ghost" 
          onClick={handleLogout}
          className="flex items-center gap-2 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950"
        >
          <LogOut className="h-4 w-4" />
          Cerrar sesión
        </Button>
      </div>
    </div>
  );
}