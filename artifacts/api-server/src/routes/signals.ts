import { Router } from "express";
import { db, signalsTable } from "@workspace/db";
import { insertSignalSchema, updateSignalSchema } from "@workspace/db";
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
        buySignals:   count(sql`CASE WHEN direction = 'BUY'  THEN 1 END`),
        sellSignals:  count(sql`CASE WHEN direction = 'SELL' THEN 1 END`),
        validSignals: count(sql`CASE WHEN is_valid = true    THEN 1 END`),
        winCount:     count(sql`CASE WHEN outcome = 'win'    THEN 1 END`),
        lossCount:    count(sql`CASE WHEN outcome = 'loss'   THEN 1 END`),
      })
      .from(signalsTable);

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
      buySignals:   Number(totals.buySignals),
      sellSignals:  Number(totals.sellSignals),
      validSignals: Number(totals.validSignals),
      winCount:     Number(totals.winCount),
      lossCount:    Number(totals.lossCount),
      recentSymbols: recentRows.map(r => r.symbol),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get signal stats");
    res.status(500).json({ error: "Failed to get signal stats" });
  }
});

router.patch("/signals/:id", async (req, res) => {
  try {
    const id = Number(req.params["id"]);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const parsed = updateSignalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid update data" });
      return;
    }

    const [updated] = await db
      .update(signalsTable)
      .set(parsed.data)
      .where(eq(signalsTable.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Signal not found" });
      return;
    }

    res.json(updated);
  } catch (err) {
    req.log.error({ err }, "Failed to update signal");
    res.status(500).json({ error: "Failed to update signal" });
  }
});

export default router;
