/** Deriv's unauthenticated public market-data WebSocket. */
export const DERIV_WS_URL =
  "wss://api.derivws.com/trading/v1/options/ws/public";

export interface DerivInstrument {
  symbol: string;
  displayName: string;
  category: string;
}

let cachedInstruments: DerivInstrument[] | null = null;
let fetchPromise: Promise<DerivInstrument[]> | null = null;

function tryFetch(url: string): Promise<DerivInstrument[] | null> {
  return new Promise((resolve) => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      resolve(null);
      return;
    }

    const timeout = setTimeout(() => {
      ws.close();
      resolve(null);
    }, 6000);

    ws.onopen = () => {
      ws.send(JSON.stringify({ active_symbols: "brief", req_id: 1 }));
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string);
        if (data.msg_type === "active_symbols" && Array.isArray(data.active_symbols)) {
          clearTimeout(timeout);
          ws.close();

          const all: any[] = data.active_symbols;
          console.log(`[derivSymbols] ${url} → ${all.length} symbols`);
          if (all.length > 0) {
            const markets = [...new Set(all.map((s: any) => s.market))];
            console.log("[derivSymbols] markets:", markets);
          }

          if (all.length === 0) {
            resolve(null);
            return;
          }

          // Prefer volidx/synthetic_index; fall back to all if filter yields nothing
          const volidx = all.filter(
            (s: any) =>
              s.market === "volidx" ||
              s.market === "synthetic_index" ||
              s.submarket === "random_index",
          );
          const source = volidx.length > 0 ? volidx : all;

          resolve(source.flatMap((s: any) => {
            const symbol = s.underlying_symbol ?? s.symbol;
            if (!symbol) return [];
            return [{
              symbol: String(symbol),
              displayName: String(
                s.underlying_symbol_name ?? s.display_name ?? symbol,
              ),
              category: subcategoryFor(String(s.submarket ?? s.market)),
            }];
          }));
        }
      } catch {
        /* ignore */
      }
    };

    ws.onerror = () => {
      clearTimeout(timeout);
      resolve(null);
    };

    ws.onclose = () => {
      clearTimeout(timeout);
    };
  });
}

export async function fetchDerivInstruments(): Promise<DerivInstrument[]> {
  if (cachedInstruments) return cachedInstruments;
  if (fetchPromise) return fetchPromise;

  fetchPromise = (async () => {
    const result = await tryFetch(DERIV_WS_URL);
    if (result && result.length > 0) {
      cachedInstruments = result;
      return result;
    }
    console.warn("[derivSymbols] public endpoint returned no symbols, using fallback");
    cachedInstruments = FALLBACK_INSTRUMENTS;
    return FALLBACK_INSTRUMENTS;
  })();

  return fetchPromise;
}

function subcategoryFor(submarket: string): string {
  if (submarket === "random_index") return "Volatility";
  if (submarket === "random_daily") return "Daily Reset";
  if (submarket === "crash_index") return "Crash/Boom";
  if (submarket === "step_index") return "Step";
  return "Volatility";
}

export const GOLD_INSTRUMENT: DerivInstrument = {
  symbol: "frxXAUUSD",
  displayName: "Gold / U.S. Dollar",
  category: "Metals",
};

export const FALLBACK_INSTRUMENTS: DerivInstrument[] = [
  { symbol: "1HZ10V",  displayName: "Volatility 10 (1s) Index",  category: "Volatility" },
  { symbol: "1HZ25V",  displayName: "Volatility 25 (1s) Index",  category: "Volatility" },
  { symbol: "1HZ50V",  displayName: "Volatility 50 (1s) Index",  category: "Volatility" },
  { symbol: "1HZ75V",  displayName: "Volatility 75 (1s) Index",  category: "Volatility" },
  { symbol: "1HZ100V", displayName: "Volatility 100 (1s) Index", category: "Volatility" },
  { symbol: "R_10",    displayName: "Volatility 10 Index",        category: "Volatility" },
  { symbol: "R_25",    displayName: "Volatility 25 Index",        category: "Volatility" },
  { symbol: "R_50",    displayName: "Volatility 50 Index",        category: "Volatility" },
  { symbol: "R_75",    displayName: "Volatility 75 Index",        category: "Volatility" },
  { symbol: "R_100",   displayName: "Volatility 100 Index",       category: "Volatility" },
];
