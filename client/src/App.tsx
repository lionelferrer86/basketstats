import { Switch, Route } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TeamProvider } from "@/contexts/TeamContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { NavBar } from "@/components/nav-bar";
import { ProtectedRoute, AdminRoute } from "@/components/protected-route";
import Games from "@/pages/games";
import GameView from "@/pages/game-view";
import Teams from "@/pages/teams";
import NotFound from "@/pages/not-found";
import Login from "@/pages/login";
import Home from "@/pages/home";

function Router() {
  return (
    <div>
      <Switch>
        {/* Página de login accesible para todos */}
        <Route path="/login" component={Login} />
        
        {/* Página principal - Listado de partidos (público, pero con funcionalidad limitada) */}
        <Route path="/">
          {() => (
            <ProtectedRoute>
              <NavBar />
              <Games />
            </ProtectedRoute>
          )}
        </Route>
        
        {/* Detalle de partido - público, pero con funcionalidad limitada */}
        <Route path="/games/:id">
          {(params) => (
            <ProtectedRoute>
              <NavBar />
              <GameView />
            </ProtectedRoute>
          )}
        </Route>
        
        {/* Administración de equipos - solo para usuarios autenticados */}
        <Route path="/teams">
          {() => (
            <AdminRoute>
              <NavBar />
              <Teams />
            </AdminRoute>
          )}
        </Route>
        
        {/* Páginas no encontradas */}
        <Route>
          {() => (
            <ProtectedRoute>
              <NavBar />
              <NotFound />
            </ProtectedRoute>
          )}
        </Route>
      </Switch>
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TeamProvider>
          <Router />
          <Toaster />
        </TeamProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;