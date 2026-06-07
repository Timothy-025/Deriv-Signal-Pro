import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, X, Clock, TrendingUp, TrendingDown } from "lucide-react";
import { AnalysisResult } from "../utils/signalAnalyzer";

export function SignalCard({ analysis, instrument }: { analysis: AnalysisResult | null, instrument: string }) {
  if (!analysis) {
    return (
      <Card className="h-full border-border bg-card flex flex-col shadow-lg">
        <CardContent className="flex-1 flex items-center justify-center font-mono text-muted-foreground">
          <div className="flex flex-col items-center gap-4">
            <Clock size={48} className="animate-pulse" />
            <span>ANALYZING TICK DATA...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  const { direction, confluenceScore, isValid, rsiValue, macdValue, aoValue, maPosition, price } = analysis;

  const getDirectionColor = (dir: string) => {
    if (dir === "BUY") return "text-primary bg-primary/10 border-primary shadow-[0_0_20px_rgba(0,255,128,0.2)]";
    if (dir === "SELL") return "text-destructive bg-destructive/10 border-destructive shadow-[0_0_20px_rgba(255,50,100,0.2)]";
    return "text-muted-foreground bg-muted border-border";
  };

  const getIndicatorStatus = (value: boolean) => {
    return value ? <Check className="text-primary" size={16} /> : <X className="text-destructive" size={16} />;
  };

  const rsiOk = direction === "BUY" ? rsiValue < 40 : direction === "SELL" ? rsiValue > 60 : false;
  const macdOk = direction === "BUY" ? macdValue > 0 : direction === "SELL" ? macdValue < 0 : false;
  const aoOk = direction === "BUY" ? aoValue > 0 : direction === "SELL" ? aoValue < 0 : false;
  const maOk = direction === "BUY" ? maPosition === "below" : direction === "SELL" ? maPosition === "above" : false;

  return (
    <Card className="h-full border-border bg-card flex flex-col shadow-lg relative overflow-hidden">
      {/* Scanline effect */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[linear-gradient(rgba(255,255,255,0)_50%,rgba(0,0,0,1)_50%)] bg-[length:100%_4px]" />
      
      <CardHeader className="border-b border-border pb-4 relative z-10">
        <div className="flex justify-between items-start">
          <CardTitle className="font-mono text-sm text-muted-foreground tracking-wider uppercase">{instrument}</CardTitle>
          <Badge variant="outline" className={`font-mono ${isValid ? 'border-primary text-primary bg-primary/10 shadow-[0_0_10px_rgba(0,255,128,0.2)]' : 'border-chart-4 text-chart-4 bg-chart-4/10'}`}>
            {isValid ? 'VALID TRADE' : 'WEAK SIGNAL'}
          </Badge>
        </div>
        <div className="text-4xl font-mono font-bold tracking-tighter mt-2 text-foreground">
          {price.toFixed(4)}
        </div>
      </CardHeader>
      
      <CardContent className="flex-1 flex flex-col gap-6 pt-6 relative z-10">
        <div className="flex flex-col items-center gap-2">
          <div className={`w-full py-8 rounded-lg border-2 flex items-center justify-center gap-4 transition-colors ${getDirectionColor(direction)}`}>
            {direction === "BUY" && <TrendingUp size={40} />}
            {direction === "SELL" && <TrendingDown size={40} />}
            {direction === "WAIT" && <Clock size={40} />}
            <span className="text-5xl font-mono font-black tracking-widest">{direction}</span>
          </div>
          <div className="font-mono text-sm text-muted-foreground mt-4">
            CONFLUENCE: <span className={`font-bold ${isValid ? 'text-primary' : 'text-chart-4'}`}>{confluenceScore}/4</span>
          </div>
        </div>

        <div className="flex-1 space-y-3 font-mono text-sm">
          <div className="flex items-center justify-between p-3 rounded bg-muted/30 border border-border/50">
            <span className="text-muted-foreground">RSI</span>
            <div className="flex items-center gap-3">
              <span className="font-bold">{rsiValue.toFixed(2)}</span>
              {getIndicatorStatus(rsiOk)}
            </div>
          </div>
          <div className="flex items-center justify-between p-3 rounded bg-muted/30 border border-border/50">
            <span className="text-muted-foreground">MACD</span>
            <div className="flex items-center gap-3">
              <span className="font-bold">{macdValue.toFixed(4)}</span>
              {getIndicatorStatus(macdOk)}
            </div>
          </div>
          <div className="flex items-center justify-between p-3 rounded bg-muted/30 border border-border/50">
            <span className="text-muted-foreground">AO</span>
            <div className="flex items-center gap-3">
              <span className="font-bold">{aoValue.toFixed(4)}</span>
              {getIndicatorStatus(aoOk)}
            </div>
          </div>
          <div className="flex items-center justify-between p-3 rounded bg-muted/30 border border-border/50">
            <span className="text-muted-foreground">PRICE vs MA</span>
            <div className="flex items-center gap-3">
              <span className="font-bold uppercase">{maPosition}</span>
              {getIndicatorStatus(maOk)}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
