import { createContext, useContext, useState, ReactNode } from 'react';

interface TeamNames {
  home: string;
  away: string;
}

interface SelectedTeams {
  home?: number;
  away?: number;
}

interface TeamContextType {
  teamNames: TeamNames;
  setTeamNames: (names: TeamNames) => void;
  selectedTeams: SelectedTeams;
  setSelectedTeams: (teams: SelectedTeams) => void;
}

const TeamContext = createContext<TeamContextType | undefined>(undefined);

export function TeamProvider({ children }: { children: ReactNode }) {
  const [teamNames, setTeamNames] = useState<TeamNames>({
    home: 'Local',
    away: 'Visitante'
  });

  const [selectedTeams, setSelectedTeams] = useState<SelectedTeams>({});

  return (
    <TeamContext.Provider value={{ 
      teamNames, 
      setTeamNames,
      selectedTeams,
      setSelectedTeams
    }}>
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