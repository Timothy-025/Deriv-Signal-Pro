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
    if (i < period - 1) {
      result.push(NaN);
      continue;
    }
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += candles[i - j].close;
    }
    result.push(sum / period);
  }
  return result;
}

export function calcRSI(candles: Candle[], period = 14): number[] {
  const result: number[] = [];
  if (candles.length < period) return candles.map(() => NaN);

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= period; i++) {
    const change = candles[i].close - candles[i - 1].close;
    if (change > 0) avgGain += change;
    else avgLoss -= change;
  }
  avgGain /= period;
  avgLoss /= period;

  result.push(...Array(period).fill(NaN));
  
  if (avgLoss === 0) result.push(100);
  else result.push(100 - (100 / (1 + avgGain / avgLoss)));

  for (let i = period + 1; i < candles.length; i++) {
    const change = candles[i].close - candles[i - 1].close;
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? -change : 0;

    avgGain = ((avgGain * (period - 1)) + gain) / period;
    avgLoss = ((avgLoss * (period - 1)) + loss) / period;

    if (avgLoss === 0) {
      result.push(100);
    } else {
      const rs = avgGain / avgLoss;
      result.push(100 - (100 / (1 + rs)));
    }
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
    if (i === 0) {
      ema = data[i];
      result.push(ema);
      continue;
    }
    ema = (data[i] - ema) * k + ema;
    result.push(ema);
  }
  return result;
}

export function calcMACD(candles: Candle[], fastPeriod = 12, slowPeriod = 26, signalPeriod = 9): MACDResult[] {
  const closes = candles.map(c => c.close);
  const fastEMA = calcEMA(closes, fastPeriod);
  const slowEMA = calcEMA(closes, slowPeriod);
  
  const macdLine = fastEMA.map((fast, i) => fast - slowEMA[i]);
  const signalLine = calcEMA(macdLine, signalPeriod);
  
  return macdLine.map((macd, i) => ({
    macdLine: macd,
    signalLine: signalLine[i],
    histogram: macd - signalLine[i]
  }));
}

function calcSMA(data: number[], period: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      result.push(NaN);
      continue;
    }
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += data[i - j];
    }
    result.push(sum / period);
  }
  return result;
}

export function calcAO(candles: Candle[]): number[] {
  const midpoints = candles.map(c => (c.high + c.low) / 2);
  const sma5 = calcSMA(midpoints, 5);
  const sma34 = calcSMA(midpoints, 34);
  
  return sma5.map((s5, i) => s5 - sma34[i]);
}
