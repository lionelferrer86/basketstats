import { Switch, Route } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TeamProvider } from "@/contexts/TeamContext";
import { NavBar } from "@/components/nav-bar";
import Games from "@/pages/games";
import GameView from "@/pages/game-view";
import Teams from "@/pages/teams";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <div>
      <NavBar />
      <Switch>
        <Route path="/" component={Games} />
        <Route path="/games/:id" component={GameView} />
        <Route path="/teams" component={Teams} />
        <Route component={NotFound} />
      </Switch>
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TeamProvider>
        <Router />
        <Toaster />
      </TeamProvider>
    </QueryClientProvider>
  );
}

export default App;