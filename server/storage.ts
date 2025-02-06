import { type Player, type InsertPlayer, type GameEvent, type InsertEvent, type Game, type InsertGame } from "@shared/schema";

interface Team {
  id: number;
  name: string;
  createdAt: Date;
  color: string;
}

interface InsertTeam {
  name: string;
  color: string;
}

export interface IStorage {
  getPlayers(): Promise<Player[]>;
  getPlayer(id: number, team?: string): Promise<Player | undefined>;
  addPlayer(player: InsertPlayer): Promise<Player>;
  updatePlayerStats(
    playerId: number,
    points?: number,
    rebounds?: number,
    assists?: number,
    isTwoPointer?: boolean,
    isThreePointer?: boolean,
    fouls?: number
  ): Promise<Player>;
  getEvents(): Promise<GameEvent[]>;
  addEvent(event: InsertEvent): Promise<GameEvent>;
  getTeams(): Promise<Team[]>;
  addTeam(team: InsertTeam): Promise<Team>;
  getGames(): Promise<Game[]>;
  getGame(id: number): Promise<Game | undefined>;
  addGame(game: InsertGame): Promise<Game>;
  updateGameScore(gameId: number, homeScore: number, awayScore: number): Promise<Game>;
  updateGameStatus(gameId: number, status: string): Promise<Game>;
}

export class MemStorage implements IStorage {
  private players: Map<string, Player>;
  private events: Map<number, GameEvent>;
  private teams: Map<number, Team>;
  private games: Map<number, Game>;
  private eventId: number;
  private teamId: number;
  private gameId: number;

  constructor() {
    this.players = new Map();
    this.events = new Map();
    this.teams = new Map();
    this.games = new Map();
    this.eventId = 1;
    this.teamId = 1;
    this.gameId = 1;
  }

  private getPlayerKey(number: number, team: string): string {
    return `${number}-${team}`;
  }

  private getTeamName(team: string): string {
    return team === 'home' ? 'Local' : 'Visitante';
  }

  async getPlayers(): Promise<Player[]> {
    return Array.from(this.players.values());
  }

  async getPlayer(id: number, team?: string): Promise<Player | undefined> {
    if (team) {
      const allPlayers = Array.from(this.players.values());
      return allPlayers.find(p => p.number === id && p.team === team);
    }

    const allPlayers = Array.from(this.players.values());
    return allPlayers.find(p => p.id === id || p.number === id);
  }

  async addPlayer(insertPlayer: InsertPlayer): Promise<Player> {
    const player: Player = {
      id: Math.floor(Math.random() * 10000),
      number: insertPlayer.number,
      points: 0,
      twoPointShots: 0,
      threePointShots: 0,
      rebounds: 0,
      assists: 0,
      fouls: 0,
      ...insertPlayer,
    };

    const key = this.getPlayerKey(player.number, player.team);

    if (this.players.has(key)) {
      throw new Error(`Ya existe un jugador con el número ${player.number} en el equipo ${this.getTeamName(player.team)}`);
    }

    this.players.set(key, player);
    return player;
  }

  async updatePlayerStats(
    playerId: number,
    points?: number,
    rebounds?: number,
    assists?: number,
    isTwoPointer?: boolean,
    isThreePointer?: boolean,
    fouls?: number
  ): Promise<Player> {
    const player = Array.from(this.players.values()).find(p => p.id === playerId);
    if (!player) throw new Error(`Jugador ${playerId} no encontrado`);

    const key = this.getPlayerKey(player.number, player.team);
    const updatedPlayer = {
      ...player,
      points: points !== undefined ? player.points + points : player.points,
      rebounds: rebounds !== undefined ? player.rebounds + rebounds : player.rebounds,
      assists: assists !== undefined ? player.assists + assists : player.assists,
      twoPointShots: isTwoPointer ? player.twoPointShots + 1 : player.twoPointShots,
      threePointShots: isThreePointer ? player.threePointShots + 1 : player.threePointShots,
      fouls: fouls !== undefined ? player.fouls + fouls : player.fouls,
    };

    this.players.set(key, updatedPlayer);
    return updatedPlayer;
  }

  async getEvents(): Promise<GameEvent[]> {
    return Array.from(this.events.values());
  }

  async addEvent(insertEvent: InsertEvent): Promise<GameEvent> {
    const player = await this.getPlayer(insertEvent.playerId, insertEvent.team);
    if (!player) {
      const teamMsg = insertEvent.team ? ` del equipo ${this.getTeamName(insertEvent.team)}` : '';
      throw new Error(`No existe el jugador ${insertEvent.playerId}${teamMsg}`);
    }

    const id = this.eventId++;
    const game = await this.getGame(insertEvent.gameId);
    if (!game) throw new Error("Juego no encontrado");

    // Determinar si el jugador es del equipo local o visitante
    const isHome = player.team === game.homeTeamId.toString();
    const teamType = isHome ? "Local" : "Visitante";

    // Formatear el mensaje del evento
    let eventType = `${teamType}: ${player.name} `;
    if (insertEvent.points) {
      eventType += `anotó ${insertEvent.points} puntos`;
      // Actualizar estadísticas del jugador y el marcador del juego
      const isTwoPointer = insertEvent.points === 2;
      const isThreePointer = insertEvent.points === 3;
      await this.updatePlayerStats(player.id, insertEvent.points, undefined, undefined, isTwoPointer, isThreePointer);

      // Actualizar el marcador del juego
      if (insertEvent.gameId) {
        const game = await this.getGame(insertEvent.gameId);
        if (game) {
          if (isHome) {
            await this.updateGameScore(game.id, game.homeScore + insertEvent.points, game.awayScore);
          } else {
            await this.updateGameScore(game.id, game.homeScore, game.awayScore + insertEvent.points);
          }
        }
      }
    } else if (insertEvent.eventType.toLowerCase().includes('rebote')) {
      eventType += 'capturó un rebote';
      await this.updatePlayerStats(player.id, undefined, 1);
    } else if (insertEvent.eventType.toLowerCase().includes('asistencia')) {
      eventType += 'dio una asistencia';
      await this.updatePlayerStats(player.id, undefined, undefined, 1);
    } else if (insertEvent.eventType.toLowerCase().includes('falta')) {
      const updatedPlayer = await this.updatePlayerStats(player.id, undefined, undefined, undefined, false, false, 1);
      const numFaltas = updatedPlayer.fouls;
      eventType += `cometió una falta (${numFaltas}${numFaltas >= 5 ? ' - Fuera por faltas' : ''})`;
    } else {
      eventType += insertEvent.eventType;
    }

    const event: GameEvent = {
      id,
      playerId: player.id,
      team: player.team,
      eventType,
      points: insertEvent.points,
      timestamp: new Date(),
      gameId: insertEvent.gameId
    };

    this.events.set(id, event);
    return event;
  }

  async getTeams(): Promise<Team[]> {
    return Array.from(this.teams.values());
  }

  async addTeam(team: InsertTeam): Promise<Team> {
    const newTeam: Team = {
      id: this.teamId++,
      ...team,
      createdAt: new Date(),
    };
    this.teams.set(newTeam.id, newTeam);
    return newTeam;
  }

  async getGames(): Promise<Game[]> {
    return Array.from(this.games.values());
  }

  async getGame(id: number): Promise<Game | undefined> {
    return this.games.get(id);
  }

  async addGame(insertGame: InsertGame): Promise<Game> {
    const id = this.gameId++;
    const game: Game = {
      id,
      homeScore: 0,
      awayScore: 0,
      startTime: null,
      endTime: null,
      createdAt: new Date(),
      ...insertGame
    };

    this.games.set(id, game);
    return game;
  }

  async updateGameScore(gameId: number, homeScore: number, awayScore: number): Promise<Game> {
    const game = await this.getGame(gameId);
    if (!game) throw new Error(`Juego ${gameId} no encontrado`);

    const updatedGame = {
      ...game,
      homeScore,
      awayScore
    };

    this.games.set(gameId, updatedGame);
    return updatedGame;
  }

  async updateGameStatus(gameId: number, status: string): Promise<Game> {
    const game = await this.getGame(gameId);
    if (!game) throw new Error(`Juego ${gameId} no encontrado`);

    const updatedGame = {
      ...game,
      status,
      startTime: status === 'in_progress' && !game.startTime ? new Date() : game.startTime,
      endTime: status === 'finished' ? new Date() : game.endTime
    };

    this.games.set(gameId, updatedGame);
    return updatedGame;
  }
}

export const storage = new MemStorage();