import { type Player, type InsertPlayer, type GameEvent, type InsertEvent } from "@shared/schema";

export interface IStorage {
  getPlayers(): Promise<Player[]>;
  getPlayer(id: number): Promise<Player | undefined>;
  addPlayer(player: InsertPlayer): Promise<Player>;
  updatePlayerStats(playerId: number, points?: number, rebounds?: number, assists?: number): Promise<Player>;
  getEvents(): Promise<GameEvent[]>;
  addEvent(event: InsertEvent): Promise<GameEvent>;
}

export class MemStorage implements IStorage {
  private players: Map<number, Player>;
  private events: Map<number, GameEvent>;
  private playerId: number;
  private eventId: number;

  constructor() {
    this.players = new Map();
    this.events = new Map();
    this.playerId = 1;
    this.eventId = 1;
  }

  async getPlayers(): Promise<Player[]> {
    return Array.from(this.players.values());
  }

  async getPlayer(id: number): Promise<Player | undefined> {
    return this.players.get(id);
  }

  async addPlayer(insertPlayer: InsertPlayer): Promise<Player> {
    const id = this.playerId++;
    const player: Player = {
      id,
      points: 0,
      rebounds: 0,
      assists: 0,
      ...insertPlayer,
    };
    this.players.set(id, player);
    return player;
  }

  async updatePlayerStats(
    playerId: number,
    points?: number,
    rebounds?: number,
    assists?: number
  ): Promise<Player> {
    const player = await this.getPlayer(playerId);
    if (!player) throw new Error("Player not found");

    const updatedPlayer = {
      ...player,
      points: points !== undefined ? player.points + points : player.points,
      rebounds: rebounds !== undefined ? player.rebounds + rebounds : player.rebounds,
      assists: assists !== undefined ? player.assists + assists : player.assists,
    };
    this.players.set(playerId, updatedPlayer);
    return updatedPlayer;
  }

  async getEvents(): Promise<GameEvent[]> {
    return Array.from(this.events.values());
  }

  async addEvent(insertEvent: InsertEvent): Promise<GameEvent> {
    const id = this.eventId++;
    const event: GameEvent = {
      id,
      timestamp: new Date(),
      points: insertEvent.points || null,
      ...insertEvent,
    };
    this.events.set(id, event);

    // Actualizar las estadísticas del jugador cuando se registra un evento
    if (insertEvent.points) {
      await this.updatePlayerStats(insertEvent.playerId, insertEvent.points);
    }

    return event;
  }
}

export const storage = new MemStorage();