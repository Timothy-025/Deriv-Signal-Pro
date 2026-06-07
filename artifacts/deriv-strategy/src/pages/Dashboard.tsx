import { useState, useMemo } from "react";
import { useListInstruments } from "@workspace/api-client-react";
import { useDerivSocket } from "../hooks/useDerivSocket";
import { analyzeSignal } from "../utils/signalAnalyzer";
import { calcMA, calcRSI, calcMACD, calcAO } from "../utils/indicators";
import { MainChart } from "../components/MainChart";
import { RSIChart, MACDChart, AOChart } from "../components/IndicatorCharts";
import { SignalCard } from "../components/SignalCard";
import { MobileSignalBar } from "../components/MobileSignalBar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useIsMobile } from "../hooks/use-mobile";

export default function Dashboard() {
  const { data: instruments } = useListInstruments({ query: { queryKey: ["/api/instruments"] } });
  const [symbol, setSymbol] = useState("R_100");
  const { candles, status, setSymbol: setActiveSymbol } = useDerivSocket(symbol);

  const handleSymbolChange = (newSymbol: string) => {
    setSymbol(newSymbol);
    setActiveSymbol(newSymbol);
  };

  const maValues  = useMemo(() => calcMA(candles),   [candles]);
  const rsiValues = useMemo(() => calcRSI(candles),  [candles]);
  const macdValues= useMemo(() => calcMACD(candles), [candles]);
  const aoValues  = useMemo(() => calcAO(candles),   [candles]);
  const analysis  = useMemo(() => analyzeSignal(candles), [candles]);

  const chartData = useMemo(() => {
    if (candles.length === 0) return [];
    const startIndex = Math.max(0, candles.length - 100);
    return candles.slice(startIndex).map((c, i) => {
      const gi = startIndex + i;
      return {
        time: new Date(c.epoch * 1000).toLocaleTimeString(),
        rsi:    rsiValues[gi]           ?? 0,
        macd:   macdValues[gi]?.macdLine   ?? 0,
        signal: macdValues[gi]?.signalLine ?? 0,
        hist:   macdValues[gi]?.histogram  ?? 0,
        ao:     aoValues[gi]            ?? 0,
      };
    });
  }, [candles, rsiValues, macdValues, aoValues]);

  const isMobile = useIsMobile();
  const instrumentName = instruments?.find(i => i.symbol === symbol)?.displayName ?? symbol;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* ── Header ── */}
      <header className="flex-shrink-0 flex items-center justify-between px-3 py-2 md:px-4 md:py-3 border-b border-border bg-card/50 gap-2">
        <h1 className="text-sm md:text-xl font-bold tracking-tight font-mono text-primary whitespace-nowrap">
          DERIV SIGNAL PRO
        </h1>

        <Select value={symbol} onValueChange={handleSymbolChange}>
          <SelectTrigger className="w-[140px] md:w-[200px] font-mono border-border bg-card text-xs md:text-sm h-8 md:h-10">
            <SelectValue placeholder="Select Instrument" />
          </SelectTrigger>
          <SelectContent>
            {instruments?.map(inst => (
              <SelectItem key={inst.symbol} value={inst.symbol} className="font-mono text-xs md:text-sm">
                {inst.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-1.5 font-mono text-xs shrink-0">
          <span className="hidden sm:inline text-muted-foreground">STATUS</span>
          <Badge variant="outline" className={`text-[10px] md:text-xs px-1.5 py-0
            ${status === "Live"         ? "text-primary border-primary bg-primary/10"          : ""}
            ${status === "Connecting"   ? "text-yellow-400 border-yellow-400 bg-yellow-400/10" : ""}
            ${status === "Disconnected" ? "text-destructive border-destructive bg-destructive/10" : ""}
          `}>
            {status}
          </Badge>
        </div>
      </header>

      {/* ── Mobile signal bar (collapsed summary, always visible) ── */}
      <div className="md:hidden flex-shrink-0">
        <MobileSignalBar analysis={analysis} instrument={instrumentName} />
      </div>

      {/* ── Body ── */}
      <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden">
        {isMobile ? (
          /* Mobile: single column stack */
          <div className="flex flex-col gap-3 p-3">
            <div className="rounded-lg border border-border bg-card overflow-hidden relative shadow-md" style={{ height: 260 }}>
              {candles.length > 0 ? (
                <MainChart candles={candles} maValues={maValues} />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-muted-foreground font-mono text-sm">
                  WAITING FOR TICK DATA...
                </div>
              )}
            </div>

            <SignalCard analysis={analysis} instrument={instrumentName} compact />

            <div className="flex gap-3 overflow-x-auto pb-1 snap-x">
              {([
                { label: "RSI (14)",       Chart: RSIChart  },
                { label: "MACD (12,26,9)", Chart: MACDChart },
                { label: "AO (5,34)",      Chart: AOChart   },
              ] as const).map(({ label, Chart }) => (
                <div
                  key={label}
                  className="flex-shrink-0 snap-start rounded-lg border border-border bg-card p-2 flex flex-col relative shadow-md"
                  style={{ width: 240, height: 140 }}
                >
                  <div className="text-xs font-mono text-muted-foreground absolute top-2 left-2 z-10 bg-card/80 backdrop-blur rounded px-1">{label}</div>
                  <div className="flex-1 min-h-0 mt-6">
                    <Chart data={chartData as any} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Desktop: 4-col grid */
          <div className="grid grid-cols-4 h-full gap-4 p-4">
            <div className="col-span-3 flex flex-col gap-4 min-h-0">
              <div className="flex-[2] rounded-lg border border-border bg-card overflow-hidden relative shadow-md min-h-0">
                {candles.length > 0 ? (
                  <MainChart candles={candles} maValues={maValues} />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-muted-foreground font-mono text-sm">
                    WAITING FOR TICK DATA...
                  </div>
                )}
              </div>
              <div className="flex-1 grid grid-cols-3 gap-4 min-h-0">
                {([
                  { label: "RSI (14)",       Chart: RSIChart  },
                  { label: "MACD (12,26,9)", Chart: MACDChart },
                  { label: "AO (5,34)",      Chart: AOChart   },
                ] as const).map(({ label, Chart }) => (
                  <div key={label} className="rounded-lg border border-border bg-card p-2 flex flex-col relative shadow-md min-h-0">
                    <div className="text-xs font-mono text-muted-foreground absolute top-2 left-2 z-10 bg-card/80 backdrop-blur rounded px-1">{label}</div>
                    <div className="flex-1 min-h-0 mt-6">
                      <Chart data={chartData as any} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="col-span-1 min-h-0">
              <SignalCard analysis={analysis} instrument={instrumentName} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
