import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertPlayerSchema, insertEventSchema } from "@shared/schema";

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

  const httpServer = createServer(app);
  return httpServer;
}
