import { Router } from "express";
import { db, signalsTable } from "@workspace/db";
import { insertSignalSchema } from "@workspace/db";
import { desc, eq, count, and, sql } from "drizzle-orm";

const router = Router();

router.get("/signals", async (req, res) => {
  try {
    const symbol = req.query["symbol"] as string | undefined;
    const limit = Math.min(Number(req.query["limit"]) || 50, 200);

    const rows = await db
      .select()
      .from(signalsTable)
      .where(symbol ? eq(signalsTable.symbol, symbol) : undefined)
      .orderBy(desc(signalsTable.createdAt))
      .limit(limit);

    res.json(rows);
  } catch (err) {
    req.log.error({ err }, "Failed to list signals");
    res.status(500).json({ error: "Failed to list signals" });
  }
});

router.post("/signals", async (req, res) => {
  try {
    const parsed = insertSignalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid signal data" });
      return;
    }

    const [signal] = await db.insert(signalsTable).values(parsed.data).returning();
    res.status(201).json(signal);
  } catch (err) {
    req.log.error({ err }, "Failed to create signal");
    res.status(500).json({ error: "Failed to create signal" });
  }
});

router.get("/signals/stats", async (req, res) => {
  try {
    const [totals] = await db
      .select({
        totalSignals: count(),
        buySignals: count(sql`CASE WHEN direction = 'BUY' THEN 1 END`),
        sellSignals: count(sql`CASE WHEN direction = 'SELL' THEN 1 END`),
        validSignals: count(sql`CASE WHEN is_valid = true THEN 1 END`),
      })
      .from(signalsTable);

    // PostgreSQL rejects ORDER BY on a column not in the SELECT list with DISTINCT.
    // Use a subquery pattern: grab the latest row per symbol via a window function instead.
    const recentRows = await db
      .select({ symbol: signalsTable.symbol })
      .from(signalsTable)
      .orderBy(desc(signalsTable.createdAt))
      .limit(50)
      .then(rows => {
        const seen = new Set<string>();
        const unique: { symbol: string }[] = [];
        for (const row of rows) {
          if (!seen.has(row.symbol)) { seen.add(row.symbol); unique.push(row); }
          if (unique.length >= 5) break;
        }
        return unique;
      });

    res.json({
      totalSignals: Number(totals.totalSignals),
      buySignals: Number(totals.buySignals),
      sellSignals: Number(totals.sellSignals),
      validSignals: Number(totals.validSignals),
      recentSymbols: recentRows.map((r) => r.symbol),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get signal stats");
    res.status(500).json({ error: "Failed to get signal stats" });
  }
});

export default router;
