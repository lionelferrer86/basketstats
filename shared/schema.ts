import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const players = pgTable("players", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  number: integer("number").notNull(),
  team: text("team").notNull(),
  points: integer("points").default(0).notNull(),
  twoPointShots: integer("two_point_shots").default(0).notNull(),
  threePointShots: integer("three_point_shots").default(0).notNull(),
  rebounds: integer("rebounds").default(0).notNull(),
  assists: integer("assists").default(0).notNull(),
  fouls: integer("fouls").default(0).notNull(), // Agregado campo de faltas
});

export const gameEvents = pgTable("game_events", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  team: text("team"),
  eventType: text("event_type").notNull(),
  points: integer("points").default(0),
  timestamp: timestamp("timestamp").defaultNow().notNull()
});

export const insertPlayerSchema = createInsertSchema(players).omit({
  id: true,
  points: true,
  twoPointShots: true,
  threePointShots: true,
  rebounds: true,
  assists: true,
  fouls: true
});

export const insertEventSchema = createInsertSchema(gameEvents).omit({
  id: true,
  timestamp: true
});

export type InsertPlayer = z.infer<typeof insertPlayerSchema>;
export type InsertEvent = z.infer<typeof insertEventSchema>;
export type Player = typeof players.$inferSelect;
export type GameEvent = typeof gameEvents.$inferSelect;