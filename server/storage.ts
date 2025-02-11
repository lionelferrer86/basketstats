import { db } from "./db";
import { eq, and, or } from "drizzle-orm";
import { 
  teams, players, gameEvents, games,
  type Team, type InsertTeam,
  type Player, type InsertPlayer,
  type GameEvent, type InsertEvent,
  type Game, type InsertGame
} from "@shared/schema";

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
  deletePlayer(id: number): Promise<void>;
  deleteTeam(id: number): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getPlayers(): Promise<Player[]> {
    return await db.select().from(players);
  }

  async getPlayer(id: number, team?: string): Promise<Player | undefined> {
    if (team) {
      // Convertir 'home'/'away' a los IDs de equipo correspondientes
      const [player] = await db
        .select()
        .from(players)
        .where(and(
          eq(players.number, id),
          eq(players.team, team === 'home' ? '1' : '2')
        ));
      return player;
    }
    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.id, id));
    return player;
  }

  async addPlayer(player: InsertPlayer): Promise<Player> {
    // Verificar si ya existe un jugador con el mismo número en el equipo
    const existingPlayers = await db
      .select()
      .from(players)
      .where(and(
        eq(players.number, player.number),
        eq(players.team, player.team)
      ));

    if (existingPlayers.length > 0) {
      throw new Error(`Ya existe un jugador con el número ${player.number} en el equipo`);
    }

    const [newPlayer] = await db
      .insert(players)
      .values({
        ...player,
        points: 0,
        twoPointShots: 0,
        threePointShots: 0,
        rebounds: 0,
        assists: 0,
        fouls: 0
      })
      .returning();
    return newPlayer;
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
    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.id, playerId));

    if (!player) throw new Error(`Jugador ${playerId} no encontrado`);

    const [updatedPlayer] = await db
      .update(players)
      .set({
        points: points !== undefined ? player.points + points : player.points,
        rebounds: rebounds !== undefined ? player.rebounds + rebounds : player.rebounds,
        assists: assists !== undefined ? player.assists + assists : player.assists,
        twoPointShots: isTwoPointer ? player.twoPointShots + 1 : player.twoPointShots,
        threePointShots: isThreePointer ? player.threePointShots + 1 : player.threePointShots,
        fouls: fouls !== undefined ? player.fouls + fouls : player.fouls
      })
      .where(eq(players.id, playerId))
      .returning();

    return updatedPlayer;
  }

  async getEvents(): Promise<GameEvent[]> {
    return await db.select().from(gameEvents);
  }

  async addEvent(event: InsertEvent): Promise<GameEvent> {
    const player = await this.getPlayer(event.playerId, event.team);
    if (!player) {
      const teamMsg = event.team ? ` del equipo ${event.team === 'home' ? 'Local' : 'Visitante'}` : '';
      throw new Error(`No existe el jugador ${event.playerId}${teamMsg}`);
    }

    const game = await this.getGame(event.gameId);
    if (!game) throw new Error("Juego no encontrado");

    // Verificar si el juego está finalizado
    if (game.status === "finished") {
      throw new Error("No se pueden registrar eventos en un juego finalizado");
    }

    const isHome = player.team === game.homeTeamId.toString();
    const teamType = isHome ? "Local" : "Visitante";

    let eventType = `${teamType}: ${player.name} `;
    if (event.points) {
      eventType += `anotó ${event.points} puntos`;
      const isTwoPointer = event.points === 2;
      const isThreePointer = event.points === 3;
      await this.updatePlayerStats(player.id, event.points, undefined, undefined, isTwoPointer, isThreePointer);

      if (isHome) {
        await this.updateGameScore(game.id, game.homeScore + event.points, game.awayScore);
      } else {
        await this.updateGameScore(game.id, game.homeScore, game.awayScore + event.points);
      }
    } else if (event.eventType.toLowerCase().includes('rebote')) {
      eventType += 'capturó un rebote';
      await this.updatePlayerStats(player.id, undefined, 1);
    } else if (event.eventType.toLowerCase().includes('asistencia')) {
      eventType += 'dio una asistencia';
      await this.updatePlayerStats(player.id, undefined, undefined, 1);
    } else if (event.eventType.toLowerCase().includes('falta')) {
      const updatedPlayer = await this.updatePlayerStats(player.id, undefined, undefined, undefined, false, false, 1);
      const numFaltas = updatedPlayer.fouls;
      eventType += `cometió una falta (${numFaltas}${numFaltas >= 5 ? ' - Fuera por faltas' : ''})`;
    } else {
      eventType += event.eventType;
    }

    const [newEvent] = await db
      .insert(gameEvents)
      .values({
        ...event,
        eventType,
        timestamp: new Date()
      })
      .returning();

    return newEvent;
  }

  async getTeams(): Promise<Team[]> {
    return await db.select().from(teams);
  }

  async addTeam(team: InsertTeam): Promise<Team> {
    const [newTeam] = await db
      .insert(teams)
      .values(team)
      .returning();
    return newTeam;
  }

  async getGames(): Promise<Game[]> {
    return await db.select().from(games);
  }

  async getGame(id: number): Promise<Game | undefined> {
    const [game] = await db
      .select()
      .from(games)
      .where(eq(games.id, id));
    return game;
  }

  async addGame(game: InsertGame): Promise<Game> {
    const [newGame] = await db
      .insert(games)
      .values({
        ...game,
        homeScore: 0,
        awayScore: 0,
        status: game.status || 'pending'
      })
      .returning();
    return newGame;
  }

  async updateGameScore(gameId: number, homeScore: number, awayScore: number): Promise<Game> {
    const [game] = await db
      .update(games)
      .set({ homeScore, awayScore })
      .where(eq(games.id, gameId))
      .returning();

    if (!game) throw new Error(`Juego ${gameId} no encontrado`);
    return game;
  }

  async updateGameStatus(gameId: number, status: string): Promise<Game> {
    const game = await this.getGame(gameId);
    if (!game) throw new Error(`Juego ${gameId} no encontrado`);

    const [updatedGame] = await db
      .update(games)
      .set({
        status,
        startTime: status === 'in_progress' && !game.startTime ? new Date() : game.startTime,
        endTime: status === 'finished' ? new Date() : game.endTime
      })
      .where(eq(games.id, gameId))
      .returning();

    return updatedGame;
  }

  async deletePlayer(id: number): Promise<void> {
    const [player] = await db
      .delete(players)
      .where(eq(players.id, id))
      .returning();

    if (!player) {
      throw new Error(`Jugador ${id} no encontrado`);
    }
  }

  async deleteTeam(id: number): Promise<void> {
    // Verificar si el equipo tiene jugadores
    const teamPlayers = await db
      .select()
      .from(players)
      .where(eq(players.team, id.toString()));

    if (teamPlayers.length > 0) {
      throw new Error("No se puede eliminar un equipo que tiene jugadores asignados");
    }

    // Verificar si el equipo tiene juegos
    const teamGames = await db
      .select()
      .from(games)
      .where(
        or(
          eq(games.homeTeamId, id),
          eq(games.awayTeamId, id)
        )
      );

    if (teamGames.length > 0) {
      throw new Error("No se puede eliminar un equipo que tiene partidos registrados");
    }

    // Si no hay jugadores ni partidos, proceder con la eliminación
    const [team] = await db
      .delete(teams)
      .where(eq(teams.id, id))
      .returning();

    if (!team) {
      throw new Error(`Equipo ${id} no encontrado`);
    }
  }
}

export const storage = new DatabaseStorage();