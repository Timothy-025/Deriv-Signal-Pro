---
name: Deriv public-market WebSocket
description: Verified connection behavior and active-symbol response shapes for public market data.
---

Use `wss://api.derivws.com/trading/v1/options/ws/public` for unauthenticated market data. After the socket opens, send supported API requests such as `active_symbols` and `ticks_history` directly. A JSON `{ "ws_public": 1 }` frame is not a required app-level handshake and is rejected as `UnrecognisedRequest`.

**Why:** Direct tests received active symbols, candle history, and live OHLC updates from this endpoint without an app ID. The documentation’s `ws_public` example was ambiguous, but that message is rejected by the server.

**How to apply:** When changing Deriv market-data connections, test direct requests on the public socket and accept both legacy `symbol`/`display_name` and current `underlying_symbol`/`underlying_symbol_name` active-symbol fields.
