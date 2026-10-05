import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { useListInstruments, useListSignals } from "@workspace/api-client-react";
import { useDerivSocket } from "../hooks/useDerivSocket";
import { FALLBACK_INSTRUMENTS, GOLD_INSTRUMENT } from "../lib/derivSymbols";
import { analyzeSignal } from "../utils/signalAnalyzer";
import { calcMA, calcStoch, calcMACD, calcAO } from "../utils/indicators";
import { MainChart } from "../components/MainChart";
import { StochChart, MACDChart, AOChart } from "../components/IndicatorCharts";
import { SignalCard } from "../components/SignalCard";
import { MobileSignalBar } from "../components/MobileSignalBar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Bell, BellOff } from "lucide-react";
import { useIsMobile } from "../hooks/use-mobile";
import {
  initAudioContext,
  playSignalAlert,
  requestNotificationPermission,
  sendSignalNotification,
} from "../utils/alertUtils";
import type { SignalMarker } from "../hooks/useDerivSocket";

// Given a signal's createdAt (ISO string), estimate the M15 candle epoch that
// triggered it.  A signal fires when the NEXT candle opens, so createdAt ≈
// closed-candle-close-time = closed-candle-epoch + 900 s.
// Therefore: closedCandleEpoch = floor(createdAt_s / 900) * 900 - 900
function signalToMarkerEpoch(createdAt: string): number {
  const secs = Math.floor(new Date(createdAt).getTime() / 1000);
  return Math.floor(secs / 900) * 900 - 900;
}

export default function Dashboard() {
  const { data: apiInstruments } = useListInstruments({ query: { queryKey: ["/api/instruments"] } });
  const instruments = apiInstruments?.length ? apiInstruments : FALLBACK_INSTRUMENTS;
  const [marketTab, setMarketTab] = useState<"indices" | "gold">("indices");
  const [symbol, setSymbol] = useState("1HZ100V");
  const [lastIndexSymbol, setLastIndexSymbol] = useState("1HZ100V");
  const [alertsEnabled, setAlertsEnabled] = useState(false);

  // Keep a fresh ref so the stable onValidSignal callback always reads the latest flag
  const alertsEnabledRef = useRef(alertsEnabled);
  useEffect(() => { alertsEnabledRef.current = alertsEnabled; }, [alertsEnabled]);

  const handleValidSignal = useCallback((direction: "BUY" | "SELL", sym: string) => {
    if (!alertsEnabledRef.current) return;
    playSignalAlert(direction);
    sendSignalNotification(direction, sym);
  }, []);

  const { candles, status, setSymbol: setActiveSymbol, signalMarkers } = useDerivSocket(symbol, {
    onValidSignal: handleValidSignal,
  });

  const handleMarketTabChange = (tab: "indices" | "gold") => {
    setMarketTab(tab);
    const nextSymbol = tab === "gold" ? GOLD_INSTRUMENT.symbol : lastIndexSymbol;
    setSymbol(nextSymbol);
    setActiveSymbol(nextSymbol);
  };

  // Load recent signals from DB for the current symbol — use them as chart markers
  // so historical signals are visible immediately (not only when a new one fires).
  const signalsParams = useMemo(() => ({ symbol, limit: 100 }), [symbol]);
  const { data: dbSignals } = useListSignals(signalsParams);

  // Convert DB signals → markers; deduplicate with in-session markers by epoch
  const allMarkers = useMemo<SignalMarker[]>(() => {
    const epochsSeen = new Set<number>();
    const result: SignalMarker[] = [];

    // In-session markers take priority (exact epoch from the live candle close)
    for (const m of signalMarkers) {
      if (!epochsSeen.has(m.epoch)) {
        epochsSeen.add(m.epoch);
        result.push(m);
      }
    }

    // Historical DB markers (approximate epoch from createdAt)
    for (const sig of dbSignals ?? []) {
      if (!sig.isValid) continue;
      const epoch = signalToMarkerEpoch(sig.createdAt);
      if (!epochsSeen.has(epoch)) {
        epochsSeen.add(epoch);
        result.push({
          epoch,
          direction: sig.direction as "BUY" | "SELL",
        });
      }
    }

    return result;
  }, [signalMarkers, dbSignals]);

  const handleSymbolChange = (newSymbol: string) => {
    setSymbol(newSymbol);
    setLastIndexSymbol(newSymbol);
    setActiveSymbol(newSymbol);
  };

  const handleAlertsToggle = async () => {
    const next = !alertsEnabled;
    if (next) {
      // Must happen inside the click handler (user gesture) so AudioContext
      // is created/resumed before the browser autoplay policy kicks in.
      initAudioContext();
      await requestNotificationPermission();
    }
    setAlertsEnabled(next);
  };

  const maValues    = useMemo(() => calcMA(candles),    [candles]);
  const stochValues = useMemo(() => calcStoch(candles), [candles]);
  const macdValues  = useMemo(() => calcMACD(candles),  [candles]);
  const aoValues    = useMemo(() => calcAO(candles),    [candles]);
  const analysis    = useMemo(() => analyzeSignal(candles), [candles]);

  const chartData = useMemo(() => {
    if (candles.length === 0) return [];
    const startIndex = Math.max(0, candles.length - 100);
    return candles.slice(startIndex).map((c, i) => {
      const gi = startIndex + i;
      return {
        time:   new Date(c.epoch * 1000).toLocaleTimeString(),
        stochK: stochValues[gi]?.k          ?? 50,
        stochD: stochValues[gi]?.d          ?? 50,
        macd:   macdValues[gi]?.macdLine    ?? 0,
        signal: macdValues[gi]?.signalLine  ?? 0,
        hist:   macdValues[gi]?.histogram   ?? 0,
        ao:     aoValues[gi]                ?? 0,
      };
    });
  }, [candles, stochValues, macdValues, aoValues]);

  const isMobile = useIsMobile();
  const instrumentName = marketTab === "gold"
    ? GOLD_INSTRUMENT.displayName
    : instruments?.find(i => i.symbol === symbol)?.displayName ?? symbol;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* ── Header ── */}
      <header className="flex-shrink-0 flex items-center justify-between px-3 py-2 md:px-4 md:py-3 border-b border-border bg-card/50 gap-2">
        <h1 className="text-[11px] sm:text-sm md:text-xl font-bold tracking-tight font-mono text-primary whitespace-nowrap">
          DERIV SIGNAL PRO
        </h1>

        {marketTab === "indices" ? (
          <Select value={symbol} onValueChange={handleSymbolChange}>
            <SelectTrigger className="w-[116px] sm:w-[140px] md:w-[200px] font-mono border-border bg-card text-xs md:text-sm h-8 md:h-10">
              <SelectValue placeholder="Select Instrument" />
            </SelectTrigger>
            <SelectContent>
              {instruments
                .filter((inst) => inst.symbol !== GOLD_INSTRUMENT.symbol)
                .map((inst) => (
                  <SelectItem key={inst.symbol} value={inst.symbol} className="font-mono text-xs md:text-sm">
                    {inst.displayName}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        ) : (
          <div className="h-8 md:h-10 min-w-[116px] sm:min-w-[140px] md:min-w-[200px] flex items-center justify-center rounded-md border border-amber-400/40 bg-amber-400/10 px-3 font-mono text-xs md:text-sm text-amber-300">
            XAU / USD
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          {/* Alert toggle — initAudioContext() called here (user gesture) */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleAlertsToggle}
            className={`h-8 px-2 font-mono text-xs border ${
              alertsEnabled
                ? "border-primary text-primary bg-primary/10 hover:bg-primary/20"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
            title={alertsEnabled ? "Alerts ON — click to disable" : "Alerts OFF — click to enable"}
          >
            {alertsEnabled ? <Bell size={14} /> : <BellOff size={14} />}
            <span className="hidden sm:inline ml-1">{alertsEnabled ? "ALERTS ON" : "ALERTS"}</span>
          </Button>

          {/* Connection status */}
          <div className="flex items-center gap-1.5 font-mono text-xs">
            <span className="hidden sm:inline text-muted-foreground">STATUS</span>
            <Badge variant="outline" className={`text-[10px] md:text-xs px-1.5 py-0
              ${status === "Live"         ? "text-primary border-primary bg-primary/10"            : ""}
              ${status === "Connecting"   ? "text-yellow-400 border-yellow-400 bg-yellow-400/10"   : ""}
              ${status === "Disconnected" ? "text-destructive border-destructive bg-destructive/10" : ""}
            `}>
              {status}
            </Badge>
          </div>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="Market category"
        className="flex flex-shrink-0 items-center gap-1 border-b border-border bg-card/30 px-3 py-2 md:px-4"
      >
        <button
          type="button"
          role="tab"
          aria-selected={marketTab === "indices"}
          onClick={() => handleMarketTabChange("indices")}
          className={`rounded-md px-3 py-1.5 font-mono text-[11px] tracking-wide transition-colors ${
            marketTab === "indices"
              ? "bg-primary/15 text-primary shadow-[inset_0_-2px_0_hsl(var(--primary))]"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          INDICES
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={marketTab === "gold"}
          onClick={() => handleMarketTabChange("gold")}
          className={`rounded-md px-3 py-1.5 font-mono text-[11px] tracking-wide transition-colors ${
            marketTab === "gold"
              ? "bg-amber-400/15 text-amber-300 shadow-[inset_0_-2px_0_rgb(251_191_36)]"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          GOLD
        </button>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          {marketTab === "gold" ? "Gold / U.S. Dollar · XAUUSD" : "Synthetic indices"}
        </span>
      </div>

      {/* ── Mobile signal bar ── */}
      <div className="md:hidden flex-shrink-0">
        <MobileSignalBar analysis={analysis} instrument={instrumentName} />
      </div>

      {/* ── Body ── */}
      <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden">
        {isMobile ? (
          <div className="flex flex-col gap-3 p-3">
            <div className="rounded-lg border border-border bg-card overflow-hidden relative shadow-md" style={{ height: 260 }}>
              {candles.length > 0 ? (
                <MainChart candles={candles} maValues={maValues} markers={allMarkers} />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-muted-foreground font-mono text-sm">
                  WAITING FOR TICK DATA...
                </div>
              )}
            </div>

            <SignalCard analysis={analysis} instrument={instrumentName} compact />

            <div className="flex gap-3 overflow-x-auto pb-1 snap-x">
              {([
                { label: "STOCH (19,4,4)", Chart: StochChart },
                { label: "MACD (12,26,9)", Chart: MACDChart  },
                { label: "AO (5,34)",      Chart: AOChart     },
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
          <div className="grid grid-cols-4 h-full gap-4 p-4">
            <div className="col-span-3 flex flex-col gap-4 min-h-0">
              <div className="flex-[2] rounded-lg border border-border bg-card overflow-hidden relative shadow-md min-h-0">
                {candles.length > 0 ? (
                  <MainChart candles={candles} maValues={maValues} markers={allMarkers} />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-muted-foreground font-mono text-sm">
                    WAITING FOR TICK DATA...
                  </div>
                )}
              </div>
              <div className="flex-1 grid grid-cols-3 gap-4 min-h-0">
                {([
                  { label: "STOCH (19,4,4)", Chart: StochChart },
                  { label: "MACD (12,26,9)", Chart: MACDChart  },
                  { label: "AO (5,34)",      Chart: AOChart     },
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
