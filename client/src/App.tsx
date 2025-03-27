import { Switch, Route } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TeamProvider } from "@/contexts/TeamContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { NavBar } from "@/components/nav-bar";
import { ProtectedRoute } from "@/components/protected-route";
import Games from "@/pages/games";
import GameView from "@/pages/game-view";
import Teams from "@/pages/teams";
import NotFound from "@/pages/not-found";
import Login from "@/pages/login";

function Router() {
  return (
    <div>
      <Switch>
        <Route path="/login" component={Login} />
        
        <Route path="/">
          {() => (
            <ProtectedRoute>
              <NavBar />
              <Games />
            </ProtectedRoute>
          )}
        </Route>
        
        <Route path="/games/:id">
          {(params) => (
            <ProtectedRoute>
              <NavBar />
              <GameView />
            </ProtectedRoute>
          )}
        </Route>
        
        <Route path="/teams">
          {() => (
            <ProtectedRoute>
              <NavBar />
              <Teams />
            </ProtectedRoute>
          )}
        </Route>
        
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