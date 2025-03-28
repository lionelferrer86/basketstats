import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { insertPlayerSchema, insertEventSchema, insertTeamSchema, insertGameSchema } from "@shared/schema";
import OpenAI from "openai";
import jwt from "jsonwebtoken";
import crypto from "crypto";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY?.trim(),
});

// Lista de clientes WebSocket conectados (global para que sea accesible en toda la aplicación)
const clients = new Map<WebSocket, { gameId?: number }>();

// Función para enviar actualizaciones a los clientes suscritos a un juego específico
function broadcastUpdate(gameId: number, type: string, data: any) {
  const update = JSON.stringify({ type, data });
  
  console.log(`Enviando actualización de tipo ${type} para el juego ${gameId}`);
  
  // Enviar a todos los clientes suscritos a este juego
  clients.forEach((client, ws) => {
    // Si el cliente está suscrito a este juego y el socket está abierto
    if (client.gameId === gameId && ws.readyState === WebSocket.OPEN) {
      ws.send(update);
    }
  });
}

async function interpretVoiceCommand(command: string, teamNames: { home: string; away: string }, preselectedTeam?: 'home' | 'away') {
  try {
    console.log("Interpretando comando:", command);
    console.log("Nombres de equipos:", teamNames);
    console.log("Equipo preseleccionado:", preselectedTeam || "ninguno");

    // Si hay un equipo preseleccionado, usamos un sistema simplificado que solo busca:
    // 1. Qué acción se está realizando (tiro libre, triple, etc)
    // 2. El número del jugador
    // Y asigna automáticamente el equipo preseleccionado
    // En este escenario, el equipo NUNCA debe provenir del comando
    let teamContext;
    
    if (preselectedTeam) {
      teamContext = `INSTRUCCIÓN CRÍTICA: IGNORA COMPLETAMENTE cualquier mención de equipo en el comando del usuario.
         El usuario ha seleccionado explícitamente el equipo "${preselectedTeam}" (${preselectedTeam === 'home' ? teamNames.home : teamNames.away}) antes de hablar.
         DEBES fijar team: "${preselectedTeam}" en tu respuesta JSON sin excepciones.
         La única tarea es identificar: 1) la acción (triple, rebote, etc.) y 2) el número del jugador.
         NUNCA uses información del comando para determinar el equipo.`;
    } else {
      teamContext = `Si no se menciona el equipo, asume "home".`;
    }

    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo-0125",
      messages: [
        {
          role: "system",
          content: `Eres un asistente que interpreta comandos de voz en español para registrar acciones en un juego de baloncesto.

EVENTOS DISPONIBLES:
1. Canasta de 3 puntos → "Anotación de 3 puntos" (points: 3)
2. Canasta de 2 puntos → "Anotación de 2 puntos" (points: 2)
3. Tiro libre → "Anotación de 1 punto" (points: 1)
4. Rebote → "Capturó un rebote" (rebounds: 1)
5. Asistencia → "Dio una asistencia" (assists: 1)
6. Tapón → "Realizó un tapón" (blocks: 1)
7. Falta → "falta"

REGLAS:
1. Número del jugador:
   - Extrae el número mencionado en el comando
   - Ejemplo: "el 23", "número 10", "jugador 5" → playerId: 23, 10, 5
   - Si no hay un número claro, devuelve null

2. Equipo:
   - Local/Casa → team: "home"
   - Visitante → team: "away"
   - Si se menciona "${teamNames.home}" → team: "home"
   - Si se menciona "${teamNames.away}" → team: "away"
   - ${teamContext}

3. Tipo de canasta:
   - "triple", "tres", "3 puntos" → "Anotación de 3 puntos"
   - "doble", "dos", "2 puntos", "canasta" → "Anotación de 2 puntos"
   - "tiro libre", "libre", "uno", "1 punto" → "Anotación de 1 punto"

IMPORTANTE: Si no puedes extraer un número de jugador válido o identificar claramente la acción, devuelve null.

Devuelve un JSON con esta estructura:
{
  "playerId": número del jugador,
  "team": "home" o "away",
  "eventType": tipo exacto del evento,
  "points": número (solo para canastas),
  "rebounds": número (solo para rebotes),
  "assists": número (solo para asistencias),
  "blocks": número (solo para tapones)
}

Solo responde con el JSON, sin texto adicional.`
        },
        {
          role: "user",
          content: command
        }
      ],
      response_format: { type: "json_object" }
    });

    if (!response.choices[0].message.content) {
      console.error("OpenAI returned empty content");
      return null;
    }

    const result = JSON.parse(response.choices[0].message.content);
    console.log("OpenAI interpretó:", result);

    // Si el resultado es un objeto vacío o no tiene playerId, devolver null
    if (!result || Object.keys(result).length === 0 || !result.playerId) {
      console.log("Interpretación inválida o incompleta:", result);
      return null;
    }

    return result;
  } catch (error: any) {
    console.error("Error interpretando comando:", error);
    if (error.status === 429) {
      throw new Error("Límite de API excedido. Por favor intenta más tarde.");
    }
    throw new Error("Error al procesar el comando: " + error.message);
  }
}

async function generateGameChronicle(game: any, events: any[], teamNames: { home: string, away: string }, players: any[]) {
  try {
    // Encontrar los goleadores de cada equipo
    const homePlayers = players.filter(p => parseInt(p.team) === game.homeTeamId);
    const awayPlayers = players.filter(p => parseInt(p.team) === game.awayTeamId);

    const homeTopScorer = homePlayers.reduce((max, player) => 
      player.points > max.points ? player : max, homePlayers[0]);
    const awayTopScorer = awayPlayers.reduce((max, player) => 
      player.points > max.points ? player : max, awayPlayers[0]);

    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo-0125",
      messages: [
        {
          role: "system",
          content: `Eres un periodista deportivo especializado en baloncesto. 
Tu tarea es escribir una crónica deportiva profesional sobre un partido de baloncesto.
Usa un estilo periodístico, enfocándote en los momentos más destacados y la narrativa del juego.
La crónica debe tener 2-3 párrafos y no exceder los 1000 caracteres.

REGLAS IMPORTANTES:
1. NO MENCIONES a aficionados, espectadores, público, grada, o cualquier referencia a personas viendo el partido.
2. Enfócate EXCLUSIVAMENTE en las acciones de juego, los jugadores y el desarrollo del partido.
3. Menciona al menos 2-3 eventos específicos del juego (puntos clave, jugadas destacadas)
4. Menciona acciones destacadas de otros jugadores además de los máximos anotadores
5. Al final, en un ÚNICO renglón separado, menciona a los máximos anotadores de cada equipo en este formato exacto:
   "Máximos anotadores: [Nombre Jugador Local] ([Equipo Local]) con [X] puntos y [Nombre Jugador Visitante] ([Equipo Visitante]) con [Y] puntos."`
        },
        {
          role: "user",
          content: `Escribe una crónica del partido entre ${teamNames.home} y ${teamNames.away}.
Resultado final: ${teamNames.home} ${game.homeScore} - ${game.awayScore} ${teamNames.away}

Eventos destacados del partido:
${events.map(e => `- ${e.eventType}`).join('\n')}

Máximos anotadores:
${homeTopScorer?.name} (${teamNames.home}): ${homeTopScorer?.points} puntos
${awayTopScorer?.name} (${teamNames.away}): ${awayTopScorer?.points} puntos

Escribe la crónica en español, usando un estilo periodístico profesional. No excedas los 1000 caracteres.
IMPORTANTE: NO MENCIONES a aficionados, espectadores, público o gradas. Enfócate EXCLUSIVAMENTE en los jugadores y las acciones de juego.`
        }
      ]
    });

    return response.choices[0].message.content || "No se pudo generar la crónica del partido.";
  } catch (error: any) {
    console.error("Error generando crónica:", error);
    throw new Error("Error al generar la crónica del partido: " + error.message);
  }
}

// Contraseña por defecto para la aplicación (solo se usa si no existe APP_PASSWORD)
const DEFAULT_PASSWORD = 'basquetlbm2024';

// Secret para firmar los tokens JWT
// Usamos la variable de entorno APP_PASSWORD como base para el JWT_SECRET
// o la contraseña por defecto si no está disponible
const JWT_SECRET = process.env.APP_PASSWORD || DEFAULT_PASSWORD;

// Middleware para verificar JWT y autenticar al usuario
const authenticateJWT = (req: any, res: any, next: any) => {
  // Obtener el token del header de autorización
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'No autorizado' });
  }

  const token = authHeader.split(' ')[1];
  
  try {
    jwt.verify(token, JWT_SECRET);
    next();
  } catch (error) {
    console.log("Error verificando token JWT:", error);
    return res.status(403).json({ message: 'Token inválido o expirado' });
  }
};

export function registerRoutes(app: Express): Server {
  // Ruta de autenticación
  app.post("/api/auth/login", async (req, res) => {
    const { password } = req.body;
    
    if (!password) {
      return res.status(400).json({ message: "La contraseña es requerida" });
    }
    
    // Usar la contraseña de la variable de entorno o la contraseña por defecto
    const appPassword = process.env.APP_PASSWORD || DEFAULT_PASSWORD;
    
    if (password !== appPassword) {
      console.log("Intento de acceso fallido con contraseña incorrecta");
      return res.status(401).json({ message: "Contraseña incorrecta" });
    }
    
    // Crear un token JWT que expire en 7 días
    const token = jwt.sign({}, JWT_SECRET, { expiresIn: '7d' });
    
    res.json({ token });
  });
  app.get("/api/players", async (_req, res) => {
    const players = await storage.getPlayers();
    res.json(players);
  });

  app.post("/api/players", authenticateJWT, async (req, res) => {
    const result = insertPlayerSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ message: "Invalid player data" });
      return;
    }

    try {
      const player = await storage.addPlayer(result.data);
      res.json(player);
    } catch (error: any) {
      res.status(500).json({
        message: error.message || "Error al añadir jugador"
      });
    }
  });

  app.post("/api/players/:id/stats", async (req, res) => {
    const { points, rebounds, assists } = req.body;
    const playerId = parseInt(req.params.id);

    try {
      const isTwoPointer = points === 2;
      const isThreePointer = points === 3;

      const player = await storage.updatePlayerStats(
        playerId,
        points,
        rebounds,
        assists,
        isTwoPointer,
        isThreePointer
      );
      res.json(player);
    } catch (error) {
      res.status(404).json({ message: "Player not found" });
    }
  });

  app.get("/api/events", async (_req, res) => {
    const events = await storage.getEvents();
    res.json(events);
  });
  
  app.get("/api/games/:id/events", async (req, res) => {
    try {
      const gameId = parseInt(req.params.id);
      const events = await storage.getGameEvents(gameId);
      res.json(events);
    } catch (error: any) {
      res.status(500).json({
        message: error.message || "Error al obtener los eventos del juego"
      });
    }
  });
  
  app.delete("/api/events/:id", async (req, res) => {
    try {
      const eventId = parseInt(req.params.id);
      const event = await storage.deleteEvent(eventId);
      
      // Notificar a todos los clientes conectados sobre la eliminación del evento
      broadcastUpdate(event.gameId, 'event-deleted', { eventId: event.id, gameId: event.gameId });
      
      // Obtener el juego actualizado para enviar las puntuaciones actualizadas
      const game = await storage.getGame(event.gameId);
      if (game) {
        broadcastUpdate(event.gameId, 'game-update', game);
      }
      
      // Obtener jugadores actualizados si el evento afectaba a estadísticas
      if (event.playerId) {
        const players = await storage.getGamePlayers(event.gameId);
        broadcastUpdate(event.gameId, 'players-update', players);
      }
      
      res.json({ message: "Evento eliminado correctamente", eventId: event.id });
    } catch (error: any) {
      console.error("Error al eliminar evento:", error);
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/events", async (req, res) => {
    const result = insertEventSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ message: "Invalid event data" });
      return;
    }

    try {
      const event = await storage.addEvent(result.data);
      
      // Emitir actualización en tiempo real
      broadcastUpdate(event.gameId, 'new-event', event);
      
      // Si el evento afecta al puntaje, enviar también una actualización del juego
      if (event.points) {
        const game = await storage.getGame(event.gameId);
        if (game) {
          broadcastUpdate(event.gameId, 'game-update', game);
        }
      }
      
      res.json(event);
    } catch (error: any) {
      res.status(500).json({
        message: error.message || "Error al registrar el evento"
      });
    }
  });

  app.post("/api/interpret-command", async (req, res) => {
    const { command, teamNames, gameId, preselectedTeam } = req.body;
    if (!command) {
      res.status(400).json({ message: "El comando es requerido" });
      return;
    }

    if (!teamNames) {
      res.status(400).json({ message: "Los nombres de los equipos son requeridos" });
      return;
    }

    try {
      console.log("=======================================");
      console.log("NUEVA SOLICITUD DE INTERPRETACIÓN DE COMANDO");
      console.log("Recibido comando para interpretar:", command);
      console.log("Nombres de equipos:", teamNames);
      console.log("ID del juego:", gameId);
      console.log("Equipo preseleccionado:", preselectedTeam || "ninguno");

      // Interpretación estricta con equipo preseleccionado
      // Verificamos que tengamos un equipo preseleccionado válido
      let forcedTeam = null;
      if (preselectedTeam && (preselectedTeam === 'home' || preselectedTeam === 'away')) {
        console.log(`Usando equipo preseleccionado: ${preselectedTeam} (${preselectedTeam === 'home' ? teamNames.home : teamNames.away})`);
        forcedTeam = preselectedTeam;
      }

      // Intentar interpretar el comando
      let interpretation = await interpretVoiceCommand(command, teamNames, forcedTeam);
      console.log("Interpretación del comando:", interpretation);

      if (!interpretation) {
        res.status(400).json({
          message: "No se pudo interpretar el comando. Por favor intenta de otra manera."
        });
        return;
      }
      
      // Forzar SIEMPRE el equipo preseleccionado si existe
      // Esta es una protección adicional en caso de que OpenAI ignore nuestras instrucciones
      if (forcedTeam) {
        if (interpretation.team !== forcedTeam) {
          console.log(`CORRECCIÓN CRÍTICA: OpenAI devolvió equipo "${interpretation.team}" a pesar de instrucciones. Forzando a "${forcedTeam}"`);
          interpretation.team = forcedTeam;
        } else {
          console.log(`Verificación: OpenAI respetó el equipo preseleccionado: ${forcedTeam}`);
        }
      }

      // Convertir playerId a número en caso de que venga como string
      if (typeof interpretation.playerId === 'string') {
        interpretation.playerId = parseInt(interpretation.playerId);
      }

      // Obtener información del juego para saber los IDs reales de los equipos
      let homeTeamId = 1;
      let awayTeamId = 2;
      
      if (gameId) {
        const game = await storage.getGame(gameId);
        if (game) {
          homeTeamId = game.homeTeamId;
          awayTeamId = game.awayTeamId;
          console.log("IDs de equipo para el juego:", { homeTeamId, awayTeamId });
        }
      }

      // Usar los IDs reales de los equipos en lugar de valores estáticos
      const teamIdStr = interpretation.team === 'home' ? homeTeamId.toString() : awayTeamId.toString();

      console.log("Buscando jugador:", {
        number: interpretation.playerId,
        team: teamIdStr,
        teamType: interpretation.team,
        homeTeamId,
        awayTeamId
      });

      // Usar el ID correcto del equipo para buscar al jugador por número
      const teamId = parseInt(teamIdStr);
      
      // Si es un juego específico, busca el jugador en los jugadores de ese juego
      let player = null;
      if (gameId) {
        const gamePlayers = await storage.getGamePlayers(gameId);
        console.log("Jugadores del juego:", gamePlayers.map(p => ({ id: p.id, name: p.name, number: p.number, team: p.team })));
        
        player = gamePlayers.find(p => 
          p.number === interpretation.playerId && 
          p.team === teamIdStr
        );
      } else {
        // Fallback a la búsqueda normal si no es un juego específico
        player = await storage.getPlayer(interpretation.playerId, teamId);
      }

      if (!player) {
        const teamMsg = interpretation.team === 'home' ? teamNames.home : teamNames.away;
        console.log("Jugador no encontrado:", {
          number: interpretation.playerId,
          team: teamIdStr,
          teamName: teamMsg
        });
        res.status(404).json({
          message: `No existe el jugador número ${interpretation.playerId} del equipo ${teamMsg}`
        });
        return;
      }

      console.log("Jugador encontrado:", player);
      console.log("Enviando interpretación:", interpretation);
      res.json(interpretation);
    } catch (error: any) {
      console.error("Error en /api/interpret-command:", error);
      res.status(500).json({
        message: error.message || "Error al procesar el comando"
      });
    }
  });

  app.get("/api/teams", async (_req, res) => {
    const teams = await storage.getTeams();
    res.json(teams);
  });

  app.post("/api/teams", authenticateJWT, async (req, res) => {
    const result = insertTeamSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ message: "Invalid team data" });
      return;
    }

    try {
      const team = await storage.addTeam(result.data);
      res.json(team);
    } catch (error: any) {
      res.status(500).json({
        message: error.message || "Error al añadir equipo"
      });
    }
  });

  app.get("/api/games", async (_req, res) => {
    const games = await storage.getGames();
    res.json(games);
  });

  app.get("/api/games/:id", async (req, res) => {
    try {
      const gameId = parseInt(req.params.id);
      const game = await storage.getGame(gameId);
      if (!game) {
        res.status(404).json({ message: "Juego no encontrado" });
        return;
      }

      // Si el juego está pendiente, iniciarlo automáticamente
      if (game.status === "pending") {
        console.log(`Iniciando juego ${game.id} automáticamente`);
        try {
          const updatedGame = await storage.updateGameStatus(game.id, "in_progress");
          
          // Obtener jugadores después de la inicialización
          const gamePlayers = await storage.getGamePlayers(gameId);
          console.log(`Juego ${gameId} iniciado con ${gamePlayers.length} jugadores`);
          
          // Notificar a los clientes sobre la actualización del juego y los jugadores
          broadcastUpdate(gameId, 'game-update', updatedGame);
          broadcastUpdate(gameId, 'players-update', gamePlayers);
          
          res.json(updatedGame);
          return;
        } catch (error: any) {
          console.error('Error iniciando juego automáticamente:', error);
          // Devolver el juego sin iniciar y el mensaje de error
          res.status(400).json({
            message: error.message,
            game: game
          });
          return;
        }
      }

      res.json(game);
    } catch (error: any) {
      console.error('Error getting game:', error);
      res.status(500).json({
        message: error.message || "Error al obtener el juego"
      });
    }
  });

  app.post("/api/games", authenticateJWT, async (req, res) => {
    const result = insertGameSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ message: "Invalid game data" });
      return;
    }

    try {
      const game = await storage.addGame(result.data);
      res.json(game);
    } catch (error: any) {
      res.status(500).json({
        message: error.message || "Error al crear el juego"
      });
    }
  });

  app.patch("/api/games/:id/status", authenticateJWT, async (req, res) => {
    const { status } = req.body;
    if (!status || !["pending", "in_progress", "finished"].includes(status)) {
      res.status(400).json({ message: "Estado inválido" });
      return;
    }

    try {
      const gameId = parseInt(req.params.id);
      const game = await storage.updateGameStatus(gameId, status);
      
      // Si el juego está iniciando, notificar a los clientes conectados
      if (status === 'in_progress') {
        const gamePlayers = await storage.getGamePlayers(gameId);
        broadcastUpdate(gameId, 'game-update', game);
        broadcastUpdate(gameId, 'players-update', gamePlayers);
      }
      
      res.json(game);
    } catch (error: any) {
      console.error('Error al actualizar estado del juego:', error);
      res.status(400).json({
        message: error.message || "Error al actualizar el estado del juego"
      });
    }
  });

  app.post("/api/games/:id/finish", authenticateJWT, async (req, res) => {
    try {
      const gameId = parseInt(req.params.id);
      const game = await storage.updateGameStatus(gameId, "finished");
      
      // Registrar evento de finalización del partido
      const event = await storage.addEvent({
        playerId: null,
        team: null,
        eventType: "Fin del partido",
        gameId: gameId
      });
      
      // Enviar actualizaciones por WebSocket
      broadcastUpdate(gameId, 'new-event', event);
      broadcastUpdate(gameId, 'game-update', game);
      broadcastUpdate(gameId, 'game-finished', { gameId });
      
      res.json(game);
    } catch (error: any) {
      console.error('Error al finalizar el juego:', error);
      res.status(400).json({
        message: error.message || "Error al finalizar el juego"
      });
    }
  });

  app.delete("/api/players/:id", authenticateJWT, async (req, res) => {
    const playerId = parseInt(req.params.id);
    try {
      await storage.deletePlayer(playerId);
      res.status(200).json({ message: "Jugador eliminado correctamente" });
    } catch (error: any) {
      res.status(500).json({
        message: error.message || "Error al eliminar el jugador"
      });
    }
  });

  app.delete("/api/teams/:id", authenticateJWT, async (req, res) => {
    try {
      const teamId = parseInt(req.params.id);
      await storage.deleteTeam(teamId);
      res.status(200).json({ message: "Equipo eliminado correctamente" });
    } catch (error: any) {
      res.status(500).json({
        message: error.message || "Error al eliminar el equipo"
      });
    }
  });

  app.delete("/api/games/:id", authenticateJWT, async (req, res) => {
    try {
      const gameId = parseInt(req.params.id);
      await storage.deleteGame(gameId);
      res.status(200).json({ message: "Juego eliminado correctamente" });
    } catch (error: any) {
      res.status(500).json({
        message: error.message || "Error al eliminar el juego"
      });
    }
  });

  app.get("/api/games/:id/players", async (req, res) => {
    try {
      console.log(`Obteniendo jugadores para el juego ${req.params.id}`);
      const gamePlayers = await storage.getGamePlayers(parseInt(req.params.id));
      console.log(`Recuperados ${gamePlayers.length} jugadores para el juego ${req.params.id}`);
      console.log('Detalles de jugadores:', gamePlayers);
      res.json(gamePlayers);
    } catch (error: any) {
      console.error('Error getting game players:', error);
      res.status(500).json({
        message: error.message || "Error al obtener los jugadores del partido"
      });
    }
  });

  app.post("/api/games/:id/next-quarter", authenticateJWT, async (req, res) => {
    try {
      const game = await storage.getGame(parseInt(req.params.id));
      if (!game) {
        res.status(404).json({ message: "Juego no encontrado" });
        return;
      }

      if (game.status === "finished") {
        res.status(400).json({ message: "No se puede avanzar el cuarto en un juego finalizado" });
        return;
      }

      const quarterDescription = game.quarter <= 4
        ? `${game.quarter}º Cuarto`
        : `Over Time ${game.quarter - 4}`;

      // Registrar el evento de fin de cuarto
      const event = await storage.addEvent({
        playerId: null, // Evento del sistema
        team: null, // Evento del sistema
        eventType: `Fin del ${quarterDescription}`,
        gameId: game.id
      });
      
      // Enviar la actualización del evento por WebSocket
      broadcastUpdate(game.id, 'new-event', event);

      // Avanzar al siguiente cuarto
      const updatedGame = await storage.updateGameQuarter(game.id, game.quarter + 1);
      
      // Enviar la actualización del juego por WebSocket
      broadcastUpdate(game.id, 'game-update', updatedGame);
      
      res.json(updatedGame);
    } catch (error: any) {
      res.status(500).json({
        message: error.message || "Error al avanzar al siguiente cuarto"
      });
    }
  });

  app.get("/api/games/:id/chronicle", async (req, res) => {
    try {
      const game = await storage.getGame(parseInt(req.params.id));
      if (!game) {
        res.status(404).json({ message: "Juego no encontrado" });
        return;
      }

      // Si ya existe una crónica, devolverla
      if (game.chronicle) {
        res.json({ chronicle: game.chronicle });
        return;
      }

      const events = await storage.getEvents();
      const gameEvents = events.filter(e => e.gameId === game.id);
      const players = await storage.getGamePlayers(game.id);

      // Obtener los nombres de los equipos
      const homeTeam = await storage.getTeam(game.homeTeamId);
      const awayTeam = await storage.getTeam(game.awayTeamId);
      if (!homeTeam || !awayTeam) {
        res.status(404).json({ message: "Equipos no encontrados" });
        return;
      }

      const chronicle = await generateGameChronicle(game, gameEvents, {
        home: homeTeam.name,
        away: awayTeam.name
      }, players);

      // Guardar la crónica en la base de datos
      await storage.updateGameChronicle(game.id, chronicle);

      res.json({ chronicle });
    } catch (error: any) {
      res.status(500).json({
        message: error.message || "Error al generar la crónica del partido"
      });
    }
  });

  const httpServer = createServer(app);
  
  // Configurar el servidor WebSocket
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  
  wss.on('connection', (ws) => {
    console.log('Cliente WebSocket conectado');
    clients.set(ws, {});
    
    // Escuchar mensajes del cliente
    ws.on('message', (message) => {
      try {
        const data = JSON.parse(message.toString());
        
        // Si el cliente envía un gameId, lo asociamos con esa conexión
        if (data.type === 'subscribe' && data.gameId) {
          console.log(`Cliente suscrito al juego ${data.gameId}`);
          clients.set(ws, { gameId: parseInt(data.gameId) });
        }
      } catch (error) {
        console.error('Error procesando mensaje WebSocket:', error);
      }
    });
    
    // Cuando el cliente se desconecta
    ws.on('close', () => {
      console.log('Cliente WebSocket desconectado');
      clients.delete(ws);
    });
  });
  
  return httpServer;
}