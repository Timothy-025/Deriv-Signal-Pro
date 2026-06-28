import { useState, useEffect, useRef, useCallback } from "react";
import { Candle } from "../utils/indicators";
import { useCreateSignal } from "@workspace/api-client-react";
import { analyzeSignal } from "../utils/signalAnalyzer";
import { useToast } from "@/hooks/use-toast";

export type ConnectionStatus = "Connecting" | "Live" | "Disconnected";

function getStreamUrl(symbol: string): string {
  return `/api/stream/${encodeURIComponent(symbol)}`;
}

export function useDerivSocket(initialSymbol: string = "R_100") {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>("Disconnected");

  const esRef = useRef<EventSource | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const symbolRef = useRef(symbol);
  const lastSavedEpochRef = useRef<number | null>(null);

  // Canonical source of truth for candles — updated synchronously in the
  // event handler so analysis never reads stale state via closure.
  const candlesRef = useRef<Candle[]>([]);

  // Generation counter — incremented on every connect() call so that
  // messages from a closed connection are silently discarded.
  const genRef = useRef(0);

  useEffect(() => { symbolRef.current = symbol; }, [symbol]);

  const createSignalMutation = useCreateSignal();
  const { toast } = useToast();

  const createSignalRef = useRef(createSignalMutation);
  const toastRef = useRef(toast);
  useEffect(() => { createSignalRef.current = createSignalMutation; }, [createSignalMutation]);
  useEffect(() => { toastRef.current = toast; }, [toast]);

  const connect = useCallback((sym: string) => {
    // Cancel any pending reconnect
    if (reconnectRef.current) {
      clearTimeout(reconnectRef.current);
      reconnectRef.current = null;
    }
    // Close the existing EventSource
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }

    // Bump generation — all closures from previous connections will discard
    // their events immediately.
    const gen = ++genRef.current;

    setStatus("Connecting");
    candlesRef.current = [];
    setCandles([]);
    lastSavedEpochRef.current = null;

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
        // History candle — deduplicate and insert in chronological order.
        // Do NOT reject based on epoch vs last; the 150-candle history batch
        // can arrive after a 1-candle subscribe response, so older candles
        // must still be accepted and spliced into the correct position.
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
      // All mutation logic lives here — never inside a state updater, so
      // React StrictMode double-invocation cannot cause double-saves or drops.
      const prev = candlesRef.current;
      const last = prev[prev.length - 1];
      const next = [...prev];

      if (last && candle.epoch === last.epoch) {
        // Tick update for the current open candle — just refresh OHLC
        next[next.length - 1] = candle;
      } else if (!last || candle.epoch > last.epoch) {
        // A new candle just opened → the previous candle has closed.
        // Analyse the just-closed candle array and save if valid.
        if (last) {
          const analysis = analyzeSignal(next); // next still ends with `last`
          if (analysis?.isValid && lastSavedEpochRef.current !== last.epoch) {
            lastSavedEpochRef.current = last.epoch;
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
                toastRef.current({
                  title: `Signal Saved: ${symbolRef.current}`,
                  description: `${analysis.direction} — ${analysis.confluenceScore}/4 confluence`,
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

    // Named error events forwarded from the backend (Deriv API errors)
    es.addEventListener("error", (event: MessageEvent) => {
      if (genRef.current !== gen) return;
      try {
        const { message } = JSON.parse(event.data);
        console.warn("Deriv API error:", message);
      } catch { /* ignore parse failures */ }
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

  // Connect on mount
  useEffect(() => {
    connect(symbol);
    return () => {
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
      genRef.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconnect when symbol changes
  useEffect(() => {
    connect(symbol);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  return { symbol, setSymbol, candles, status };
}
