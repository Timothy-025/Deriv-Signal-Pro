import { Router } from "express";

const router = Router();

const INSTRUMENTS = [
  { symbol: "R_10", displayName: "Volatility 10 Index", category: "Volatility" },
  { symbol: "R_25", displayName: "Volatility 25 Index", category: "Volatility" },
  { symbol: "R_50", displayName: "Volatility 50 Index", category: "Volatility" },
  { symbol: "R_75", displayName: "Volatility 75 Index", category: "Volatility" },
  { symbol: "R_100", displayName: "Volatility 100 Index", category: "Volatility" },
  { symbol: "1HZ10V", displayName: "Volatility 10 (1s) Index", category: "Volatility" },
  { symbol: "1HZ25V", displayName: "Volatility 25 (1s) Index", category: "Volatility" },
  { symbol: "1HZ50V", displayName: "Volatility 50 (1s) Index", category: "Volatility" },
  { symbol: "1HZ75V", displayName: "Volatility 75 (1s) Index", category: "Volatility" },
  { symbol: "1HZ100V", displayName: "Volatility 100 (1s) Index", category: "Volatility" },
  { symbol: "JD10", displayName: "Jump 10 Index", category: "Jump" },
  { symbol: "JD25", displayName: "Jump 25 Index", category: "Jump" },
  { symbol: "JD50", displayName: "Jump 50 Index", category: "Jump" },
  { symbol: "JD75", displayName: "Jump 75 Index", category: "Jump" },
  { symbol: "JD100", displayName: "Jump 100 Index", category: "Jump" },
  { symbol: "RDBEAR", displayName: "Bear Market Index", category: "Bear/Bull" },
  { symbol: "RDBULL", displayName: "Bull Market Index", category: "Bear/Bull" },
];

router.get("/instruments", (_req, res) => {
  res.json(INSTRUMENTS);
});

export default router;
