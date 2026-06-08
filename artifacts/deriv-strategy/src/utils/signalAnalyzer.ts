import { Candle, calcMA, calcStoch, calcMACD, calcAO } from "./indicators";

export type SignalDirection = "BUY" | "SELL" | "WAIT";

export type AnalysisResult = {
  direction: SignalDirection;
  confluenceScore: number;
  isValid: boolean;
  stochValue: number;   // Slow %K
  stochDValue: number;  // %D
  macdValue: number;
  aoValue: number;
  maPosition: "above" | "below" | "on";
  price: number;
};

export function analyzeSignal(candles: Candle[]): AnalysisResult | null {
  // Need enough bars for STOCH(19,4,4): 19 + 4 + 4 − 2 = 25, plus MACD(26) and AO(34)
  if (candles.length < 40) return null;

  const maValues   = calcMA(candles);
  const stochValues = calcStoch(candles);
  const macdValues  = calcMACD(candles);
  const aoValues    = calcAO(candles);

  const lastIndex   = candles.length - 1;
  const latestClose = candles[lastIndex].close;
  const maValue     = maValues[lastIndex];
  const stoch       = stochValues[lastIndex];
  const macd        = macdValues[lastIndex];
  const ao          = aoValues[lastIndex];

  if (isNaN(maValue) || isNaN(stoch.k) || isNaN(macd.histogram) || isNaN(ao)) {
    return null;
  }

  // ── MA position ──────────────────────────────────────────────────────────
  const maPosition =
    latestClose > maValue ? "above" :
    latestClose < maValue ? "below" : "on";

  // ── Individual indicator signals ─────────────────────────────────────────
  // STOCH BUY:  %K > %D (main above signal) AND %K > 20
  // STOCH SELL: %K < %D (main below signal) AND %K < 80
  const stochSignal =
    stoch.k > stoch.d && stoch.k > 20 ? "BUY"  :
    stoch.k < stoch.d && stoch.k < 80 ? "SELL" : "NEUTRAL";
  const macdSignal  = macd.macdLine > macd.signalLine ? "BUY"
                    : macd.macdLine < macd.signalLine ? "SELL" : "NEUTRAL";
  const aoSignal    = ao > 0 ? "BUY" : ao < 0 ? "SELL" : "NEUTRAL";

  // Price vs MA: BUY when price is ABOVE MA, SELL when price is BELOW MA
  const maSignal    = maPosition === "above" ? "BUY"
                    : maPosition === "below"  ? "SELL" : "NEUTRAL";

  // ── Confluence ──────────────────────────────────────────────────────────
  const signals   = [stochSignal, macdSignal, aoSignal, maSignal];
  const buyCount  = signals.filter(s => s === "BUY").length;
  const sellCount = signals.filter(s => s === "SELL").length;

  let direction: SignalDirection = "WAIT";
  let confluenceScore = 0;

  if (buyCount > sellCount && buyCount >= 2) {
    direction      = "BUY";
    confluenceScore = buyCount;
  } else if (sellCount > buyCount && sellCount >= 2) {
    direction      = "SELL";
    confluenceScore = sellCount;
  } else {
    confluenceScore = Math.max(buyCount, sellCount);
  }

  const isValid = confluenceScore >= 3 && direction !== "WAIT";

  return {
    direction,
    confluenceScore,
    isValid,
    stochValue:  stoch.k,
    stochDValue: stoch.d,
    macdValue:   macd.histogram,
    aoValue:     ao,
    maPosition,
    price: latestClose,
  };
}
