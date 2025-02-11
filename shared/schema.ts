import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const teams = pgTable("teams", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});

export const players = pgTable("players", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  number: integer("number").notNull(),
  team: integer("team").notNull(),
  points: integer("points").default(0).notNull(),
  twoPointShots: integer("two_point_shots").default(0).notNull(),
  threePointShots: integer("three_point_shots").default(0).notNull(),
  rebounds: integer("rebounds").default(0).notNull(),
  assists: integer("assists").default(0).notNull(),
  fouls: integer("fouls").default(0).notNull(),
});

export const gamePlayers = pgTable("game_players", {
  id: serial("id").primaryKey(),
  gameId: integer("game_id").notNull(),
  originalPlayerId: integer("original_player_id").notNull(),
  name: text("name").notNull(),
  number: integer("number").notNull(),
  team: integer("team").notNull(),
  points: integer("points").default(0).notNull(),
  twoPointShots: integer("two_point_shots").default(0).notNull(),
  threePointShots: integer("three_point_shots").default(0).notNull(),
  rebounds: integer("rebounds").default(0).notNull(),
  assists: integer("assists").default(0).notNull(),
  fouls: integer("fouls").default(0).notNull(),
});

// Nueva tabla para mantener el historial de jugadores en cada partido

export const gameEvents = pgTable("game_events", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  team: text("team"),
  eventType: text("event_type").notNull(),
  points: integer("points").default(0),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
  gameId: integer("game_id").notNull()
});

export const games = pgTable("games", {
  id: serial("id").primaryKey(),
  homeTeamId: integer("home_team_id").notNull(),
  awayTeamId: integer("away_team_id").notNull(),
  homeScore: integer("home_score").default(0).notNull(),
  awayScore: integer("away_score").default(0).notNull(),
  status: text("status").notNull(), // "pending", "in_progress", "finished"
  startTime: timestamp("start_time"),
  endTime: timestamp("end_time"),
  createdAt: timestamp("created_at").defaultNow().notNull()
});

// Schemas de inserción
export const insertTeamSchema = createInsertSchema(teams).omit({
  id: true,
  createdAt: true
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

export const insertGamePlayerSchema = createInsertSchema(gamePlayers).omit({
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

export const insertGameSchema = createInsertSchema(games).omit({
  id: true,
  homeScore: true,
  awayScore: true,
  startTime: true,
  endTime: true,
  createdAt: true
});

// Types
export type InsertTeam = z.infer<typeof insertTeamSchema>;
export type InsertPlayer = z.infer<typeof insertPlayerSchema>;
export type InsertGamePlayer = z.infer<typeof insertGamePlayerSchema>;
export type InsertEvent = z.infer<typeof insertEventSchema>;
export type InsertGame = z.infer<typeof insertGameSchema>;
export type Team = typeof teams.$inferSelect;
export type Player = typeof players.$inferSelect;
export type GamePlayer = typeof gamePlayers.$inferSelect;
export type GameEvent = typeof gameEvents.$inferSelect;
export type Game = typeof games.$inferSelect;