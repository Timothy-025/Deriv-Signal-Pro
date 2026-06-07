import { useState, useMemo } from "react";
import { useListInstruments } from "@workspace/api-client-react";
import { useDerivSocket } from "../hooks/useDerivSocket";
import { analyzeSignal } from "../utils/signalAnalyzer";
import { calcMA, calcRSI, calcMACD, calcAO } from "../utils/indicators";
import { MainChart } from "../components/MainChart";
import { RSIChart, MACDChart, AOChart } from "../components/IndicatorCharts";
import { SignalCard } from "../components/SignalCard";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export default function Dashboard() {
  const { data: instruments } = useListInstruments({ query: { queryKey: ["/api/instruments"] } });
  const [symbol, setSymbol] = useState("R_100");
  const { candles, status, symbol: activeSymbol, setSymbol: setActiveSymbol } = useDerivSocket(symbol);

  // Sync symbols when select changes
  const handleSymbolChange = (newSymbol: string) => {
    setSymbol(newSymbol);
    setActiveSymbol(newSymbol);
  };

  const maValues = useMemo(() => calcMA(candles), [candles]);
  const rsiValues = useMemo(() => calcRSI(candles), [candles]);
  const macdValues = useMemo(() => calcMACD(candles), [candles]);
  const aoValues = useMemo(() => calcAO(candles), [candles]);
  const analysis = useMemo(() => analyzeSignal(candles), [candles]);

  const chartData = useMemo(() => {
    if (candles.length === 0) return [];
    const startIndex = Math.max(0, candles.length - 100);
    return candles.slice(startIndex).map((c, i) => {
      const globalIndex = startIndex + i;
      const time = new Date(c.epoch * 1000).toLocaleTimeString();
      return {
        time,
        rsi: rsiValues[globalIndex] || 0,
        macd: macdValues[globalIndex]?.macdLine || 0,
        signal: macdValues[globalIndex]?.signalLine || 0,
        hist: macdValues[globalIndex]?.histogram || 0,
        ao: aoValues[globalIndex] || 0
      };
    });
  }, [candles, rsiValues, macdValues, aoValues]);

  return (
    <div className="h-full flex flex-col p-4 gap-4">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold tracking-tight font-mono text-primary shadow-primary">DERIV SIGNAL PRO</h1>
          <Select value={symbol} onValueChange={handleSymbolChange}>
            <SelectTrigger className="w-[200px] font-mono border-border bg-card">
              <SelectValue placeholder="Select Instrument" />
            </SelectTrigger>
            <SelectContent>
              {instruments?.map(inst => (
                <SelectItem key={inst.symbol} value={inst.symbol} className="font-mono">
                  {inst.displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2 font-mono text-sm">
          <span className="text-muted-foreground">STATUS</span>
          <Badge variant="outline" className={`
            ${status === 'Live' ? 'text-primary border-primary bg-primary/10' : ''}
            ${status === 'Connecting' ? 'text-chart-4 border-chart-4 bg-chart-4/10' : ''}
            ${status === 'Disconnected' ? 'text-destructive border-destructive bg-destructive/10' : ''}
          `}>
            {status}
          </Badge>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-4 gap-4 min-h-0">
        <div className="col-span-3 flex flex-col gap-4">
          <div className="flex-[2] rounded-lg border border-border bg-card overflow-hidden relative shadow-md">
            {candles.length > 0 ? (
              <MainChart candles={candles} maValues={maValues} />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-muted-foreground font-mono">
                WAITING FOR TICK DATA...
              </div>
            )}
          </div>
          
          <div className="flex-1 grid grid-cols-3 gap-4">
            <div className="rounded-lg border border-border bg-card p-2 flex flex-col relative shadow-md">
              <div className="text-xs font-mono text-muted-foreground mb-2 px-2 absolute top-2 left-2 z-10 bg-card/80 backdrop-blur rounded">RSI (14)</div>
              <div className="flex-1 min-h-0 mt-6">
                <RSIChart data={chartData} />
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-2 flex flex-col relative shadow-md">
              <div className="text-xs font-mono text-muted-foreground mb-2 px-2 absolute top-2 left-2 z-10 bg-card/80 backdrop-blur rounded">MACD (12,26,9)</div>
              <div className="flex-1 min-h-0 mt-6">
                <MACDChart data={chartData} />
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-2 flex flex-col relative shadow-md">
              <div className="text-xs font-mono text-muted-foreground mb-2 px-2 absolute top-2 left-2 z-10 bg-card/80 backdrop-blur rounded">AO (5,34)</div>
              <div className="flex-1 min-h-0 mt-6">
                <AOChart data={chartData} />
              </div>
            </div>
          </div>
        </div>

        <div className="col-span-1 flex flex-col gap-4">
          <SignalCard analysis={analysis} instrument={instruments?.find(i => i.symbol === symbol)?.displayName || symbol} />
        </div>
      </div>
    </div>
  );
}
