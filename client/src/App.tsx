import { Switch, Route } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TeamProvider } from "@/contexts/TeamContext";
import { NavBar } from "@/components/nav-bar";
import Home from "@/pages/home";
import Teams from "@/pages/teams";
import Games from "@/pages/games";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <div>
      <NavBar />
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/teams" component={Teams} />
        <Route path="/games" component={Games} />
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