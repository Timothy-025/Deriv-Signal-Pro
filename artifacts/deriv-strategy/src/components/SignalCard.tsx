import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, X, Clock, TrendingUp, TrendingDown } from "lucide-react";
import { AnalysisResult } from "../utils/signalAnalyzer";

interface SignalCardProps {
  analysis: AnalysisResult | null;
  instrument: string;
  compact?: boolean;
}

export function SignalCard({ analysis, instrument, compact = false }: SignalCardProps) {
  if (!analysis) {
    return (
      <Card className="border-border bg-card flex flex-col shadow-lg h-full">
        <CardContent className="flex-1 flex items-center justify-center font-mono text-muted-foreground py-8">
          <div className="flex flex-col items-center gap-3">
            <Clock size={36} className="animate-pulse" />
            <span className="text-sm">ANALYZING TICK DATA...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  const { direction, confluenceScore, isValid, stochValue, stochDValue, macdValue, aoValue, maPosition, price } = analysis;

  const directionColor =
    direction === "BUY"  ? "text-primary bg-primary/10 border-primary shadow-[0_0_20px_rgba(0,255,128,0.2)]" :
    direction === "SELL" ? "text-destructive bg-destructive/10 border-destructive shadow-[0_0_20px_rgba(255,50,100,0.2)]" :
                           "text-muted-foreground bg-muted border-border";

  const tick = (ok: boolean) => ok
    ? <Check className="text-primary" size={14} />
    : <X className="text-destructive" size={14} />;

  // STOCH BUY:  %K > %D AND %K > 20
  // STOCH SELL: %K < %D AND %K < 80
  const stochOk = direction === "BUY"  ? stochValue > stochDValue && stochValue > 20
                : direction === "SELL" ? stochValue < stochDValue && stochValue < 80
                : false;
  const macdOk  = direction === "BUY"  ? macdValue > 0  : direction === "SELL" ? macdValue < 0  : false;
  const aoOk    = direction === "BUY"  ? aoValue > 0    : direction === "SELL" ? aoValue < 0    : false;
  // Price vs MA: BUY = price ABOVE MA, SELL = price BELOW MA
  const maOk    = direction === "BUY"  ? maPosition === "above"
                : direction === "SELL" ? maPosition === "below"
                : false;

  const stochLabel = `%K ${stochValue.toFixed(1)} / %D ${stochDValue.toFixed(1)}`;

  const indicators = [
    { label: "STOCH",       value: stochLabel,               ok: stochOk },
    { label: "MACD",        value: macdValue.toFixed(4),     ok: macdOk  },
    { label: "AO",          value: aoValue.toFixed(4),       ok: aoOk    },
    { label: "PRICE vs MA", value: maPosition.toUpperCase(), ok: maOk    },
  ];

  /* ── Compact (mobile inline) ── */
  if (compact) {
    return (
      <Card className="border-border bg-card shadow-lg relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[linear-gradient(rgba(255,255,255,0)_50%,rgba(0,0,0,1)_50%)] bg-[length:100%_4px]" />

        <CardContent className="p-3 relative z-10">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-[10px] font-mono text-muted-foreground tracking-wider uppercase">{instrument}</p>
              <p className="text-xl font-mono font-bold tracking-tighter">{price.toFixed(4)}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className={`text-[10px] px-1.5 py-0 font-mono ${isValid ? "border-primary text-primary bg-primary/10" : "border-yellow-400 text-yellow-400 bg-yellow-400/10"}`}>
                {isValid ? "VALID" : "WEAK"}
              </Badge>
              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono font-black text-sm tracking-widest ${directionColor}`}>
                {direction === "BUY"  && <TrendingUp size={16} />}
                {direction === "SELL" && <TrendingDown size={16} />}
                {direction === "WAIT" && <Clock size={16} />}
                {direction}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-xs">
            {indicators.map(({ label, value, ok }) => (
              <div key={label} className="flex items-center justify-between px-2 py-1.5 rounded bg-muted/30 border border-border/50">
                <span className="text-muted-foreground">{label}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold">{value}</span>
                  {tick(ok)}
                </div>
              </div>
            ))}
          </div>

          <p className="text-center font-mono text-xs text-muted-foreground mt-2">
            CONFLUENCE: <span className={`font-bold ${isValid ? "text-primary" : "text-yellow-400"}`}>{confluenceScore}/4</span>
          </p>
        </CardContent>
      </Card>
    );
  }

  /* ── Full (desktop sidebar) ── */
  return (
    <Card className="h-full border-border bg-card flex flex-col shadow-lg relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[linear-gradient(rgba(255,255,255,0)_50%,rgba(0,0,0,1)_50%)] bg-[length:100%_4px]" />

      <CardHeader className="border-b border-border pb-4 relative z-10">
        <div className="flex justify-between items-start">
          <CardTitle className="font-mono text-sm text-muted-foreground tracking-wider uppercase">{instrument}</CardTitle>
          <Badge variant="outline" className={`font-mono text-xs ${isValid ? "border-primary text-primary bg-primary/10 shadow-[0_0_10px_rgba(0,255,128,0.2)]" : "border-yellow-400 text-yellow-400 bg-yellow-400/10"}`}>
            {isValid ? "VALID TRADE" : "WEAK SIGNAL"}
          </Badge>
        </div>
        <div className="text-4xl font-mono font-bold tracking-tighter mt-2 text-foreground">
          {price.toFixed(4)}
        </div>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col gap-6 pt-6 relative z-10">
        <div className="flex flex-col items-center gap-2">
          <div className={`w-full py-8 rounded-lg border-2 flex items-center justify-center gap-4 transition-colors ${directionColor}`}>
            {direction === "BUY"  && <TrendingUp size={40} />}
            {direction === "SELL" && <TrendingDown size={40} />}
            {direction === "WAIT" && <Clock size={40} />}
            <span className="text-5xl font-mono font-black tracking-widest">{direction}</span>
          </div>
          <div className="font-mono text-sm text-muted-foreground mt-4">
            CONFLUENCE: <span className={`font-bold ${isValid ? "text-primary" : "text-yellow-400"}`}>{confluenceScore}/4</span>
          </div>
        </div>

        <div className="flex-1 space-y-3 font-mono text-sm">
          {indicators.map(({ label, value, ok }) => (
            <div key={label} className="flex items-center justify-between p-3 rounded bg-muted/30 border border-border/50">
              <span className="text-muted-foreground">{label}</span>
              <div className="flex items-center gap-3">
                <span className="font-bold">{value}</span>
                {tick(ok)}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
