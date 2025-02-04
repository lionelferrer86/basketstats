import { createContext, useContext, useState, ReactNode } from 'react';

interface TeamNames {
  home: string;
  away: string;
}

interface TeamContextType {
  teamNames: TeamNames;
  setTeamNames: (names: TeamNames) => void;
}

const TeamContext = createContext<TeamContextType | undefined>(undefined);

export function TeamProvider({ children }: { children: ReactNode }) {
  const [teamNames, setTeamNames] = useState<TeamNames>({
    home: 'Local',
    away: 'Visitante'
  });

  return (
    <TeamContext.Provider value={{ teamNames, setTeamNames }}>
      {children}
    </TeamContext.Provider>
  );
}

export function useTeamNames() {
  const context = useContext(TeamContext);
  if (context === undefined) {
    throw new Error('useTeamNames must be used within a TeamProvider');
  }
  return context;
}
