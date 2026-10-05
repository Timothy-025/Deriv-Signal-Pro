import { WebSocket } from "ws";
import { logger } from "./logger";

export interface Candle {
  epoch: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

type CandleListener = (candle: Candle, isNew: boolean) => void;
type ErrorListener = (code: string, message: string) => void;

const DERIV_WS_URL = "wss://api.derivws.com/trading/v1/options/ws/public";
const RECONNECT_DELAY = 3000;
const PING_INTERVAL_MS = 25_000;

let reqIdCounter = 1;
function nextReqId() { return reqIdCounter++; }

export interface DerivSymbol {
  symbol: string;
  displayName: string;
  market: string;
  submarket: string;
}

class DerivManager {
  private ws: WebSocket | null = null;
  private connected = false;
  private pendingMessages: string[] = [];
  private listeners     = new Map<string, Set<CandleListener>>();
  private errListeners  = new Map<string, Set<ErrorListener>>();
  private historyBuffer = new Map<string, Candle[]>();
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private pingInterval: ReturnType<typeof setInterval> | null = null;

  // Track which req_id maps to which symbol so we can route responses correctly
  private reqIdToSymbol = new Map<number, string>();

  // The symbol whose subscription is live on Deriv right now
  private activeSymbol: string | null = null;
  // Whether a subscribe call is already pending (prevents double-subscribe on reconnect)
  private subscribePending = false;

  // Active symbols cache
  private activeSymbolsCache: DerivSymbol[] | null = null;
  private activeSymbolsResolvers: Array<(s: DerivSymbol[]) => void> = [];
  private activeSymbolsRequested = false;

  constructor() {
    this.connect();
  }

  private connect() {
    if (this.ws?.readyState === WebSocket.OPEN || this.ws?.readyState === WebSocket.CONNECTING) return;

    logger.info("DerivManager: connecting to Deriv WS");
    this.ws = new WebSocket(DERIV_WS_URL);

    this.ws.on("open", () => {
      this.connected = true;
      logger.info("DerivManager: connected to Deriv");

      // Capture and clear pending state BEFORE flushing so we can decide below.
      const hadPending = this.subscribePending;
      this.subscribePending = false;

      // Flush queued messages first (may include subscribe messages)
      for (const msg of this.pendingMessages) {
        this.ws!.send(msg);
      }
      this.pendingMessages = [];

      // Only call subscribeSymbol if there was no pending subscribe in the queue.
      // (On reconnect with no queued subscribe, re-establish the subscription.)
      if (this.activeSymbol && !hadPending) {
        this.subscribeSymbol(this.activeSymbol);
      }

      // Keep-alive ping
      if (this.pingInterval) clearInterval(this.pingInterval);
      this.pingInterval = setInterval(() => {
        if (this.ws?.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ ping: 1 }));
        }
      }, PING_INTERVAL_MS);

      // Re-request active symbols if we have pending resolvers
      if (this.activeSymbolsResolvers.length > 0 && !this.activeSymbolsCache) {
        this.ws!.send(JSON.stringify({ active_symbols: "brief", product_type: "basic", req_id: 9999 }));
      }
    });

    this.ws.on("message", (data) => {
      this.handleMessage(data.toString());
    });

    this.ws.on("close", () => {
      this.connected = false;
      this.subscribePending = false;
      if (this.pingInterval) { clearInterval(this.pingInterval); this.pingInterval = null; }
      logger.info("DerivManager: Deriv WS closed, reconnecting…");
      this.reconnectTimeout = setTimeout(() => this.connect(), RECONNECT_DELAY);
    });

    this.ws.on("error", (err) => {
      logger.error({ err }, "DerivManager: Deriv WS error");
    });
  }

  private send(msg: object) {
    const str = JSON.stringify(msg);
    if (this.connected && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(str);
    } else {
      this.pendingMessages.push(str);
    }
  }

  private subscribeSymbol(symbol: string) {
    this.subscribePending = true;

    // Single request: 150 candles of history + live subscription.
    // Using one request avoids the race where the subscribe's 1-candle response
    // arrives before the separate history response, which would cause the frontend
    // to reject all older history candles via the epoch-ordering guard.
    const reqId = nextReqId();
    this.reqIdToSymbol.set(reqId, symbol);

    this.send({ forget_all: "candles" });

    this.send({
      ticks_history: symbol,
      subscribe: 1,
      count: 150,
      end: "latest",
      granularity: 900,
      style: "candles",
      adjust_start_time: 1,
      req_id: reqId,
    });

    logger.info({ symbol, reqId }, "DerivManager: subscribing");
  }

  private handleMessage(raw: string) {
    let data: any;
    try { data = JSON.parse(raw); } catch { return; }

    // Ping/pong — ignore
    if (data.msg_type === "ping" || data.msg_type === "pong") return;

    // Debug: log every incoming message
    logger.info({ msg_type: data.msg_type, has_error: !!data.error, req_id: data.req_id, raw_snippet: raw.slice(0, 300) }, "DerivManager: raw message");

    // Active symbols response
    if (data.msg_type === "active_symbols" && Array.isArray(data.active_symbols)) {
      const symbols: DerivSymbol[] = data.active_symbols.map((s: any) => ({
        symbol: String(s.underlying_symbol ?? s.symbol),
        displayName: String(s.underlying_symbol_name ?? s.display_name ?? s.underlying_symbol ?? s.symbol),
        market: String(s.market),
        submarket: String(s.submarket ?? s.subgroup ?? ""),
      }));
      this.activeSymbolsCache = symbols;
      logger.info({ count: symbols.length }, "DerivManager: received active symbols");
      for (const resolve of this.activeSymbolsResolvers) resolve(symbols);
      this.activeSymbolsResolvers = [];
      return;
    }

    if (data.error) {
      // Identify which symbol this error belongs to via req_id or activeSymbol
      const reqId = data.req_id as number | undefined;
      const sym   = (reqId && this.reqIdToSymbol.get(reqId)) ?? this.activeSymbol;

      logger.error(
        { error: data.error, symbol: sym },
        "DerivManager: Deriv API error"
      );

      // Propagate error to all waiting SSE clients for this symbol
      if (sym) {
        const errListeners = this.errListeners.get(sym);
        if (errListeners) {
          for (const fn of errListeners) {
            fn(String(data.error.code ?? "UNKNOWN"), data.error.message ?? "Unknown error");
          }
        }
      }
      return;
    }

    // Resolve symbol from req_id first, then echo_req, then activeSymbol
    const reqId  = data.req_id as number | undefined;
    const symbol = (reqId && this.reqIdToSymbol.get(reqId))
                ?? data.echo_req?.ticks_history
                ?? (data.ohlc?.symbol)
                ?? this.activeSymbol;

    if (!symbol) return;

    if ((data.msg_type === "candles" || data.msg_type === "history") && data.candles) {
      const candles: Candle[] = data.candles.map((c: any) => ({
        epoch: Number(c.epoch),
        open:  Number(c.open),
        high:  Number(c.high),
        low:   Number(c.low),
        close: Number(c.close),
      }));

      // Merge into history buffer (don't overwrite longer history with shorter)
      const existing = this.historyBuffer.get(symbol) ?? [];
      if (candles.length >= existing.length) {
        this.historyBuffer.set(symbol, candles);
      }

      logger.info({ symbol, count: candles.length }, "DerivManager: received history");

      const listeners = this.listeners.get(symbol);
      if (listeners) {
        for (const candle of candles) {
          for (const fn of listeners) fn(candle, false);
        }
      }
    }

    if (data.msg_type === "ohlc") {
      const ohlc = data.ohlc;
      const sym  = ohlc.symbol ?? symbol;
      const candle: Candle = {
        epoch: Number(ohlc.open_time ?? ohlc.epoch),
        open:  Number(ohlc.open),
        high:  Number(ohlc.high),
        low:   Number(ohlc.low),
        close: Number(ohlc.close),
      };

      const buf  = this.historyBuffer.get(sym) ?? [];
      const last = buf[buf.length - 1];
      let isNew  = false;

      if (!last || candle.epoch > last.epoch) {
        buf.push(candle);
        if (buf.length > 300) buf.shift();
        isNew = true;
      } else if (last && candle.epoch === last.epoch) {
        buf[buf.length - 1] = candle;
      }
      this.historyBuffer.set(sym, buf);

      const listeners = this.listeners.get(sym);
      if (listeners) {
        for (const fn of listeners) fn(candle, isNew);
      }
    }
  }

  getActiveSymbols(): Promise<DerivSymbol[]> {
    if (this.activeSymbolsCache) return Promise.resolve(this.activeSymbolsCache);
    return new Promise((resolve) => {
      this.activeSymbolsResolvers.push(resolve);
      if (!this.activeSymbolsRequested) {
        this.activeSymbolsRequested = true;
        // No product_type filter — return all symbols regardless of account type
        this.send({ active_symbols: "brief", req_id: 9999 });
      }
    });
  }

  subscribe(symbol: string, onCandle: CandleListener, onError: ErrorListener) {
    if (!this.listeners.has(symbol))    this.listeners.set(symbol, new Set());
    if (!this.errListeners.has(symbol)) this.errListeners.set(symbol, new Set());

    this.listeners.get(symbol)!.add(onCandle);
    this.errListeners.get(symbol)!.add(onError);

    if (this.activeSymbol !== symbol) {
      this.activeSymbol = symbol;
      this.historyBuffer.set(symbol, []);
      if (this.connected) {
        this.subscribeSymbol(symbol);
      } else {
        // Will be subscribed when WS reconnects
        this.subscribePending = true;
      }
    } else {
      // Same symbol already active — replay history to new listener
      const buf = this.historyBuffer.get(symbol) ?? [];
      for (const candle of buf) onCandle(candle, false);
    }
  }

  unsubscribe(symbol: string, onCandle: CandleListener, onError: ErrorListener) {
    this.listeners.get(symbol)?.delete(onCandle);
    this.errListeners.get(symbol)?.delete(onError);
  }
}

export const derivManager = new DerivManager();
