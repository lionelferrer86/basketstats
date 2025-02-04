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
          content: `Eres un asistente para un juego de baloncesto que interpreta comandos de voz.

          TAREA:
          Analiza el comando y extrae:
          1. El número del jugador
          2. El tipo de acción (puntos o rebote)
          3. La cantidad de puntos (si es una anotación)

          REGLAS:
          - Si el comando menciona "canasta", "anotación", o similares, es una acción de puntos
          - Si dice "dos" o "2", son 2 puntos
          - Si dice "tres" o "3", son 3 puntos
          - Si dice "rebote" o similar, es una acción de rebote
          - El número del jugador puede aparecer como "número X", "el X", o solo "X"
          - Si no puedes identificar claramente la acción o el jugador, responde null

          EJEMPLOS:
          "tres puntos para el 22" -> { "playerId": 22, "eventType": "Anotación de 3 puntos", "points": 3 }
          "el 5 hace una canasta" -> { "playerId": 5, "eventType": "Anotación de 2 puntos", "points": 2 }
          "rebote para el 22" -> { "playerId": 22, "eventType": "Capturó un rebote", "rebounds": 1 }

          Responde SOLO con el JSON, sin texto adicional.`
        },
        {
          role: "user",
          content: command
        }
      ],
      response_format: { type: "json_object" }
    });

    const result = JSON.parse(response.choices[0].message.content);
    console.log("OpenAI interpretó:", result);
    return result;
  } catch (error: any) {
    console.error("Error interpretando comando:", error.message);
    if (error.status === 429) {
      throw new Error("Límite de API excedido. Por favor intenta más tarde.");
    }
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

  app.post("/api/interpret-command", async (req, res) => {
    const { command } = req.body;
    if (!command) {
      res.status(400).json({ message: "Command is required" });
      return;
    }

    try {
      const interpretation = await interpretVoiceCommand(command);
      if (!interpretation) {
        res.status(400).json({ 
          message: "No se pudo interpretar el comando. Por favor intenta de otra manera." 
        });
        return;
      }
      res.json(interpretation);
    } catch (error: any) {
      console.error("Error en /api/interpret-command:", error);
      res.status(500).json({ 
        message: error.message || "Error al procesar el comando" 
      });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}