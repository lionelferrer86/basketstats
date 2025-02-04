import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertPlayerSchema, insertEventSchema } from "@shared/schema";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

async function interpretVoiceCommand(command: string) {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo-0125",
      messages: [
        {
          role: "system",
          content: `Eres un asistente especializado en interpretar comandos de voz para un juego de baloncesto.
          Debes extraer: el número del jugador, y la acción (puntos o rebotes).
          Responde con un JSON que incluya:
          - playerId: número del jugador
          - eventType: descripción de la acción
          - points: número de puntos (si es una anotación)
          - rebounds: número de rebotes (si es un rebote)

          Solo responde con el JSON, sin texto adicional.
          Si no puedes interpretar el comando, responde null.`
        },
        {
          role: "user",
          content: command
        }
      ],
      response_format: { type: "json_object" }
    });

    return JSON.parse(response.choices[0].message.content);
  } catch (error) {
    console.error("Error interpretando comando:", error);
    return null;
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
    const player = await storage.addPlayer(result.data);
    res.json(player);
  });

  app.post("/api/players/:id/stats", async (req, res) => {
    const { points, rebounds, assists } = req.body;
    const playerId = parseInt(req.params.id);

    try {
      const player = await storage.updatePlayerStats(
        playerId,
        points,
        rebounds,
        assists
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
    const event = await storage.addEvent(result.data);
    res.json(event);
  });

  // Nuevo endpoint para interpretar comandos de voz
  app.post("/api/interpret-command", async (req, res) => {
    const { command } = req.body;
    if (!command) {
      res.status(400).json({ message: "Command is required" });
      return;
    }

    const interpretation = await interpretVoiceCommand(command);
    res.json(interpretation);
  });

  const httpServer = createServer(app);
  return httpServer;
}