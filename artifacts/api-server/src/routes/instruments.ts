import { Router } from "express";

const router = Router();

// Known-valid Deriv synthetic index symbols.
// The browser connects directly to Deriv — these are the symbols exposed in the UI.
const INSTRUMENTS = [
  { symbol: "frxXAUUSD", displayName: "Gold / U.S. Dollar", category: "Metals" },
  { symbol: "1HZ10V",  displayName: "Volatility 10 (1s) Index",  category: "Volatility" },
  { symbol: "1HZ25V",  displayName: "Volatility 25 (1s) Index",  category: "Volatility" },
  { symbol: "1HZ50V",  displayName: "Volatility 50 (1s) Index",  category: "Volatility" },
  { symbol: "1HZ75V",  displayName: "Volatility 75 (1s) Index",  category: "Volatility" },
  { symbol: "1HZ100V", displayName: "Volatility 100 (1s) Index", category: "Volatility" },
  { symbol: "R_10",    displayName: "Volatility 10 Index",        category: "Volatility" },
  { symbol: "R_25",    displayName: "Volatility 25 Index",        category: "Volatility" },
  { symbol: "R_50",    displayName: "Volatility 50 Index",        category: "Volatility" },
  { symbol: "R_75",    displayName: "Volatility 75 Index",        category: "Volatility" },
  { symbol: "R_100",   displayName: "Volatility 100 Index",       category: "Volatility" },
];

router.get("/instruments", (_req, res) => {
  res.json(INSTRUMENTS);
});

export default router;
