import { db } from "./db";
import { eq, and, or, isNull } from "drizzle-orm";
import { 
  teams, players, gameEvents, games, playerGameStats,
  type Team, type InsertTeam,
  type Player, type InsertPlayer,
  type GameEvent, type InsertEvent,
  type Game, type InsertGame,
  type PlayerGameStats
} from "@shared/schema";

export interface IStorage {
  getPlayers(): Promise<Player[]>;
  getPlayer(id: number, team?: number): Promise<Player | undefined>;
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
  deleteGame(id: number): Promise<void>;
  getGamePlayers(gameId: number): Promise<Player[]>;
  getTeam(id: number): Promise<Team | undefined>;
  updateGameQuarter(gameId: number, quarter: number): Promise<Game>;
}

export class DatabaseStorage implements IStorage {
  async getPlayers(): Promise<Player[]> {
    return await db.select().from(players);
  }

  async getPlayer(id: number, team?: number): Promise<Player | undefined> {
    if (team) {
      const [player] = await db
        .select()
        .from(players)
        .where(and(
          eq(players.number, id),
          eq(players.team, team)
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
        name: player.name,
        number: player.number,
        team: player.team,
        points: 0,
        twoPointShots: 0,
        threePointShots: 0,
        rebounds: 0,
        assists: 0,
        fouls: 0,
        isDeleted: false,
        gameId: null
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
    const player = await this.getPlayer(playerId);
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
    const game = await this.getGame(event.gameId);
    if (!game) throw new Error("Juego no encontrado");

    if (game.status === "finished") {
      throw new Error("No se pueden registrar eventos en un juego finalizado");
    }

    let eventType = event.eventType;

    // Si hay un jugador asociado al evento
    if (event.playerId) {
      const player = await this.getPlayer(event.playerId);
      if (!player) throw new Error(`Jugador ${event.playerId} no encontrado`);

      const isHome = parseInt(player.team) === game.homeTeamId;
      const teamType = isHome ? "Local" : "Visitante";

      // Obtener los nombres de los equipos
      const homeTeam = await this.getTeam(game.homeTeamId);
      const awayTeam = await this.getTeam(game.awayTeamId);
      if (!homeTeam || !awayTeam) throw new Error("Equipos no encontrados");

      eventType = `${teamType}: ${player.name} `;
      if (event.points) {
        eventType += `anotó ${event.points} puntos`;
        const isTwoPointer = event.points === 2;
        const isThreePointer = event.points === 3;

        // Actualizar estadísticas del jugador
        await this.updatePlayerStats(
          player.id,
          event.points,
          undefined,
          undefined,
          isTwoPointer,
          isThreePointer
        );

        // Actualizar el marcador del juego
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
        const updatedPlayer = await this.updatePlayerStats(player.id, undefined, undefined, undefined, undefined, undefined, 1);
        const numFaltas = updatedPlayer.fouls;

        // Actualizar faltas colectivas del cuarto
        if (isHome) {
          const [updatedGame] = await db
            .update(games)
            .set({ homeFoulsInQuarter: game.homeFoulsInQuarter + 1 })
            .where(eq(games.id, game.id))
            .returning();

          if (updatedGame.homeFoulsInQuarter === 5) {
            eventType += `cometió una falta (${numFaltas}${numFaltas >= 5 ? ' - Fuera por faltas' : ''})`;
            // Agregar evento adicional para el límite de faltas colectivas
            await db.insert(gameEvents).values({
              playerId: null,
              team: null,
              eventType: `¡Límite de faltas colectivas para el equipo ${homeTeam.name}!`,
              gameId: game.id,
              timestamp: new Date()
            });
          } else {
            eventType += `cometió una falta (${numFaltas}${numFaltas >= 5 ? ' - Fuera por faltas' : ''})`;
          }
        } else {
          const [updatedGame] = await db
            .update(games)
            .set({ awayFoulsInQuarter: game.awayFoulsInQuarter + 1 })
            .where(eq(games.id, game.id))
            .returning();

          if (updatedGame.awayFoulsInQuarter === 5) {
            eventType += `cometió una falta (${numFaltas}${numFaltas >= 5 ? ' - Fuera por faltas' : ''})`;
            // Agregar evento adicional para el límite de faltas colectivas
            await db.insert(gameEvents).values({
              playerId: null,
              team: null,
              eventType: `¡Límite de faltas colectivas para el equipo ${awayTeam.name}!`,
              gameId: game.id,
              timestamp: new Date()
            });
          } else {
            eventType += `cometió una falta (${numFaltas}${numFaltas >= 5 ? ' - Fuera por faltas' : ''})`;
          }
        }
      } else {
        eventType += event.eventType;
      }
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
        status: game.status || 'pending',
        homeFoulsInQuarter: 0,
        awayFoulsInQuarter: 0
      })
      .returning();

    // Si el juego se crea como 'in_progress', asignar el gameId a los jugadores
    if (game.status === 'in_progress') {
      await this.initializeGamePlayers(newGame.id);
    }

    return newGame;
  }

  private async initializeGamePlayers(gameId: number) {
    const game = await this.getGame(gameId);
    if (!game) throw new Error(`Juego ${gameId} no encontrado`);

    // Obtener los jugadores activos (no eliminados) de ambos equipos que no estén en otro juego
    const availablePlayers = await db
      .select()
      .from(players)
      .where(and(
        or(
          eq(players.team, game.homeTeamId.toString()),
          eq(players.team, game.awayTeamId.toString())
        ),
        isNull(players.gameId),
        eq(players.isDeleted, false)
      ));

    // Asignar el gameId a todos los jugadores disponibles
    for (const player of availablePlayers) {
      await db
        .update(players)
        .set({ 
          gameId,
          points: 0,
          twoPointShots: 0,
          threePointShots: 0,
          rebounds: 0,
          assists: 0,
          fouls: 0
        })
        .where(eq(players.id, player.id));
    }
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

    // Si el juego está iniciando, asignar el gameId a los jugadores activos
    if (status === 'in_progress' && game.status === 'pending') {
      await this.initializeGamePlayers(gameId);
    }

    // Si el juego está terminando, guardar las estadísticas históricas
    if (status === 'finished') {
      const gamePlayers = await db
        .select()
        .from(players)
        .where(eq(players.gameId, gameId));

      // Guardar estadísticas históricas para cada jugador
      for (const player of gamePlayers) {
        await db.insert(playerGameStats).values({
          playerId: player.id,
          gameId: gameId,
          playerName: player.name,
          playerNumber: player.number,
          teamId: player.team,
          points: player.points,
          twoPointShots: player.twoPointShots,
          threePointShots: player.threePointShots,
          rebounds: player.rebounds,
          assists: player.assists,
          fouls: player.fouls
        });
      }

      // Limpiar el gameId de los jugadores
      await db
        .update(players)
        .set({ gameId: null })
        .where(eq(players.gameId, gameId));
    }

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
    // Verificar si el jugador está en un juego activo
    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.id, id));

    if (!player) {
      throw new Error(`Jugador ${id} no encontrado`);
    }

    if (player.gameId) {
      const game = await this.getGame(player.gameId);
      if (game && game.status !== 'finished') {
        throw new Error("No se puede eliminar un jugador que está en un juego activo");
      }
    }

    // En lugar de eliminar el jugador, lo marcamos como eliminado
    const [updatedPlayer] = await db
      .update(players)
      .set({ isDeleted: true })
      .where(eq(players.id, id))
      .returning();

    if (!updatedPlayer) {
      throw new Error(`Jugador ${id} no encontrado`);
    }
  }

  async deleteTeam(id: number): Promise<void> {
    const teamPlayers = await db
      .select()
      .from(players)
      .where(eq(players.team, id));

    if (teamPlayers.length > 0) {
      throw new Error("No se puede eliminar un equipo que tiene jugadores asignados");
    }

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

    const [team] = await db
      .delete(teams)
      .where(eq(teams.id, id))
      .returning();

    if (!team) {
      throw new Error(`Equipo ${id} no encontrado`);
    }
  }

  async getGamePlayers(gameId: number): Promise<Player[]> {
    // Si el juego está finalizado, obtener las estadísticas históricas
    const game = await this.getGame(gameId);
    if (!game) return [];

    if (game.status === 'finished') {
      const stats = await db
        .select()
        .from(playerGameStats)
        .where(eq(playerGameStats.gameId, gameId));

      // Convertir las estadísticas históricas al formato de Player
      return stats.map(stat => ({
        id: stat.playerId,
        name: stat.playerName,
        number: stat.playerNumber,
        team: stat.teamId,
        gameId: stat.gameId,
        points: stat.points,
        twoPointShots: stat.twoPointShots,
        threePointShots: stat.threePointShots,
        rebounds: stat.rebounds,
        assists: stat.assists,
        fouls: stat.fouls,
        isDeleted: true // Como viene del historial, asumimos que podría estar eliminado
      }));
    }

    // Para juegos activos o pendientes, obtener jugadores actuales
    return await db
      .select()
      .from(players)
      .where(eq(players.gameId, gameId));
  }

  async getTeam(id: number): Promise<Team | undefined> {
    const [team] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, id));
    return team;
  }

  async deleteGame(id: number): Promise<void> {
    // Primero verificar si el juego existe
    const game = await this.getGame(id);
    if (!game) {
      throw new Error(`Juego ${id} no encontrado`);
    }

    // Limpiar el gameId de los jugadores asociados
    await db
      .update(players)
      .set({ gameId: null })
      .where(eq(players.gameId, id));

    // Eliminar los eventos del juego
    await db
      .delete(gameEvents)
      .where(eq(gameEvents.gameId, id));

    // Finalmente eliminar el juego
    await db
      .delete(games)
      .where(eq(games.id, id));
  }
  async updateGameQuarter(gameId: number, quarter: number): Promise<Game> {
    const [game] = await db
      .update(games)
      .set({ 
        quarter,
        // Reiniciar faltas colectivas al cambiar de cuarto
        homeFoulsInQuarter: 0,
        awayFoulsInQuarter: 0
      })
      .where(eq(games.id, gameId))
      .returning();

    if (!game) throw new Error(`Juego ${gameId} no encontrado`);
    return game;
  }
}

export const storage = new DatabaseStorage();