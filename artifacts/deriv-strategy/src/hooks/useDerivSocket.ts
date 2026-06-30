import { useState, useEffect, useRef, useCallback } from "react";
import { Candle } from "../utils/indicators";
import { useCreateSignal } from "@workspace/api-client-react";
import { analyzeSignal } from "../utils/signalAnalyzer";
import { useToast } from "@/hooks/use-toast";

export type ConnectionStatus = "Connecting" | "Live" | "Disconnected";
export type SignalMarker = { epoch: number; direction: "BUY" | "SELL" };

function getStreamUrl(symbol: string): string {
  return `/api/stream/${encodeURIComponent(symbol)}`;
}

interface UseDerivSocketOptions {
  onValidSignal?: (direction: "BUY" | "SELL", symbol: string) => void;
}

export function useDerivSocket(
  initialSymbol: string = "R_100",
  options: UseDerivSocketOptions = {},
) {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>("Disconnected");
  const [signalMarkers, setSignalMarkers] = useState<SignalMarker[]>([]);

  const esRef = useRef<EventSource | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const symbolRef = useRef(symbol);
  const lastSavedEpochRef = useRef<number | null>(null);
  // Tracks whether we've already analyzed the closed candle after history loads,
  // so we don't repeat the on-connect analysis on every subsequent tick.
  const historyAnalyzedRef = useRef(false);

  // Canonical source of truth for candles — updated synchronously in the
  // event handler so analysis never reads stale state via closure.
  const candlesRef = useRef<Candle[]>([]);

  // Generation counter — incremented on every connect() call so that
  // messages from a closed connection are silently discarded.
  const genRef = useRef(0);

  // Keep a fresh ref to the callback so the stable connect() closure always
  // calls the latest version without needing to re-create the EventSource.
  const onValidSignalRef = useRef(options.onValidSignal);
  useEffect(() => { onValidSignalRef.current = options.onValidSignal; }, [options.onValidSignal]);

  useEffect(() => { symbolRef.current = symbol; }, [symbol]);

  const createSignalMutation = useCreateSignal();
  const { toast } = useToast();

  const createSignalRef = useRef(createSignalMutation);
  const toastRef = useRef(toast);
  useEffect(() => { createSignalRef.current = createSignalMutation; }, [createSignalMutation]);
  useEffect(() => { toastRef.current = toast; }, [toast]);

  const connect = useCallback((sym: string) => {
    if (reconnectRef.current) {
      clearTimeout(reconnectRef.current);
      reconnectRef.current = null;
    }
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }

    const gen = ++genRef.current;

    setStatus("Connecting");
    candlesRef.current = [];
    setCandles([]);
    setSignalMarkers([]);
    lastSavedEpochRef.current = null;
    historyAnalyzedRef.current = false;

    const es = new EventSource(getStreamUrl(sym));
    esRef.current = es;

    es.onopen = () => {
      if (genRef.current !== gen) return;
      setStatus("Live");
    };

    es.onmessage = (event) => {
      if (genRef.current !== gen) return;

      let parsed: { candle: Candle; isNew: boolean };
      try {
        parsed = JSON.parse(event.data);
      } catch {
        return;
      }

      const { candle, isNew } = parsed;

      if (!isNew) {
        const cur = candlesRef.current;
        if (cur.some(c => c.epoch === candle.epoch)) return;
        const next = [...cur];
        let i = next.length;
        while (i > 0 && next[i - 1].epoch > candle.epoch) i--;
        next.splice(i, 0, candle);
        candlesRef.current = next;
        setCandles(next);
        return;
      }

      // ── Live candle update ─────────────────────────────────────────────
      const prev = candlesRef.current;
      const last = prev[prev.length - 1];
      const next = [...prev];

      if (last && candle.epoch === last.epoch) {
        next[next.length - 1] = candle;

        // ── On-connect analysis ──────────────────────────────────────────────
        // First live tick after history loads: immediately analyse the most
        // recently CLOSED candle (second-to-last) so a signal fires right away
        // without waiting up to 15 minutes for the next M15 boundary.
        if (!historyAnalyzedRef.current && next.length >= 2) {
          historyAnalyzedRef.current = true;
          const closedCandles = next.slice(0, -1);          // all except forming candle
          const closedLast    = closedCandles[closedCandles.length - 1];
          const analysis      = analyzeSignal(closedCandles);
          if (analysis?.isValid && lastSavedEpochRef.current !== closedLast.epoch) {
            lastSavedEpochRef.current = closedLast.epoch;
            const closedEpoch = closedLast.epoch;
            const dir = analysis.direction as "BUY" | "SELL";
            createSignalRef.current.mutate({
              data: {
                symbol:          symbolRef.current,
                direction:       analysis.direction,
                confluenceScore: analysis.confluenceScore,
                isValid:         analysis.isValid,
                stochValue:      analysis.stochValue,
                macdValue:       analysis.macdValue,
                aoValue:         analysis.aoValue,
                maPosition:      analysis.maPosition,
                price:           analysis.price,
              },
            }, {
              onSuccess: () => {
                setSignalMarkers(prev => [...prev, { epoch: closedEpoch, direction: dir }]);
                onValidSignalRef.current?.(dir, symbolRef.current);
                toastRef.current({
                  title: `Signal Saved: ${symbolRef.current}`,
                  description: `${dir} — ${analysis.confluenceScore}/4 confluence`,
                });
              },
            });
          }
        }
      } else if (!last || candle.epoch > last.epoch) {
        // New candle opened → previous candle just closed — analyse & save.
        historyAnalyzedRef.current = true;
        if (last) {
          const analysis = analyzeSignal(next);
          if (analysis?.isValid && lastSavedEpochRef.current !== last.epoch) {
            lastSavedEpochRef.current = last.epoch;
            const closedEpoch = last.epoch;
            const dir = analysis.direction as "BUY" | "SELL";

            createSignalRef.current.mutate({
              data: {
                symbol: symbolRef.current,
                direction: analysis.direction,
                confluenceScore: analysis.confluenceScore,
                isValid: analysis.isValid,
                stochValue: analysis.stochValue,
                macdValue: analysis.macdValue,
                aoValue: analysis.aoValue,
                maPosition: analysis.maPosition,
                price: analysis.price,
              },
            }, {
              onSuccess: () => {
                // Place marker on chart at the closed candle's timestamp
                setSignalMarkers(prev => [...prev, { epoch: closedEpoch, direction: dir }]);
                // Fire the alert callback (Dashboard decides whether to play sound / notify)
                onValidSignalRef.current?.(dir, symbolRef.current);
                toastRef.current({
                  title: `Signal Saved: ${symbolRef.current}`,
                  description: `${dir} — ${analysis.confluenceScore}/4 confluence`,
                });
              },
            });
          }
        }
        next.push(candle);
        if (next.length > 250) next.shift();
      }

      candlesRef.current = next;
      setCandles(next);
    };

    es.addEventListener("error", (event: MessageEvent) => {
      if (genRef.current !== gen) return;
      try {
        const { message } = JSON.parse(event.data);
        console.warn("Deriv API error:", message);
      } catch { /* ignore */ }
    });

    es.onerror = () => {
      if (genRef.current !== gen) return;
      setStatus("Disconnected");
      es.close();
      esRef.current = null;
      reconnectRef.current = setTimeout(() => {
        if (genRef.current === gen) connect(symbolRef.current);
      }, 4000);
    };
  }, []);

  useEffect(() => {
    connect(symbol);
    return () => {
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      if (esRef.current) { esRef.current.close(); esRef.current = null; }
      genRef.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    connect(symbol);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  return { symbol, setSymbol, candles, status, signalMarkers };
}
