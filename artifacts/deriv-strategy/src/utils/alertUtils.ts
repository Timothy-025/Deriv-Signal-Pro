export function playSignalAlert(direction: "BUY" | "SELL"): void {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";

    if (direction === "BUY") {
      // Rising tone: 330 Hz → 660 Hz
      osc.frequency.setValueAtTime(330, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.18);
    } else {
      // Falling tone: 660 Hz → 330 Hz
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(330, ctx.currentTime + 0.18);
    }

    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // AudioContext not available — silently ignore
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
      icon: "/favicon.ico",
    });
  } catch {
    // Notifications not available in this context
  }
}
