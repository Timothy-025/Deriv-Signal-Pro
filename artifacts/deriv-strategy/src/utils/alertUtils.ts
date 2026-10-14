// Module-level AudioContext — must be created (or resumed) inside a user gesture.
// Call initAudioContext() from a click handler, then playSignalAlert() will work
// even if called much later.
let _audioCtx: AudioContext | null = null;

export function initAudioContext(): void {
  try {
    if (!_audioCtx) {
      _audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    // Resume in case the browser auto-suspended it
    if (_audioCtx.state === "suspended") {
      _audioCtx.resume();
    }
  } catch {
    // AudioContext not available in this environment
  }
}

export function playSignalAlert(direction: "BUY" | "SELL"): void {
  const ctx = _audioCtx;
  if (!ctx || ctx.state === "suspended") return;

  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";

    if (direction === "BUY") {
      osc.frequency.setValueAtTime(330, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.18);
    } else {
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(330, ctx.currentTime + 0.18);
    }

    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Silently ignore playback errors
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  const result = await Notification.requestPermission();
  return result === "granted";
}

export function sendSignalNotification(direction: string, symbol: string): void {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    new Notification(`${direction} Signal — ${symbol}`, {
      body: "Valid trade detected on M15 timeframe",
      icon: "/pwa-icon-512.png",
    });
  } catch {
    // Not available in this context
  }
}
