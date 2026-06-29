import { useEffect, useRef } from "react";
import { createChart, ColorType, CrosshairMode, IChartApi, ISeriesApi } from "lightweight-charts";
import { Candle } from "../utils/indicators";
import { SignalMarker } from "../hooks/useDerivSocket";

interface MainChartProps {
  candles: Candle[];
  maValues: number[];
  markers?: SignalMarker[];
}

const COLORS = {
  bg: "transparent",
  text: "#94a3b8",
  grid: "#1e293b",
  border: "#1e293b",
  up: "#22c55e",
  down: "#ef4444",
  ma: "#38bdf8",
  buyMarker:  "#22c55e",
  sellMarker: "#ef4444",
};

function buildMarkerData(markers: SignalMarker[]) {
  return markers
    .map(m => ({
      time: m.epoch as any,
      position: m.direction === "BUY" ? "belowBar" : "aboveBar",
      color: m.direction === "BUY" ? COLORS.buyMarker : COLORS.sellMarker,
      shape: m.direction === "BUY" ? "arrowUp" : "arrowDown",
      text: m.direction,
      size: 2,
    }))
    .sort((a, b) => (a.time as number) - (b.time as number));
}

export function MainChart({ candles, maValues, markers = [] }: MainChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const maSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);

  // Ref always points at the latest markers so the setData effect can re-apply them
  // without markers being a dep (which would cause unnecessary full reloads).
  const markersRef = useRef<SignalMarker[]>(markers);
  useEffect(() => { markersRef.current = markers; }, [markers]);

  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: COLORS.bg },
        textColor: COLORS.text,
        fontFamily: "'Space Mono', 'JetBrains Mono', monospace",
      },
      grid: {
        vertLines: { color: COLORS.grid },
        horzLines: { color: COLORS.grid },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: COLORS.border },
      timeScale: { borderColor: COLORS.border, timeVisible: true },
      autoSize: true,
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: COLORS.up,
      downColor: COLORS.down,
      borderVisible: false,
      wickUpColor: COLORS.up,
      wickDownColor: COLORS.down,
    });

    const maSeries = chart.addLineSeries({
      color: COLORS.ma,
      lineWidth: 2,
      crosshairMarkerVisible: false,
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    maSeriesRef.current = maSeries;

    return () => { chart.remove(); };
  }, []);

  // Update candles + MA — then immediately re-apply markers.
  // setData() resets markers in lightweight-charts v4, so we must re-apply them
  // after every setData call.
  useEffect(() => {
    if (!candleSeriesRef.current || !maSeriesRef.current) return;

    const seenEpochs = new Set<number>();
    const candleData: { time: number; open: number; high: number; low: number; close: number }[] = [];
    const maData: { time: number; value: number }[] = [];

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      if (seenEpochs.has(c.epoch)) continue;
      seenEpochs.add(c.epoch);
      candleData.push({ time: c.epoch, open: c.open, high: c.high, low: c.low, close: c.close });
      if (i < maValues.length && !isNaN(maValues[i])) {
        maData.push({ time: c.epoch, value: maValues[i] });
      }
    }

    candleData.sort((a, b) => a.time - b.time);
    maData.sort((a, b) => a.time - b.time);

    candleSeriesRef.current.setData(candleData as any);
    maSeriesRef.current.setData(maData as any);

    // Re-apply markers immediately after setData (setData wipes them)
    candleSeriesRef.current.setMarkers(buildMarkerData(markersRef.current) as any);
  }, [candles, maValues]);

  // Also update markers when they change independently (e.g., new signal fires)
  useEffect(() => {
    if (!candleSeriesRef.current) return;
    candleSeriesRef.current.setMarkers(buildMarkerData(markers) as any);
  }, [markers]);

  return (
    <div className="w-full h-full relative">
      <div ref={chartContainerRef} className="w-full h-full" />
      <div className="absolute top-2 right-2 z-10 bg-background/80 backdrop-blur px-2 py-0.5 rounded text-[10px] font-mono text-muted-foreground border border-border/50 pointer-events-none">
        M15
      </div>
    </div>
  );
}
