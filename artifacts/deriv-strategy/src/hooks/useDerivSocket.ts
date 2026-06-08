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

  // Generation counter — incremented on every connect() call.
  // Each onmessage closure captures its own gen; if genRef.current has moved
  // on, the message belongs to a stale (closed) connection and is discarded.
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

    // Bump generation — all closures from previous connections will see a
    // different gen and will bail out immediately.
    const gen = ++genRef.current;

    setStatus("Connecting");
    setCandles([]);
    lastSavedEpochRef.current = null;

    const es = new EventSource(getStreamUrl(sym));
    esRef.current = es;

    es.onopen = () => {
      if (genRef.current !== gen) return;
      setStatus("Live");
    };

    es.onmessage = (event) => {
      // Discard messages from stale connections
      if (genRef.current !== gen) return;

      let parsed: { candle: Candle; isNew: boolean };
      try {
        parsed = JSON.parse(event.data);
      } catch {
        return;
      }

      const { candle, isNew } = parsed;

      setCandles(prev => {
        // Double-check gen inside the state updater too — prevents a rare
        // race where the updater is queued just before genRef bumps.
        if (genRef.current !== gen) return prev;

        const newArr = [...prev];
        const last = newArr[newArr.length - 1];

        if (!isNew) {
          // History candle — deduplicate and insert in chronological order.
          // Do NOT reject based on epoch vs last; the 150-candle history batch
          // can arrive after a 1-candle subscribe response, so older candles
          // must still be accepted and spliced into the correct position.
          if (newArr.some(c => c.epoch === candle.epoch)) return prev;
          let i = newArr.length;
          while (i > 0 && newArr[i - 1].epoch > candle.epoch) i--;
          newArr.splice(i, 0, candle);
          return newArr;
        }

        // Live update
        if (last && candle.epoch === last.epoch) {
          newArr[newArr.length - 1] = candle;
        } else if (!last || candle.epoch > last.epoch) {
          // A new candle opened — analyse the just-closed one
          if (last) {
            const analysis = analyzeSignal(newArr);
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
          newArr.push(candle);
          if (newArr.length > 250) newArr.shift();
        }
        return newArr;
      });
    };

    // Named error events forwarded from the backend (Deriv API errors)
    es.addEventListener("error", (event: MessageEvent) => {
      if (genRef.current !== gen) return;
      // This is a named SSE "error" event (not a connection error)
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
      // Invalidate all pending closures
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
