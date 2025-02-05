import { type Player, type InsertPlayer, type GameEvent, type InsertEvent } from "@shared/schema";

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
}

export class MemStorage implements IStorage {
  private players: Map<string, Player>;
  private events: Map<number, GameEvent>;
  private eventId: number;

  constructor() {
    this.players = new Map();
    this.events = new Map();
    this.eventId = 1;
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
      return this.players.get(this.getPlayerKey(id, team));
    }

    const allPlayers = Array.from(this.players.values());
    return allPlayers.find(p => p.number === id);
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
    const teamName = this.getTeamName(player.team);

    // Formatear el mensaje del evento
    let eventType = `${teamName}: ${player.name} `;
    if (insertEvent.points) {
      eventType += `anotó ${insertEvent.points} puntos`;
      // Actualizar estadísticas del jugador
      const isTwoPointer = insertEvent.points === 2;
      const isThreePointer = insertEvent.points === 3;
      await this.updatePlayerStats(player.id, insertEvent.points, undefined, undefined, isTwoPointer, isThreePointer);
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
    };

    this.events.set(id, event);
    return event;
  }
}

export const storage = new MemStorage();