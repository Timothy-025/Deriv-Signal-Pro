import { Candle, calcMA, calcRSI, calcMACD, calcAO } from "./indicators";

export type SignalDirection = "BUY" | "SELL" | "WAIT";

export type AnalysisResult = {
  direction: SignalDirection;
  confluenceScore: number;
  isValid: boolean;
  rsiValue: number;
  macdValue: number;
  aoValue: number;
  maPosition: "above" | "below" | "on";
  price: number;
};

export function analyzeSignal(candles: Candle[]): AnalysisResult | null {
  if (candles.length < 35) return null; // Need enough history for AO and MACD

  const maValues = calcMA(candles);
  const rsiValues = calcRSI(candles);
  const macdValues = calcMACD(candles);
  const aoValues = calcAO(candles);

  const lastIndex = candles.length - 1;
  
  const latestClose = candles[lastIndex].close;
  const maValue = maValues[lastIndex];
  const rsi = rsiValues[lastIndex];
  const macd = macdValues[lastIndex];
  const ao = aoValues[lastIndex];

  if (isNaN(maValue) || isNaN(rsi) || isNaN(macd.histogram) || isNaN(ao)) {
    return null;
  }

  // MA Position
  const maPosition = latestClose > maValue ? "above" : latestClose < maValue ? "below" : "on";

  // Indicator Signals
  const rsiSignal = rsi < 40 ? "BUY" : rsi > 60 ? "SELL" : "NEUTRAL";
  const macdSignal = macd.macdLine > macd.signalLine ? "BUY" : macd.macdLine < macd.signalLine ? "SELL" : "NEUTRAL";
  const aoSignal = ao > 0 ? "BUY" : ao < 0 ? "SELL" : "NEUTRAL";
  const maSignal = maPosition === "below" ? "BUY" : maPosition === "above" ? "SELL" : "NEUTRAL";

  // Count Alignments
  const buyCount = [rsiSignal, macdSignal, aoSignal, maSignal].filter(s => s === "BUY").length;
  const sellCount = [rsiSignal, macdSignal, aoSignal, maSignal].filter(s => s === "SELL").length;

  let direction: SignalDirection = "WAIT";
  let confluenceScore = 0;

  if (buyCount > sellCount && buyCount >= 2) {
    direction = "BUY";
    confluenceScore = buyCount;
  } else if (sellCount > buyCount && sellCount >= 2) {
    direction = "SELL";
    confluenceScore = sellCount;
  } else {
    confluenceScore = Math.max(buyCount, sellCount);
  }

  const isValid = confluenceScore >= 3 && direction !== "WAIT";

  return {
    direction,
    confluenceScore,
    isValid,
    rsiValue: rsi,
    macdValue: macd.histogram,
    aoValue: ao,
    maPosition,
    price: latestClose
  };
}
