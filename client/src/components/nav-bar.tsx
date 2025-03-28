import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Users, Trophy, LogOut, LogIn, ShieldCheck } from "lucide-react";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

export function NavBar() {
  const [location] = useLocation();
  const { logout, isAuthenticated, userRole } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const handleLogout = () => {
    logout();
    toast({
      title: "Sesión cerrada",
      description: "Has cerrado sesión correctamente"
    });
  };

  const handleLogin = () => {
    setLocation('/login');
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
          
          {/* Mostrar la opción de administrar equipos solo a los administradores */}
          {userRole === UserRole.ADMIN && (
            <Link href="/teams">
              <Button
                variant={location === "/teams" ? "default" : "outline"}
                className="flex items-center gap-2"
              >
                <Users className="h-4 w-4" />
                <span className="hidden md:inline">Administrar Equipos</span>
                <span className="md:hidden">Equipos</span>
              </Button>
            </Link>
          )}
        </div>
        
        <div className="flex items-center">
          {/* Mostrar indicador de rol de administrador (oculto en móvil) */}
          {userRole === UserRole.ADMIN && (
            <div className="hidden md:flex items-center gap-1 text-green-600 dark:text-green-400 mr-4">
              <ShieldCheck className="h-4 w-4" />
              <span className="text-sm">Admin</span>
            </div>
          )}
          
          {/* Mostrar botón de inicio/cierre de sesión según el estado */}
          {isAuthenticated ? (
            <Button 
              variant="ghost" 
              onClick={handleLogout}
              className="flex items-center gap-2 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </Button>
          ) : (
            <Button 
              variant="ghost" 
              onClick={handleLogin}
              className="flex items-center gap-2 text-blue-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950"
            >
              <LogIn className="h-4 w-4" />
              Iniciar sesión
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}