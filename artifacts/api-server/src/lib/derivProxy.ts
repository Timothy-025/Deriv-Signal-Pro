import { WebSocketServer, WebSocket } from "ws";
import { IncomingMessage } from "http";
import { logger } from "./logger";

const DERIV_WS_URL = "wss://api.derivws.com/trading/v1/options/ws/public";

export function setupDerivProxy(wss: WebSocketServer) {
  wss.on("connection", (clientWs: WebSocket, req: IncomingMessage) => {
    logger.info({ url: req.url }, "Client connected to Deriv proxy");

    let derivWs: WebSocket | null = null;
    let derivConnected = false;
    const pendingMessages: string[] = [];

    function connectToDeriv() {
      derivWs = new WebSocket(DERIV_WS_URL);

      derivWs.on("open", () => {
        derivConnected = true;
        logger.info("Connected to Deriv WebSocket");
        // Flush any pending messages
        for (const msg of pendingMessages) {
          derivWs!.send(msg);
        }
        pendingMessages.length = 0;
      });

      derivWs.on("message", (data) => {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(data.toString());
        }
      });

      derivWs.on("close", () => {
        derivConnected = false;
        logger.info("Deriv WebSocket closed");
        if (clientWs.readyState === WebSocket.OPEN) {
          // Reconnect after 2 seconds
          setTimeout(connectToDeriv, 2000);
        }
      });

      derivWs.on("error", (err) => {
        logger.error({ err }, "Deriv WebSocket error");
      });
    }

    connectToDeriv();

    clientWs.on("message", (data) => {
      const msg = data.toString();
      if (derivConnected && derivWs?.readyState === WebSocket.OPEN) {
        derivWs.send(msg);
      } else {
        pendingMessages.push(msg);
      }
    });

    clientWs.on("close", () => {
      logger.info("Client disconnected from Deriv proxy");
      if (derivWs) {
        derivWs.close();
        derivWs = null;
      }
    });

    clientWs.on("error", (err) => {
      logger.error({ err }, "Client WebSocket error");
    });
  });
}
