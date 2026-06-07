import { Router } from "express";
import { derivManager, Candle } from "../lib/derivManager";

const router = Router();

router.get("/stream/:symbol", (req, res) => {
  const { symbol } = req.params;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  res.write(": connected\n\n");

  const listener = (candle: Candle, isNew: boolean) => {
    const payload = JSON.stringify({ candle, isNew });
    res.write(`data: ${payload}\n\n`);
  };

  derivManager.subscribe(symbol, listener);

  req.on("close", () => {
    derivManager.unsubscribe(symbol, listener);
    res.end();
  });
});

export default router;
