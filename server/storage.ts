import { db } from "./db";
import { eq, and, or } from "drizzle-orm";
import { 
  teams, players, gameEvents, games, gamePlayers,
  type Team, type InsertTeam,
  type Player, type InsertPlayer,
  type GameEvent, type InsertEvent,
  type Game, type InsertGame,
  type GamePlayer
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
  deleteGame(id: number): Promise<void>;  // Nueva función
  getGamePlayers(gameId: number): Promise<GamePlayer[]>;
  getTeam(id: number): Promise<Team | undefined>;
}

export class DatabaseStorage implements IStorage {
  async getPlayers(): Promise<Player[]> {
    return await db.select().from(players);
  }

  async getPlayer(id: number, team?: string): Promise<Player | undefined> {
    if (team) {
      const [player] = await db
        .select()
        .from(players)
        .where(and(
          eq(players.number, id),
          eq(players.team, parseInt(team)) // Convertir el ID del equipo a número
        ));
      return player;
    }
    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.id, id));
    return player;
  }

  private async getOrCreateGamePlayer(playerId: number, gameId: number): Promise<GamePlayer> {
    const player = await this.getPlayer(playerId);
    if (!player) throw new Error(`Jugador ${playerId} no encontrado`);

    // Buscar si ya existe un game_player para este jugador en este juego
    const [existingGamePlayer] = await db
      .select()
      .from(gamePlayers)
      .where(and(
        eq(gamePlayers.gameId, gameId),
        eq(gamePlayers.originalPlayerId, playerId)
      ));

    if (existingGamePlayer) return existingGamePlayer;

    // Si no existe, crear uno nuevo
    const [gamePlayer] = await db
      .insert(gamePlayers)
      .values({
        gameId,
        originalPlayerId: player.id,
        name: player.name,
        number: player.number,
        team: player.team, // Ya es un número entero
        points: 0,
        twoPointShots: 0,
        threePointShots: 0,
        rebounds: 0,
        assists: 0,
        fouls: 0
      })
      .returning();

    return gamePlayer;
  }

  async addPlayer(player: InsertPlayer): Promise<Player> {
    const existingPlayers = await db
      .select()
      .from(players)
      .where(and(
        eq(players.number, player.number),
        eq(players.team, parseInt(player.team.toString())) // Asegurar que team sea número
      ));

    if (existingPlayers.length > 0) {
      throw new Error(`Ya existe un jugador con el número ${player.number} en el equipo`);
    }

    const [newPlayer] = await db
      .insert(players)
      .values({
        ...player,
        team: parseInt(player.team.toString()), // Asegurar que team sea número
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
    const game = await this.getGame(event.gameId);
    if (!game) throw new Error("Juego no encontrado");

    if (game.status === "finished") {
      throw new Error("No se pueden registrar eventos en un juego finalizado");
    }

    // Obtener o crear el game_player correspondiente
    const gamePlayer = await this.getOrCreateGamePlayer(event.playerId, event.gameId);

    const isHome = gamePlayer.team === game.homeTeamId.toString();
    const teamType = isHome ? "Local" : "Visitante";

    let eventType = `${teamType}: ${gamePlayer.name} `;
    if (event.points) {
      eventType += `anotó ${event.points} puntos`;
      const isTwoPointer = event.points === 2;
      const isThreePointer = event.points === 3;

      // Actualizar estadísticas del game_player
      const [updatedGamePlayer] = await db
        .update(gamePlayers)
        .set({
          points: gamePlayer.points + event.points,
          twoPointShots: isTwoPointer ? gamePlayer.twoPointShots + 1 : gamePlayer.twoPointShots,
          threePointShots: isThreePointer ? gamePlayer.threePointShots + 1 : gamePlayer.threePointShots
        })
        .where(eq(gamePlayers.id, gamePlayer.id))
        .returning();

      // Actualizar el marcador del juego
      if (isHome) {
        await this.updateGameScore(game.id, game.homeScore + event.points, game.awayScore);
      } else {
        await this.updateGameScore(game.id, game.homeScore, game.awayScore + event.points);
      }

    } else if (event.eventType.toLowerCase().includes('rebote')) {
      eventType += 'capturó un rebote';
      await db
        .update(gamePlayers)
        .set({
          rebounds: gamePlayer.rebounds + 1
        })
        .where(eq(gamePlayers.id, gamePlayer.id));

    } else if (event.eventType.toLowerCase().includes('asistencia')) {
      eventType += 'dio una asistencia';
      await db
        .update(gamePlayers)
        .set({
          assists: gamePlayer.assists + 1
        })
        .where(eq(gamePlayers.id, gamePlayer.id));

    } else if (event.eventType.toLowerCase().includes('falta')) {
      const [updatedGamePlayer] = await db
        .update(gamePlayers)
        .set({
          fouls: gamePlayer.fouls + 1
        })
        .where(eq(gamePlayers.id, gamePlayer.id))
        .returning();

      const numFaltas = updatedGamePlayer.fouls;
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

    // Si el juego está iniciando, copiar los jugadores actuales a game_players
    if (status === 'in_progress' && game.status === 'pending') {
      console.log('Iniciando juego, copiando jugadores...');

      // Obtener todos los jugadores activos
      const allPlayers = await this.getPlayers();
      console.log('Jugadores encontrados:', allPlayers.length);

      // Asegurarnos de que los IDs de equipo sean strings para la comparación
      const homeTeamId = game.homeTeamId.toString();
      const awayTeamId = game.awayTeamId.toString();

      // Filtrar jugadores por equipo usando el ID del equipo como string
      const homePlayers = allPlayers.filter(p => p.team === homeTeamId);
      const awayPlayers = allPlayers.filter(p => p.team === awayTeamId);

      console.log(`Jugadores locales (${homeTeamId}):`, homePlayers.length);
      console.log(`Jugadores visitantes (${awayTeamId}):`, awayPlayers.length);

      // Crear game_players para todos los jugadores activos
      const allGamePlayers = [...homePlayers, ...awayPlayers];
      console.log('Total jugadores a copiar:', allGamePlayers.length);

      for (const player of allGamePlayers) {
        console.log(`Procesando jugador ${player.name} (ID: ${player.id}, Team: ${player.team})`);

        // Verificar si ya existe un game_player para este jugador
        const [existingGamePlayer] = await db
          .select()
          .from(gamePlayers)
          .where(and(
            eq(gamePlayers.gameId, gameId),
            eq(gamePlayers.originalPlayerId, player.id)
          ));

        if (!existingGamePlayer) {
          console.log(`Creando game_player para ${player.name}`);
          await db
            .insert(gamePlayers)
            .values({
              gameId,
              originalPlayerId: player.id,
              name: player.name,
              number: player.number,
              team: player.team,
              points: 0,
              twoPointShots: 0,
              threePointShots: 0,
              rebounds: 0,
              assists: 0,
              fouls: 0
            });
        } else {
          console.log(`Game player ya existe para ${player.name}`);
        }
      }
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
    const [player] = await db
      .delete(players)
      .where(eq(players.id, id))
      .returning();

    if (!player) {
      throw new Error(`Jugador ${id} no encontrado`);
    }
  }

  async deleteTeam(id: number): Promise<void> {
    const teamPlayers = await db
      .select()
      .from(players)
      .where(eq(players.team, id.toString()));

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

  async getGamePlayers(gameId: number): Promise<GamePlayer[]> {
    console.log(`Getting players for game ${gameId}`);
    const game = await this.getGame(gameId);
    if (!game) {
      console.log(`Game ${gameId} not found`);
      return [];
    }

    console.log('Game details:', {
      id: game.id,
      homeTeamId: game.homeTeamId,
      awayTeamId: game.awayTeamId,
      typeHome: typeof game.homeTeamId,
      typeAway: typeof game.awayTeamId
    });

    const players = await db
      .select()
      .from(gamePlayers)
      .where(eq(gamePlayers.gameId, gameId));

    console.log('Found players:', players.map(p => ({
      id: p.id,
      name: p.name,
      team: p.team,
      typeTeam: typeof p.team
    })));
    return players;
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

    // Eliminar los game_players asociados
    await db
      .delete(gamePlayers)
      .where(eq(gamePlayers.gameId, id));

    // Eliminar los eventos del juego
    await db
      .delete(gameEvents)
      .where(eq(gameEvents.gameId, id));

    // Finalmente eliminar el juego
    await db
      .delete(games)
      .where(eq(games.id, id));
  }
}

export const storage = new DatabaseStorage();