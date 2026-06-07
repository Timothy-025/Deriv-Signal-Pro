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

const DERIV_WS_URL = "wss://ws.binaryws.com/websockets/v3?app_id=1";
const RECONNECT_DELAY = 3000;

class DerivManager {
  private ws: WebSocket | null = null;
  private connected = false;
  private pendingMessages: string[] = [];
  private listeners = new Map<string, Set<CandleListener>>();
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private activeSymbol: string | null = null;
  private historyBuffer = new Map<string, Candle[]>();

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
      for (const msg of this.pendingMessages) {
        this.ws!.send(msg);
      }
      this.pendingMessages = [];

      if (this.activeSymbol) {
        this.subscribeSymbol(this.activeSymbol);
      }
    });

    this.ws.on("message", (data) => {
      this.handleMessage(data.toString());
    });

    this.ws.on("close", () => {
      this.connected = false;
      logger.info("DerivManager: Deriv WS closed, reconnecting...");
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
    this.send({ forget_all: "candles" });

    this.send({
      ticks_history: symbol,
      adjust_start_time: 1,
      count: 150,
      end: "latest",
      granularity: 900,
      style: "candles"
    });

    this.send({
      ticks_history: symbol,
      subscribe: 1,
      count: 1,
      end: "latest",
      granularity: 900,
      style: "candles",
      adjust_start_time: 1
    });
  }

  private handleMessage(raw: string) {
    let data: any;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }

    if (data.error) {
      logger.warn({ error: data.error }, "DerivManager: API error");
      return;
    }

    const symbol = data.echo_req?.ticks_history ?? this.activeSymbol;
    if (!symbol) return;

    if ((data.msg_type === "history" || data.msg_type === "candles") && data.candles) {
      const candles: Candle[] = data.candles.map((c: any) => ({
        epoch: Number(c.epoch),
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close)
      }));
      this.historyBuffer.set(symbol, candles);

      const listeners = this.listeners.get(symbol);
      if (listeners) {
        for (const candle of candles) {
          for (const listener of listeners) {
            listener(candle, false);
          }
        }
      }
    }

    if (data.msg_type === "ohlc") {
      const ohlc = data.ohlc;
      const sym = ohlc.symbol ?? symbol;
      const candle: Candle = {
        epoch: Number(ohlc.open_time ?? ohlc.epoch),
        open: Number(ohlc.open),
        high: Number(ohlc.high),
        low: Number(ohlc.low),
        close: Number(ohlc.close)
      };

      const buf = this.historyBuffer.get(sym) ?? [];
      const last = buf[buf.length - 1];
      let isNew = false;

      if (!last || candle.epoch > last.epoch) {
        buf.push(candle);
        isNew = true;
      } else if (last && candle.epoch === last.epoch) {
        buf[buf.length - 1] = candle;
      }
      this.historyBuffer.set(sym, buf);

      const listeners = this.listeners.get(sym);
      if (listeners) {
        for (const listener of listeners) {
          listener(candle, isNew);
        }
      }
    }
  }

  switchSymbol(symbol: string) {
    if (this.activeSymbol === symbol) return;
    this.activeSymbol = symbol;
    this.historyBuffer.set(symbol, []);

    if (this.connected) {
      this.subscribeSymbol(symbol);
    }
  }

  subscribe(symbol: string, listener: CandleListener) {
    if (!this.listeners.has(symbol)) {
      this.listeners.set(symbol, new Set());
    }
    this.listeners.get(symbol)!.add(listener);

    if (this.activeSymbol !== symbol) {
      this.switchSymbol(symbol);
    } else {
      const buf = this.historyBuffer.get(symbol) ?? [];
      for (const candle of buf) {
        listener(candle, false);
      }
    }
  }

  unsubscribe(symbol: string, listener: CandleListener) {
    this.listeners.get(symbol)?.delete(listener);
  }

  hasListeners(): boolean {
    for (const set of this.listeners.values()) {
      if (set.size > 0) return true;
    }
    return false;
  }
}

export const derivManager = new DerivManager();
