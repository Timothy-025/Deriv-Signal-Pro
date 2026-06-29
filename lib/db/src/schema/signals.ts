import { pgTable, serial, text, integer, boolean, numeric, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema, createUpdateSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const signalsTable = pgTable("signals", {
  id: serial("id").primaryKey(),
  symbol: text("symbol").notNull(),
  direction: text("direction").notNull(), // BUY | SELL | WAIT
  confluenceScore: integer("confluence_score").notNull(),
  isValid: boolean("is_valid").notNull().default(false),
  stochValue: numeric("stoch_value", { precision: 10, scale: 4 }).notNull(),
  macdValue: numeric("macd_value", { precision: 10, scale: 6 }).notNull(),
  aoValue: numeric("ao_value", { precision: 10, scale: 6 }).notNull(),
  maPosition: text("ma_position").notNull(), // above | below
  price: numeric("price", { precision: 18, scale: 6 }).notNull(),
  outcome: text("outcome"),                  // win | loss | null
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

const numericString = z.union([z.string(), z.number()]).transform(v => String(v));

export const insertSignalSchema = createInsertSchema(signalsTable, {
  stochValue: numericString,
  macdValue:  numericString,
  aoValue:    numericString,
  price:      numericString,
}).omit({ id: true, createdAt: true });

export const updateSignalSchema = createUpdateSchema(signalsTable).pick({ outcome: true });

export type InsertSignal = z.infer<typeof insertSignalSchema>;
export type UpdateSignal = z.infer<typeof updateSignalSchema>;
export type Signal = typeof signalsTable.$inferSelect;
