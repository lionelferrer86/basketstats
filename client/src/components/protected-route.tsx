import { ReactNode } from 'react';
import { useLocation } from 'wouter';
import { useAuth, UserRole } from '@/contexts/AuthContext';
import { Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AdminRouteProps {
  children: ReactNode;
}

// Esta ruta solo permite acceso a administradores
export function AdminRoute({ children }: AdminRouteProps) {
  const { userRole, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  // Redirigir al login si no es administrador
  if (!isLoading && userRole !== UserRole.ADMIN) {
    return (
      <div className="flex flex-col h-screen items-center justify-center gap-4 text-center p-4">
        <ShieldAlert className="h-12 w-12 text-destructive" />
        <h2 className="text-2xl font-bold">Acceso restringido</h2>
        <p className="text-gray-600 dark:text-gray-400 max-w-md">
          Esta sección requiere privilegios de administrador.
          Inicia sesión para continuar.
        </p>
        <div className="flex gap-4 mt-4">
          <Button variant="outline" onClick={() => setLocation('/')}>
            Volver al inicio
          </Button>
          <Button onClick={() => setLocation('/login')}>
            Iniciar sesión
          </Button>
        </div>
      </div>
    );
  }

  // Mostrar un loader mientras se verifica la autenticación
  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Si es administrador, mostrar el contenido protegido
  return <>{children}</>;
}

// Esta es la ruta principal que permite acceso a todos, pero con diferentes permisos
export function ProtectedRoute({ children }: AdminRouteProps) {
  const { isLoading } = useAuth();

  // Mostrar un loader mientras se verifica la autenticación
  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Permitir acceso a todos los usuarios (autenticados o no)
  return <>{children}</>;
}