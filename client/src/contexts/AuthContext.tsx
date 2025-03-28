import { createContext, useState, useContext, useEffect, ReactNode } from 'react';

// Definir roles de usuario
export enum UserRole {
  GUEST = "guest",
  ADMIN = "admin"
}

interface AuthContextType {
  isAuthenticated: boolean;
  login: (password: string) => Promise<boolean>;
  logout: () => void;
  isLoading: boolean;
  userRole: UserRole;
  canEdit: boolean; // Helper para verificar permisos de edición
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [userRole, setUserRole] = useState<UserRole>(UserRole.GUEST);

  // Al iniciar, verificar si existe un token en localStorage
  useEffect(() => {
    const checkAuth = () => {
      const token = localStorage.getItem('auth_token');
      if (token) {
        setIsAuthenticated(true);
        setUserRole(UserRole.ADMIN);
      } else {
        setIsAuthenticated(false);
        setUserRole(UserRole.GUEST);
      }
      setIsLoading(false);
    };
    
    checkAuth();
  }, []);

  const login = async (password: string): Promise<boolean> => {
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password }),
      });

      if (!response.ok) {
        return false;
      }

      const data = await response.json();
      
      // Almacenar token en localStorage
      localStorage.setItem('auth_token', data.token);
      setIsAuthenticated(true);
      setUserRole(UserRole.ADMIN);
      return true;
    } catch (error) {
      console.error('Error during login:', error);
      return false;
    }
  };

  const logout = () => {
    localStorage.removeItem('auth_token');
    setIsAuthenticated(false);
    setUserRole(UserRole.GUEST);
  };

  // Helper para verificar permisos de edición
  const canEdit = userRole === UserRole.ADMIN;

  return (
    <AuthContext.Provider value={{ 
      isAuthenticated, 
      login, 
      logout, 
      isLoading,
      userRole,
      canEdit
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}