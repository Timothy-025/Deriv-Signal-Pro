import { useState, useEffect, useRef, useCallback } from "react";
import { Candle } from "../utils/indicators";
import { useCreateSignal } from "@workspace/api-client-react";
import { analyzeSignal } from "../utils/signalAnalyzer";
import { useToast } from "@/hooks/use-toast";
import { DERIV_WS_URL } from "../lib/derivSymbols";

export type ConnectionStatus = "Connecting" | "Live" | "Disconnected";
export type SignalMarker = { epoch: number; direction: "BUY" | "SELL" };
const RECONNECT_DELAY_MS = 4000;
const PING_INTERVAL_MS = 25_000;
const HISTORY_COUNT = 150;

let reqIdCounter = 1;
function nextReqId() { return reqIdCounter++; }

interface UseDerivSocketOptions {
  onValidSignal?: (direction: "BUY" | "SELL", symbol: string) => void;
}

export function useDerivSocket(
  initialSymbol: string = "1HZ100V",
  options: UseDerivSocketOptions = {},
) {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>("Disconnected");
  const [signalMarkers, setSignalMarkers] = useState<SignalMarker[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const genRef = useRef(0);
  const symbolRef = useRef(symbol);
  const lastSavedEpochRef = useRef<number | null>(null);
  const historyAnalyzedRef = useRef(false);
  const candlesRef = useRef<Candle[]>([]);
  const historyReqIdRef = useRef<number>(0);

  const onValidSignalRef = useRef(options.onValidSignal);
  useEffect(() => { onValidSignalRef.current = options.onValidSignal; }, [options.onValidSignal]);
  useEffect(() => { symbolRef.current = symbol; }, [symbol]);

  const createSignalMutation = useCreateSignal();
  const { toast } = useToast();
  const createSignalRef = useRef(createSignalMutation);
  const toastRef = useRef(toast);
  useEffect(() => { createSignalRef.current = createSignalMutation; }, [createSignalMutation]);
  useEffect(() => { toastRef.current = toast; }, [toast]);

  const tryAnalyzeAndSave = useCallback((candles: Candle[], closedCandle: Candle) => {
    if (lastSavedEpochRef.current === closedCandle.epoch) return;
    const analysis = analyzeSignal(candles);
    if (!analysis?.isValid) return;

    lastSavedEpochRef.current = closedCandle.epoch;
    const dir = analysis.direction as "BUY" | "SELL";
    const closedEpoch = closedCandle.epoch;
    const sym = symbolRef.current;

    createSignalRef.current.mutate({
      data: {
        symbol: sym,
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
        setSignalMarkers(prev => [...prev, { epoch: closedEpoch, direction: dir }]);
        onValidSignalRef.current?.(dir, sym);
        toastRef.current({
          title: `Signal: ${sym}`,
          description: `${dir} — ${analysis.confluenceScore}/4 confluence`,
        });
      },
    });
  }, []);

  const connect = useCallback((sym: string) => {
    // Cancel pending reconnect
    if (reconnectRef.current) { clearTimeout(reconnectRef.current); reconnectRef.current = null; }
    if (pingRef.current) { clearInterval(pingRef.current); pingRef.current = null; }
    if (wsRef.current) { wsRef.current.close(); wsRef.current = null; }

    const gen = ++genRef.current;
    candlesRef.current = [];
    historyReqIdRef.current = 0;
    setCandles([]);
    setSignalMarkers([]);
    setStatus("Connecting");
    lastSavedEpochRef.current = null;
    historyAnalyzedRef.current = false;

    const ws = new WebSocket(DERIV_WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      if (genRef.current !== gen) { ws.close(); return; }
      setStatus("Live");

      // Request history + live subscription in one shot
      const reqId = nextReqId();
      historyReqIdRef.current = reqId;
      ws.send(JSON.stringify({
        ticks_history: sym,
        subscribe: 1,
        count: HISTORY_COUNT,
        end: "latest",
        granularity: 900,
        style: "candles",
        adjust_start_time: 1,
        req_id: reqId,
      }));

      // Keep-alive ping
      pingRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ ping: 1 }));
      }, PING_INTERVAL_MS);
    };

    ws.onmessage = (event) => {
      if (genRef.current !== gen) return;

      let data: any;
      try { data = JSON.parse(event.data); } catch { return; }

      if (data.msg_type === "ping" || data.msg_type === "pong") return;

      // History batch (msg_type === "candles")
      if (
        (data.msg_type === "candles" || data.msg_type === "history") &&
        Array.isArray(data.candles)
      ) {
        const batch: Candle[] = data.candles.map((c: any) => ({
          epoch: Number(c.epoch),
          open: Number(c.open),
          high: Number(c.high),
          low: Number(c.low),
          close: Number(c.close),
        }));
        candlesRef.current = batch;
        setCandles([...batch]);
        return;
      }

      // Live tick (msg_type === "ohlc")
      if (data.msg_type === "ohlc" && data.ohlc) {
        const ohlc = data.ohlc;
        const candle: Candle = {
          epoch: Number(ohlc.open_time ?? ohlc.epoch),
          open: Number(ohlc.open),
          high: Number(ohlc.high),
          low: Number(ohlc.low),
          close: Number(ohlc.close),
        };

        const prev = candlesRef.current;
        const last = prev[prev.length - 1];
        let next = [...prev];

        if (last && candle.epoch === last.epoch) {
          // Update forming candle
          next[next.length - 1] = candle;

          // On-connect: analyze the last closed candle the first time a live tick arrives
          if (!historyAnalyzedRef.current && next.length >= 2) {
            historyAnalyzedRef.current = true;
            const closedCandles = next.slice(0, -1);
            tryAnalyzeAndSave(closedCandles, closedCandles[closedCandles.length - 1]);
          }
        } else if (!last || candle.epoch > last.epoch) {
          // New candle — the previous one just closed
          historyAnalyzedRef.current = true;
          if (last) {
            tryAnalyzeAndSave(next, last);
          }
          next.push(candle);
          if (next.length > 250) next.shift();
        }

        candlesRef.current = next;
        setCandles(next);
        return;
      }

      // Error from Deriv
      if (data.error) {
        console.warn("Deriv error:", data.error.code, data.error.message);
      }
    };

    ws.onerror = () => {
      if (genRef.current !== gen) return;
      setStatus("Disconnected");
    };

    ws.onclose = () => {
      if (genRef.current !== gen) return;
      if (pingRef.current) { clearInterval(pingRef.current); pingRef.current = null; }
      setStatus("Disconnected");
      reconnectRef.current = setTimeout(() => {
        if (genRef.current === gen) connect(symbolRef.current);
      }, RECONNECT_DELAY_MS);
    };
  }, [tryAnalyzeAndSave]);

  // Connect once on mount and reconnect when the selected symbol changes.
  useEffect(() => {
    connect(symbol);
    return () => {
      genRef.current++;
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      if (pingRef.current) clearInterval(pingRef.current);
      if (wsRef.current) { wsRef.current.close(); wsRef.current = null; }
    };
  }, [connect, symbol]);

  return { symbol, setSymbol, candles, status, signalMarkers };
}
