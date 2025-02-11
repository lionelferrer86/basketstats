import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertPlayerSchema, insertEventSchema, insertTeamSchema, insertGameSchema } from "@shared/schema";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

async function interpretVoiceCommand(command: string, teamNames: { home: string; away: string }) {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo-0125",
      messages: [
        {
          role: "system",
          content: `Eres un asistente especializado en interpretar comandos de voz para registrar eventos de un juego de baloncesto.

          IMPORTANTE: Debes generar exactamente los mismos tipos de eventos que se usan en los botones de la aplicación.

          TIPOS DE EVENTOS:
          1. Anotación de 3 puntos:
             eventType: "Anotación de 3 puntos"
             points: 3

          2. Anotación de 2 puntos:
             eventType: "Anotación de 2 puntos"
             points: 2

          3. Rebote:
             eventType: "Capturó un rebote"
             rebounds: 1

          4. Asistencia:
             eventType: "Dio una asistencia"
             assists: 1

          5. Falta:
             eventType: "falta"

          REGLAS DE INTERPRETACIÓN:

          A. Anotaciones:
             - Si dice "triple", "tres", "3 puntos" → eventType: "Anotación de 3 puntos", points: 3
             - Si dice "doble", "dos", "2 puntos", "canasta" → eventType: "Anotación de 2 puntos", points: 2
             - Si solo dice "punto" o "puntos" sin especificar → eventType: "Anotación de 2 puntos", points: 2

          B. Rebotes:
             - Si dice "rebote" → eventType: "Capturó un rebote", rebounds: 1

          C. Asistencias:
             - Si dice "asistencia" → eventType: "Dio una asistencia", assists: 1

          D. Faltas:
             - Si dice "falta" → eventType: "falta"

          E. Identificación del jugador (siempre extraer como número):
             - "número X"
             - "jugador X"
             - "el X"
             - "#X"
             - o solo el número "X"

          F. Identificación del equipo:
             - Para home: "${teamNames.home}", "local", "locales", "casa" → team: "home"
             - Para away: "${teamNames.away}", "visitante", "visitantes" → team: "away"

          ESTRUCTURA JSON REQUERIDA:
          {
            "playerId": número del jugador (requerido),
            "team": "home" o "away" (requerido),
            "eventType": uno de los tipos exactos mencionados arriba (requerido),
            "points": número (solo para anotaciones),
            "rebounds": número (solo para rebotes),
            "assists": número (solo para asistencias)
          }

          EJEMPLOS:
          Input: "triple para el 10"
          Output: {
            "playerId": 10,
            "team": "home",
            "eventType": "Anotación de 3 puntos",
            "points": 3
          }

          Input: "rebote del jugador 21"
          Output: {
            "playerId": 21,
            "team": "home",
            "eventType": "Capturó un rebote",
            "rebounds": 1
          }

          Input: "asistencia del número 15"
          Output: {
            "playerId": 15,
            "team": "home",
            "eventType": "Dio una asistencia",
            "assists": 1
          }

          Input: "falta para el 22"
          Output: {
            "playerId": 22,
            "team": "home",
            "eventType": "falta"
          }

          Si no puedes interpretar claramente el comando, devuelve null.
          Responde SOLO con el JSON, sin texto adicional.`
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
    return result;
  } catch (error: any) {
    console.error("Error interpretando comando:", error);
    if (error.status === 429) {
      throw new Error("Límite de API excedido. Por favor intenta más tarde.");
    }
    throw new Error("Error al procesar el comando: " + error.message);
  }
}

export function registerRoutes(app: Express): Server {
  app.get("/api/players", async (_req, res) => {
    const players = await storage.getPlayers();
    res.json(players);
  });

  app.post("/api/players", async (req, res) => {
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

  app.post("/api/events", async (req, res) => {
    const result = insertEventSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ message: "Invalid event data" });
      return;
    }

    try {
      const event = await storage.addEvent(result.data);
      res.json(event);
    } catch (error: any) {
      res.status(500).json({ 
        message: error.message || "Error al registrar el evento" 
      });
    }
  });

  app.post("/api/interpret-command", async (req, res) => {
    const { command, teamNames } = req.body;
    if (!command) {
      res.status(400).json({ message: "El comando es requerido" });
      return;
    }

    if (!teamNames) {
      res.status(400).json({ message: "Los nombres de los equipos son requeridos" });
      return;
    }

    try {
      console.log("Recibido comando para interpretar:", command);
      console.log("Nombres de equipos:", teamNames);

      const interpretation = await interpretVoiceCommand(command, teamNames);
      console.log("Interpretación del comando:", interpretation);

      if (!interpretation) {
        res.status(400).json({ 
          message: "No se pudo interpretar el comando. Por favor intenta de otra manera." 
        });
        return;
      }

      // Convertir playerId a número en caso de que venga como string
      if (typeof interpretation.playerId === 'string') {
        interpretation.playerId = parseInt(interpretation.playerId);
      }

      // Verificar si el jugador existe antes de procesar el comando
      console.log("Buscando jugador:", interpretation.playerId, interpretation.team);
      const player = await storage.getPlayer(interpretation.playerId, interpretation.team);

      if (!player) {
        const teamMsg = interpretation.team ? ` del equipo ${interpretation.team === 'home' ? teamNames.home : teamNames.away}` : '';
        console.log("Jugador no encontrado:", interpretation.playerId, teamMsg);
        res.status(404).json({ 
          message: `No existe el jugador número ${interpretation.playerId}${teamMsg}` 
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

  app.post("/api/teams", async (req, res) => {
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
      const game = await storage.getGame(parseInt(req.params.id));
      if (!game) {
        res.status(404).json({ message: "Juego no encontrado" });
        return;
      }

      // Si el juego está pendiente, iniciarlo automáticamente
      if (game.status === "pending") {
        console.log(`Iniciando juego ${game.id} automáticamente`);
        const updatedGame = await storage.updateGameStatus(game.id, "in_progress");
        res.json(updatedGame);
        return;
      }

      res.json(game);
    } catch (error: any) {
      console.error('Error getting game:', error);
      res.status(500).json({ 
        message: error.message || "Error al obtener el juego" 
      });
    }
  });

  app.post("/api/games", async (req, res) => {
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

  app.patch("/api/games/:id/status", async (req, res) => {
    const { status } = req.body;
    if (!status || !["pending", "in_progress", "finished"].includes(status)) {
      res.status(400).json({ message: "Estado inválido" });
      return;
    }

    try {
      const game = await storage.updateGameStatus(parseInt(req.params.id), status);
      res.json(game);
    } catch (error: any) {
      res.status(500).json({ 
        message: error.message || "Error al actualizar el estado del juego" 
      });
    }
  });

  app.post("/api/games/:id/finish", async (req, res) => {
    try {
      const game = await storage.updateGameStatus(parseInt(req.params.id), "finished");
      res.json(game);
    } catch (error: any) {
      res.status(500).json({ 
        message: error.message || "Error al finalizar el juego" 
      });
    }
  });

  app.delete("/api/players/:id", async (req, res) => {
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

  app.delete("/api/games/:id", async (req, res) => {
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

  const httpServer = createServer(app);
  return httpServer;
}