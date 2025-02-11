import { pgTable, text, serial, integer, timestamp, boolean } from "drizzle-orm/pg-core";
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
  team: text("team").notNull(), 
  gameId: integer("game_id"),
  points: integer("points").default(0).notNull(),
  twoPointShots: integer("two_point_shots").default(0).notNull(),
  threePointShots: integer("three_point_shots").default(0).notNull(),
  rebounds: integer("rebounds").default(0).notNull(),
  assists: integer("assists").default(0).notNull(),
  fouls: integer("fouls").default(0).notNull(),
  isDeleted: boolean("is_deleted").default(false).notNull()
});

// Nueva tabla para mantener el historial de estadísticas por partido
export const playerGameStats = pgTable("player_game_stats", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  gameId: integer("game_id").notNull(),
  playerName: text("player_name").notNull(),
  playerNumber: integer("player_number").notNull(),
  teamId: text("team_id").notNull(),
  points: integer("points").default(0).notNull(),
  twoPointShots: integer("two_point_shots").default(0).notNull(),
  threePointShots: integer("three_point_shots").default(0).notNull(),
  rebounds: integer("rebounds").default(0).notNull(),
  assists: integer("assists").default(0).notNull(),
  fouls: integer("fouls").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});

export const games = pgTable("games", {
  id: serial("id").primaryKey(),
  homeTeamId: integer("home_team_id").notNull(),
  awayTeamId: integer("away_team_id").notNull(),
  homeScore: integer("home_score").default(0).notNull(),
  awayScore: integer("away_score").default(0).notNull(),
  status: text("status").notNull(), 
  quarter: integer("quarter").default(1).notNull(),
  homeFoulsInQuarter: integer("home_fouls_in_quarter").default(0).notNull(),
  awayFoulsInQuarter: integer("away_fouls_in_quarter").default(0).notNull(),
  startTime: timestamp("start_time"),
  endTime: timestamp("end_time"),
  createdAt: timestamp("created_at").defaultNow().notNull()
});

export const gameEvents = pgTable("game_events", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id"),
  team: text("team"),
  eventType: text("event_type").notNull(),
  points: integer("points").default(0),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
  gameId: integer("game_id").notNull()
});

// Schemas de inserción
export const insertTeamSchema = createInsertSchema(teams).omit({
  id: true,
  createdAt: true
});

export const insertPlayerSchema = createInsertSchema(players).omit({
  id: true,
  gameId: true,
  points: true,
  twoPointShots: true,
  threePointShots: true,
  rebounds: true,
  assists: true,
  fouls: true,
  isDeleted: true
});

export const insertGameSchema = createInsertSchema(games).omit({
  id: true,
  homeScore: true,
  awayScore: true,
  quarter: true,
  homeFoulsInQuarter: true,
  awayFoulsInQuarter: true,
  startTime: true,
  endTime: true,
  createdAt: true
});

export const insertEventSchema = createInsertSchema(gameEvents).omit({
  id: true,
  timestamp: true
});

export const insertPlayerGameStatsSchema = createInsertSchema(playerGameStats).omit({
  id: true,
  createdAt: true
});

// Types
export type InsertTeam = z.infer<typeof insertTeamSchema>;
export type InsertPlayer = z.infer<typeof insertPlayerSchema>;
export type InsertEvent = z.infer<typeof insertEventSchema>;
export type InsertGame = z.infer<typeof insertGameSchema>;
export type InsertPlayerGameStats = z.infer<typeof insertPlayerGameStatsSchema>;
export type Team = typeof teams.$inferSelect;
export type Player = typeof players.$inferSelect;
export type GameEvent = typeof gameEvents.$inferSelect;
export type Game = typeof games.$inferSelect;
export type PlayerGameStats = typeof playerGameStats.$inferSelect;