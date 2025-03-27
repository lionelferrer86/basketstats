import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

export default function Login() {
  const [password, setPassword] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const { login } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);

    try {
      const success = await login(password);

      if (success) {
        toast({
          title: "Autenticación exitosa",
          description:
            "Bienvenido a la aplicación de estadísticas de baloncesto",
        });

        // Agregar un pequeño retraso para asegurar que la autenticación se actualice
        setTimeout(() => {
          setLocation("/");
        }, 500);
      } else {
        toast({
          title: "Error de autenticación",
          description: "La contraseña es incorrecta o no se ha configurado correctamente en el servidor",
          variant: "destructive",
        });
        setIsLoggingIn(false);
      }
    } catch (error) {
      console.error('Error de inicio de sesión:', error);
      toast({
        title: "Error de conexión",
        description: "No se pudo conectar con el servidor. Verifica tu conexión a internet o contacta al administrador.",
        variant: "destructive",
      });
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="flex h-screen items-center justify-center bg-gray-50 dark:bg-gray-900 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold text-center">
            Estadisticas LBM
          </CardTitle>
          <CardDescription className="text-center">
            Ingresa la contraseña para acceder al sistema
            {import.meta.env.DEV && (
              <div className="mt-2 text-yellow-600 dark:text-yellow-400 text-sm">
                En entorno de desarrollo, puedes usar: basquetlbm2024
              </div>
            )}
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Input
                id="password"
                type="password"
                placeholder="Contraseña"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button type="submit" className="w-full" disabled={isLoggingIn}>
              {isLoggingIn ? "Autenticando..." : "Ingresar"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
