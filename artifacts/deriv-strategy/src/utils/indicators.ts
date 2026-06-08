export type Candle = {
  open: number;
  high: number;
  low: number;
  close: number;
  epoch: number;
  open_time?: number;
};

export function calcMA(candles: Candle[], period = 20): number[] {
  const result: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    if (i < period - 1) { result.push(NaN); continue; }
    let sum = 0;
    for (let j = 0; j < period; j++) sum += candles[i - j].close;
    result.push(sum / period);
  }
  return result;
}

export type MACDResult = {
  macdLine: number;
  signalLine: number;
  histogram: number;
};

function calcEMA(data: number[], period: number): number[] {
  const result: number[] = [];
  const k = 2 / (period + 1);
  let ema = 0;
  for (let i = 0; i < data.length; i++) {
    if (i === 0) { ema = data[i]; result.push(ema); continue; }
    ema = (data[i] - ema) * k + ema;
    result.push(ema);
  }
  return result;
}

export function calcSMA(data: number[], period: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) { result.push(NaN); continue; }
    let sum = 0;
    for (let j = 0; j < period; j++) sum += data[i - j];
    result.push(sum / period);
  }
  return result;
}

export function calcMACD(
  candles: Candle[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9,
): MACDResult[] {
  const closes = candles.map(c => c.close);
  const fastEMA = calcEMA(closes, fastPeriod);
  const slowEMA = calcEMA(closes, slowPeriod);
  const macdLine = fastEMA.map((fast, i) => fast - slowEMA[i]);
  const signalLine = calcEMA(macdLine, signalPeriod);
  return macdLine.map((macd, i) => ({
    macdLine: macd,
    signalLine: signalLine[i],
    histogram: macd - signalLine[i],
  }));
}

export function calcAO(candles: Candle[]): number[] {
  const midpoints = candles.map(c => (c.high + c.low) / 2);
  const sma5  = calcSMA(midpoints, 5);
  const sma34 = calcSMA(midpoints, 34);
  return sma5.map((s5, i) => s5 - sma34[i]);
}

export type StochResult = {
  /** Slow %K (raw %K smoothed by the slowing SMA) */
  k: number;
  /** %D (SMA of slow %K) */
  d: number;
};

/**
 * Full Stochastic Oscillator — STOCH(kPeriod, slowing, dPeriod).
 * Default: STOCH(19, 4, 4).
 *
 * 1. Raw %K = (Close − LowestLow[kPeriod]) / (HighestHigh[kPeriod] − LowestLow[kPeriod]) × 100
 * 2. Slow %K = SMA(raw %K, slowing)
 * 3. %D      = SMA(Slow %K, dPeriod)
 */
export function calcStoch(
  candles: Candle[],
  kPeriod = 19,
  slowing = 4,
  dPeriod = 4,
): StochResult[] {
  // Step 1 — raw %K
  const rawK: number[] = candles.map((_, i) => {
    if (i < kPeriod - 1) return NaN;
    let hi = -Infinity, lo = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low  < lo) lo = candles[j].low;
    }
    const range = hi - lo;
    return range === 0 ? 50 : ((candles[i].close - lo) / range) * 100;
  });

  // Step 2 — Slow %K
  const slowK = calcSMA(rawK, slowing);

  // Step 3 — %D
  const d = calcSMA(slowK, dPeriod);

  return candles.map((_, i) => ({ k: slowK[i], d: d[i] }));
}
