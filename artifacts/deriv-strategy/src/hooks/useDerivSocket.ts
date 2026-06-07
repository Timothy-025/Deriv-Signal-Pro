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
  const candlesRef = useRef<Candle[]>([]);

  // Keep refs in sync
  useEffect(() => {
    symbolRef.current = symbol;
  }, [symbol]);

  useEffect(() => {
    candlesRef.current = candles;
  }, [candles]);

  const createSignalMutation = useCreateSignal();
  const { toast } = useToast();

  // Use refs for mutation and toast to keep connect stable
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

    setStatus("Connecting");
    setCandles([]);
    lastSavedEpochRef.current = null;
    candlesRef.current = [];

    const es = new EventSource(getStreamUrl(sym));
    esRef.current = es;

    es.onopen = () => {
      setStatus("Live");
    };

    es.onmessage = (event) => {
      let parsed: { candle: Candle; isNew: boolean };
      try {
        parsed = JSON.parse(event.data);
      } catch {
        return;
      }

      const { candle, isNew } = parsed;

      setCandles(prev => {
        const newArr = [...prev];
        const last = newArr[newArr.length - 1];

        if (!isNew) {
          // History candle
          newArr.push(candle);
          return newArr;
        }

        // Live update: either update last or append new
        if (last && candle.epoch === last.epoch) {
          newArr[newArr.length - 1] = candle;
        } else if (!last || candle.epoch > last.epoch) {
          // Closed candle — check for signal before appending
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
                  rsiValue: analysis.rsiValue,
                  macdValue: analysis.macdValue,
                  aoValue: analysis.aoValue,
                  maPosition: analysis.maPosition,
                  price: analysis.price
                }
              }, {
                onSuccess: () => {
                  toastRef.current({
                    title: `Signal Saved: ${symbolRef.current}`,
                    description: `${analysis.direction} — ${analysis.confluenceScore}/4 confluence`,
                  });
                }
              });
            }
          }
          newArr.push(candle);
          if (newArr.length > 250) newArr.shift();
        }
        return newArr;
      });
    };

    es.onerror = () => {
      setStatus("Disconnected");
      es.close();
      esRef.current = null;
      reconnectRef.current = setTimeout(() => connect(symbolRef.current), 4000);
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
