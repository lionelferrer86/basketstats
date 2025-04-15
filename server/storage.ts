import { db } from "./db";
import { eq, and, or, isNull, inArray, not } from "drizzle-orm";
import { 
  teams, players, gameEvents, games,
  type Team, type InsertTeam,
  type Player, type InsertPlayer,
  type GameEvent, type InsertEvent,
  type Game, type InsertGame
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
    isOnePointer?: boolean,
    blocks?: number,
    fouls?: number
  ): Promise<Player>;
  getEvents(): Promise<GameEvent[]>;
  getGameEvents(gameId: number): Promise<GameEvent[]>;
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
  updateGameChronicle(gameId: number, chronicle: string): Promise<Game>;
  deleteEvent(eventId: number): Promise<GameEvent>;
}

export class DatabaseStorage implements IStorage {
  async getPlayers(): Promise<Player[]> {
    // Obtenemos todos los jugadores
    const allPlayers = await db.select().from(players);
    
    // Obtenemos los jugadores que están en partidos activos
    const activeGames = await db
      .select()
      .from(games)
      .where(eq(games.status, 'in_progress'));
    
    const activeGameIds = new Set(activeGames.map(g => g.id));
    
    // En lugar de usar un Map, usamos un objeto para evitar problemas con TypeScript
    const uniquePlayers: Record<string, Player> = {};
    
    // 1. Primero incluimos jugadores en partidos activos
    allPlayers
      .filter(p => p.gameId !== null && activeGameIds.has(p.gameId))
      .forEach(p => {
        const key = `${p.name}-${p.number}-${p.team}`;
        uniquePlayers[key] = p;
      });
    
    // 2. Luego incluimos jugadores que no están en ningún partido
    allPlayers
      .filter(p => p.gameId === null)
      .forEach(p => {
        const key = `${p.name}-${p.number}-${p.team}`;
        if (!uniquePlayers[key]) {
          uniquePlayers[key] = p;
        }
      });
    
    // 3. Para el resto, tomamos el más reciente por ID (mayor ID)
    const processedKeys = new Set(Object.keys(uniquePlayers));
    
    const remainingPlayers = allPlayers
      .filter(p => {
        const key = `${p.name}-${p.number}-${p.team}`;
        return !processedKeys.has(key) && p.team !== ""; // Excluir jugadores eliminados
      })
      .sort((a, b) => b.id - a.id); // Ordenar por ID descendente (más recientes primero)
    
    remainingPlayers.forEach(player => {
      const key = `${player.name}-${player.number}-${player.team}`;
      if (!uniquePlayers[key]) {
        uniquePlayers[key] = player;
      }
    });
    
    // Devolver los valores del objeto como array
    return Object.values(uniquePlayers);
  }

  async getPlayer(id: number, team?: number): Promise<Player | undefined> {
    if (team) {
      const [player] = await db
        .select()
        .from(players)
        .where(and(
          eq(players.number, id),
          eq(players.team, team.toString())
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
        onePointShots:0,
        rebounds: 0,
        assists: 0,
        blocks: 0,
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
    isOnePointer?: boolean,
    blocks?: number,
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
        onePointShots: isOnePointer ? player.onePointShots + 1 : player.onePointShots,
        blocks: blocks !== undefined ? player.blocks + blocks : player.blocks,
        fouls: fouls !== undefined ? player.fouls + fouls : player.fouls
      })
      .where(eq(players.id, playerId))
      .returning();

    return updatedPlayer;
  }

  async getEvents(): Promise<GameEvent[]> {
    return await db.select().from(gameEvents);
  }
  
  async getGameEvents(gameId: number): Promise<GameEvent[]> {
    return await db.select()
      .from(gameEvents)
      .where(eq(gameEvents.gameId, gameId));
  }

  async addEvent(event: InsertEvent): Promise<GameEvent> {
    // Inicio del temporizador para medir performance
    const startTime = Date.now();
    
    // Obtener juego, jugador y equipos en paralelo si es necesario
    const gamePromise = this.getGame(event.gameId);
    let playerPromise = null;
    let teamsPromise = null;
    
    if (event.playerId) {
      playerPromise = this.getPlayer(event.playerId);
      // Solo obtenemos los equipos si es necesario
      teamsPromise = db.select().from(teams);
    }
    
    // Esperar a que se complete la consulta del juego
    const game = await gamePromise;
    if (!game) throw new Error("Juego no encontrado");

    // Permitir eventos especiales como "Fin del partido" incluso cuando el juego está finalizado
    const isSystemEvent = event.eventType === "Fin del partido" && !event.playerId;
    
    if (game.status === "finished" && !isSystemEvent) {
      throw new Error("No se pueden registrar eventos en un juego finalizado");
    }

    let eventType = event.eventType;
    let eventTxPromises = [];  // Array para almacenar promesas de transacciones
    let collectiveFoulEvent = null;  // Para almacenar un posible evento adicional de faltas colectivas

    // Si hay un jugador asociado al evento
    if (event.playerId) {
      const player = await playerPromise;
      if (!player) throw new Error(`Jugador ${event.playerId} no encontrado`);

      // Crear un mapa de equipos por ID para acceso rápido
      const allTeams = await teamsPromise || [];
      const teamsMap = new Map(allTeams.map(t => [t.id, t]));
      
      // Obtenemos homeTeam y awayTeam, ya sea del mapa o con consultas individuales
      let homeTeam = teamsMap.get(game.homeTeamId);
      let awayTeam = teamsMap.get(game.awayTeamId);
      
      // Si no tenemos los equipos en el mapa, los obtenemos directamente
      if (!homeTeam) {
        homeTeam = await this.getTeam(game.homeTeamId);
      }
      if (!awayTeam) {
        awayTeam = await this.getTeam(game.awayTeamId);
      }
      if (!homeTeam || !awayTeam) throw new Error("Equipos no encontrados");

      const isHome = parseInt(player.team) === game.homeTeamId;
      const teamType = isHome ? "Local" : "Visitante";

      eventType = `${teamType}: ${player.name} `;
      
      // Variables para actualización de estadísticas
      let points = undefined;
      let rebounds = undefined;
      let assists = undefined;
      let blocks = undefined;
      let fouls = undefined;
      let isTwoPointer = false;
      let isThreePointer = false;
      let isOnePointer = false;
      
      // Nuevos valores para el juego
      let newHomeScore = game.homeScore;
      let newAwayScore = game.awayScore;
      let newHomeFoulsInQuarter = game.homeFoulsInQuarter;
      let newAwayFoulsInQuarter = game.awayFoulsInQuarter;
      let reachedFoulLimit = false;
      
      // Procesar el tipo de evento
      if (event.points) {
        points = event.points;
        eventType += `anotó ${event.points} puntos`;
        
        if (event.points === 2) {
          isTwoPointer = true;
        } else if (event.points === 3) {
          isThreePointer = true;
        } else if (event.points === 1) {
          isOnePointer = true;
        }
        
        // Actualizar marcador
        if (isHome) {
          newHomeScore += event.points;
        } else {
          newAwayScore += event.points;
        }
      } else if (event.eventType.toLowerCase().includes('rebote')) {
        eventType += 'capturó un rebote';
        rebounds = 1;
      } else if (event.eventType.toLowerCase().includes('asistencia')) {
        eventType += 'dio una asistencia';
        assists = 1;
      } else if (event.eventType.toLowerCase().includes('tapón') || event.eventType.toLowerCase().includes('bloqueo')) {
        eventType += 'realizó un tapón';
        blocks = 1;
      } else if (event.eventType.toLowerCase().includes('falta')) {
        fouls = 1;
        
        // Preparar la actualización de faltas colectivas
        if (isHome) {
          newHomeFoulsInQuarter += 1;
          reachedFoulLimit = newHomeFoulsInQuarter === 5;
        } else {
          newAwayFoulsInQuarter += 1;
          reachedFoulLimit = newAwayFoulsInQuarter === 5;
        }
        
        // Actualizar jugador para obtener número de faltas
        const updatedPlayerStats = {
          points: points !== undefined ? player.points + points : player.points,
          rebounds: rebounds !== undefined ? player.rebounds + rebounds : player.rebounds,
          assists: assists !== undefined ? player.assists + assists : player.assists,
          twoPointShots: isTwoPointer ? player.twoPointShots + 1 : player.twoPointShots,
          threePointShots: isThreePointer ? player.threePointShots + 1 : player.threePointShots,
          onePointShots: isOnePointer ? player.onePointShots + 1 : player.onePointShots,
          blocks: blocks !== undefined ? player.blocks + blocks : player.blocks,
          fouls: fouls !== undefined ? player.fouls + fouls : player.fouls
        };
        
        const numFaltas = updatedPlayerStats.fouls;
        eventType += `cometió una falta (${numFaltas}${numFaltas >= 5 ? ' - Fuera por faltas' : ''})`;
        
        // Si se alcanza el límite de faltas colectivas, crear evento adicional
        if (reachedFoulLimit) {
          const teamName = isHome ? homeTeam.name : awayTeam.name;
          collectiveFoulEvent = {
            playerId: null,
            team: null,
            eventType: `¡Límite de faltas colectivas para el equipo ${teamName}!`,
            gameId: game.id,
            timestamp: new Date()
          };
        }
      } else {
        eventType += event.eventType;
      }
      
      // 1. Actualizar estadísticas del jugador
      eventTxPromises.push(
        db.update(players)
          .set({
            points: points !== undefined ? player.points + points : player.points,
            rebounds: rebounds !== undefined ? player.rebounds + rebounds : player.rebounds,
            assists: assists !== undefined ? player.assists + assists : player.assists,
            twoPointShots: isTwoPointer ? player.twoPointShots + 1 : player.twoPointShots,
            threePointShots: isThreePointer ? player.threePointShots + 1 : player.threePointShots,
            onePointShots: isOnePointer ? player.onePointShots + 1 : player.onePointShots,
            blocks: blocks !== undefined ? player.blocks + blocks : player.blocks,
            fouls: fouls !== undefined ? player.fouls + fouls : player.fouls
          })
          .where(eq(players.id, player.id))
      );
      
      // 2. Actualizar marcador y/o faltas colectivas del juego
      if (newHomeScore !== game.homeScore || newAwayScore !== game.awayScore || 
          newHomeFoulsInQuarter !== game.homeFoulsInQuarter || newAwayFoulsInQuarter !== game.awayFoulsInQuarter) {
        eventTxPromises.push(
          db.update(games)
            .set({
              homeScore: newHomeScore,
              awayScore: newAwayScore,
              homeFoulsInQuarter: newHomeFoulsInQuarter,
              awayFoulsInQuarter: newAwayFoulsInQuarter
            })
            .where(eq(games.id, game.id))
        );
      }
    }

    // 3. Ejecutar todas las actualizaciones en paralelo
    if (eventTxPromises.length > 0) {
      await Promise.all(eventTxPromises);
    }
    
    // 4. Insertar el evento principal
    const [newEvent] = await db
      .insert(gameEvents)
      .values({
        ...event,
        eventType,
        timestamp: new Date()
      })
      .returning();
    
    // 5. Insertar evento adicional de faltas colectivas si es necesario
    if (collectiveFoulEvent) {
      await db.insert(gameEvents).values(collectiveFoulEvent);
    }

    console.log(`Evento procesado en ${Date.now() - startTime}ms: ${eventType}`);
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

    console.log(`Buscando jugadores para equipos ${game.homeTeamId} y ${game.awayTeamId}`);
    
    // 1. Obtener TODOS los jugadores de los equipos involucrados
    const allTeamPlayers = await db
      .select()
      .from(players)
      .where(
        or(
          eq(players.team, game.homeTeamId.toString()),
          eq(players.team, game.awayTeamId.toString())
        )
      );
    
    console.log(`Encontrados ${allTeamPlayers.length} jugadores totales en los equipos`);

    // 2. Obtener los jugadores actualmente en juegos activos para evitar asignarlos
    const activeGames = await db
      .select()
      .from(games)
      .where(eq(games.status, 'in_progress'));
    
    const activeGameIds = activeGames.map(g => g.id);
    
    console.log(`Encontrados ${activeGameIds.length} partidos activos`);
    
    // 3. Obtener todos los juegos finalizados
    // Primero, obtenemos los IDs de juegos finalizados que son relevantes
    const gameIds = allTeamPlayers
      .filter(p => p.gameId !== null)
      .map(p => p.gameId as number);
    
    // Luego, obtenemos todos los juegos finalizados
    const finishedGamesForPlayers = await db
      .select()
      .from(games)
      .where(eq(games.status, 'finished'));
    
    // Crear un mapa para acceso más rápido
    const finishedGamesMap = new Map(
      finishedGamesForPlayers.map(game => [game.id, game])
    );
    
    // Generar una lista de los jugadores que ya están en este partido (por si es un reinicio)
    const playerIdsInThisGame = new Set(allTeamPlayers
      .filter(p => p.gameId === gameId)
      .map(p => p.id));
    
    // Preparar las operaciones masivas
    const playerUpdates = []; // Actualizaciones para jugadores existentes
    const newPlayerInserts = []; // Inserciones para jugadores nuevos (clonados)
    
    // 4. Procesar todos los jugadores y preparar las operaciones en lotes
    for (const player of allTeamPlayers) {
      // Si el jugador ya está en este partido, no hacer nada
      if (playerIdsInThisGame.has(player.id)) {
        console.log(`Jugador ${player.name} (#${player.number}) ya está asignado a este partido ${gameId}`);
        continue;
      }
      
      // Si el jugador está en un partido activo, no lo podemos reasignar
      if (player.gameId !== null && activeGameIds.includes(player.gameId)) {
        console.log(`Jugador ${player.name} (#${player.number}) del equipo ${player.team} está en un partido activo (ID: ${player.gameId}). No será reasignado.`);
        continue;
      }

      // Si el jugador está en un partido finalizado, no alteramos su registro original
      // pero creamos uno nuevo (clonado) para este partido
      if (player.gameId !== null && finishedGamesMap.has(player.gameId)) {
        console.log(`Jugador ${player.name} (#${player.number}) del equipo ${player.team} está en un partido finalizado (ID: ${player.gameId}). Se creará una copia para el nuevo partido.`);
        
        // Agregar a la lista de nuevos jugadores a insertar
        newPlayerInserts.push({
          name: player.name,
          number: player.number,
          team: player.team,
          gameId,
          points: 0,
          twoPointShots: 0,
          threePointShots: 0,
          onePointShots: 0,
          rebounds: 0,
          assists: 0,
          blocks: 0,
          fouls: 0
        });
      } else {
        // Si no está en un partido finalizado, agregamos a la lista de actualizaciones
        playerUpdates.push(player.id);
      }
    }
    
    // 5. Realizar las operaciones en lotes
    
    // 5.1 Insertar nuevos jugadores (clonados) en un solo lote
    if (newPlayerInserts.length > 0) {
      console.log(`Insertando ${newPlayerInserts.length} jugadores clonados en un solo lote...`);
      const startTime = Date.now();
      
      const insertedPlayers = await db
        .insert(players)
        .values(newPlayerInserts)
        .returning();
        
      console.log(`Clonación de ${insertedPlayers.length} jugadores completada en ${Date.now() - startTime}ms`);
    }
    
    // 5.2 Actualizar jugadores existentes en un solo lote
    if (playerUpdates.length > 0) {
      console.log(`Actualizando ${playerUpdates.length} jugadores existentes en un solo lote...`);
      const startTime = Date.now();
      
      await db
        .update(players)
        .set({
          gameId,
          points: 0,
          twoPointShots: 0,
          threePointShots: 0,
          onePointShots: 0,
          rebounds: 0,
          assists: 0,
          blocks: 0,
          fouls: 0
        })
        .where(inArray(players.id, playerUpdates));
        
      console.log(`Actualización de ${playerUpdates.length} jugadores completada en ${Date.now() - startTime}ms`);
    }
    
    console.log(`Inicialización de jugadores para el partido ${gameId} completada.`);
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

  async hasActiveGame(teamId: number): Promise<boolean> {
    const activeGames = await db
      .select()
      .from(games)
      .where(
        and(
          or(
            eq(games.homeTeamId, teamId),
            eq(games.awayTeamId, teamId)
          ),
          eq(games.status, 'in_progress')
        )
      );
    
    return activeGames.length > 0;
  }

  async updateGameStatus(gameId: number, status: string): Promise<Game> {
    const game = await this.getGame(gameId);
    if (!game) throw new Error(`Juego ${gameId} no encontrado`);

    // Si el juego está iniciando, primero verificar que los equipos no tengan partidos activos
    if (status === 'in_progress' && game.status === 'pending') {
      // Verificar que el equipo local no tenga partidos activos
      const homeTeamHasActiveGame = await this.hasActiveGame(game.homeTeamId);
      if (homeTeamHasActiveGame) {
        const homeTeam = await this.getTeam(game.homeTeamId);
        throw new Error(`El equipo ${homeTeam?.name || 'local'} ya tiene un partido activo`);
      }
      
      // Verificar que el equipo visitante no tenga partidos activos
      const awayTeamHasActiveGame = await this.hasActiveGame(game.awayTeamId);
      if (awayTeamHasActiveGame) {
        const awayTeam = await this.getTeam(game.awayTeamId);
        throw new Error(`El equipo ${awayTeam?.name || 'visitante'} ya tiene un partido activo`);
      }
      
      // Si llegamos aquí, ninguno de los equipos tiene partidos activos, inicializar jugadores
      await this.initializeGamePlayers(gameId);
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
    // Primero verificar si el jugador existe
    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.id, id));
      
    if (!player) {
      throw new Error(`Jugador ${id} no encontrado`);
    }
    
    // Verificar si el jugador está en un juego activo o finalizado
    if (player.gameId) {
      // Obtener el juego para verificar su estado
      const [game] = await db
        .select()
        .from(games)
        .where(eq(games.id, player.gameId));
        
      // Si el juego está en progreso, no permitir la eliminación
      if (game && game.status === 'in_progress') {
        throw new Error(`No se puede eliminar un jugador que está participando en un juego en progreso (ID: ${game.id})`);
      }
      
      // Si el juego está finalizado, crear una copia independiente para preservar las estadísticas
      if (game && game.status === 'finished') {
        // Primero, guardamos un evento especial que registra el equipo original
        await db
          .insert(gameEvents)
          .values({
            playerId: player.id,
            team: player.team, // El equipo original
            eventType: "player_deleted",
            gameId: game.id,
            points: 0
          });
          
        // Luego marcamos al jugador como eliminado pero mantenemos su asociación con el juego
        await db
          .update(players)
          .set({ 
            team: "", // Vaciar el equipo para indicar que ya no pertenece a ninguno
            gameId: game.id // Mantener la relación con el juego
          })
          .where(eq(players.id, id));
        
        console.log(`Jugador ${player.name} (#${player.number}) eliminado del equipo pero mantenido en el juego ${player.gameId}`);
        return;
      }
    }
    
    // Si no está en ningún juego o está en un juego pendiente, eliminar completamente
    const [deletedPlayer] = await db
      .delete(players)
      .where(eq(players.id, id))
      .returning();
      
    console.log(`Jugador ${deletedPlayer.name} (#${deletedPlayer.number}) eliminado completamente`);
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

  async getGamePlayers(gameId: number): Promise<Player[]> {
    // Primero, obtenemos todos los jugadores directamente asociados al juego
    const allGamePlayers = await db
      .select()
      .from(players)
      .where(eq(players.gameId, gameId));
      
    // Obtener información sobre el juego
    const game = await this.getGame(gameId);
    if (!game) {
      console.log(`Juego ${gameId} no encontrado al obtener jugadores`);
      return allGamePlayers;
    }
    
    console.log(`Obteniendo jugadores para el juego ${gameId}`);
    console.log(`Recuperados ${allGamePlayers.length} jugadores para el juego ${gameId}`);
    
    // Filtrar jugadores duplicados dentro del mismo partido
    // Un jugador se considera duplicado si tiene el mismo nombre+número+equipo
    const uniquePlayers: Record<string, Player> = {};
    
    // Organizar por ID (los IDs más altos tendrán prioridad)
    const sortedPlayers = [...allGamePlayers].sort((a, b) => b.id - a.id);
    
    for (const player of sortedPlayers) {
      const key = `${player.name}-${player.number}-${player.team}`;
      uniquePlayers[key] = player;
    }
    
    const result = Object.values(uniquePlayers);
    
    console.log(`Después de filtrar duplicados, quedan ${result.length} jugadores únicos`);
    console.log(`Detalles de jugadores filtrados: ${JSON.stringify(result)}`);
    
    return result;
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
      .set({ gameId: null as any })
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
  async updateGameChronicle(gameId: number, chronicle: string): Promise<Game> {
    const [game] = await db
      .update(games)
      .set({ chronicle })
      .where(eq(games.id, gameId))
      .returning();

    if (!game) throw new Error(`Juego ${gameId} no encontrado`);
    return game;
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
  
  async deleteEvent(eventId: number): Promise<GameEvent> {
    // Obtener el evento antes de eliminarlo
    const [event] = await db
      .select()
      .from(gameEvents)
      .where(eq(gameEvents.id, eventId));
      
    if (!event) {
      throw new Error("Evento no encontrado");
    }
    
    // Obtener detalles del evento para revertir cambios
    const gameId = event.gameId;
    const game = await this.getGame(gameId);
    if (!game) throw new Error("Juego no encontrado");
    
    // Eliminar el evento
    await db
      .delete(gameEvents)
      .where(eq(gameEvents.id, eventId));
    
    // Revertir estadísticas del juego y del jugador, según el tipo de evento
    if (event.playerId) {
      const player = await this.getPlayer(event.playerId);
      if (player) {
        let pointsAdjustment = 0;
        let reboundsAdjustment = 0;
        let assistsAdjustment = 0;
        let blocksAdjustment = 0;
        let foulsAdjustment = 0;
        let isTwoPointer = false;
        let isThreePointer = false;
        let isOnePointer = false;
        
        // Reversar cambios en puntuación del juego
        const isHome = parseInt(player.team) === game.homeTeamId;
        let homeScoreAdjustment = 0;
        let awayScoreAdjustment = 0;
        
        // Determinar qué estadísticas revertir
        if (event.eventType.includes('anotó')) {
          if (event.eventType.includes('3 puntos') || event.eventType.includes('tres')) {
            pointsAdjustment = -3;
            isThreePointer = true;
            if (isHome) {
              homeScoreAdjustment = -3;
            } else {
              awayScoreAdjustment = -3;
            }
          } else if (event.eventType.includes('1 punto') || event.eventType.includes('tiro libre')) {
            pointsAdjustment = -1;
            isOnePointer = true;
            if (isHome) {
              homeScoreAdjustment = -1;
            } else {
              awayScoreAdjustment = -1;
            }
          } else {
            pointsAdjustment = -2;
            isTwoPointer = true;
            if (isHome) {
              homeScoreAdjustment = -2;
            } else {
              awayScoreAdjustment = -2;
            }
          }
        } else if (event.eventType.includes('rebote')) {
          reboundsAdjustment = -1;
        } else if (event.eventType.includes('asistencia')) {
          assistsAdjustment = -1;
        } else if (event.eventType.includes('tapón')) {
          blocksAdjustment = -1;
        } else if (event.eventType.includes('falta')) {
          foulsAdjustment = -1;
          
          // Revertir faltas colectivas
          if (isHome && game.homeFoulsInQuarter > 0) {
            await db
              .update(games)
              .set({ homeFoulsInQuarter: game.homeFoulsInQuarter - 1 })
              .where(eq(games.id, gameId));
          } else if (!isHome && game.awayFoulsInQuarter > 0) {
            await db
              .update(games)
              .set({ awayFoulsInQuarter: game.awayFoulsInQuarter - 1 })
              .where(eq(games.id, gameId));
          }
        }
        
        // Actualizar puntuación del juego
        if (homeScoreAdjustment !== 0 || awayScoreAdjustment !== 0) {
          await this.updateGameScore(
            gameId, 
            Math.max(0, game.homeScore + homeScoreAdjustment),
            Math.max(0, game.awayScore + awayScoreAdjustment)
          );
        }
        
        // Actualizar estadísticas del jugador
        if (pointsAdjustment !== 0 || reboundsAdjustment !== 0 || assistsAdjustment !== 0 || 
            blocksAdjustment !== 0 || foulsAdjustment !== 0 || isTwoPointer || isThreePointer || isOnePointer) {
          
          await db
            .update(players)
            .set({
              points: Math.max(0, player.points + pointsAdjustment),
              rebounds: Math.max(0, player.rebounds + reboundsAdjustment),
              assists: Math.max(0, player.assists + assistsAdjustment),
              blocks: Math.max(0, player.blocks + blocksAdjustment),
              fouls: Math.max(0, player.fouls + foulsAdjustment),
              twoPointShots: isTwoPointer ? Math.max(0, player.twoPointShots - 1) : player.twoPointShots,
              threePointShots: isThreePointer ? Math.max(0, player.threePointShots - 1) : player.threePointShots,
              onePointShots: isOnePointer ? Math.max(0, player.onePointShots - 1) : player.onePointShots
            })
            .where(eq(players.id, player.id));
        }
      }
    }
    
    return event;
  }
}

export const storage = new DatabaseStorage();