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

  const onCandle = (candle: Candle, isNew: boolean) => {
    res.write(`data: ${JSON.stringify({ candle, isNew })}\n\n`);
  };

  const onError = (code: string, message: string) => {
    res.write(`event: error\ndata: ${JSON.stringify({ code, message })}\n\n`);
  };

  derivManager.subscribe(symbol, onCandle, onError);

  req.on("close", () => {
    derivManager.unsubscribe(symbol, onCandle, onError);
    res.end();
  });
});

export default router;
