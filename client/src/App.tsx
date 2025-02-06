import { Switch, Route } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TeamProvider } from "@/contexts/TeamContext";
import Home from "@/pages/home";
import Teams from "@/pages/teams";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/teams" component={Teams} />
      <Route component={NotFound} />
    </Switch>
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