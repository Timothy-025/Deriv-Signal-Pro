import { Clock, TrendingUp, TrendingDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AnalysisResult } from "../utils/signalAnalyzer";

interface MobileSignalBarProps {
  analysis: AnalysisResult | null;
  instrument: string;
}

export function MobileSignalBar({ analysis, instrument }: MobileSignalBarProps) {
  if (!analysis) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-muted/30 border-b border-border font-mono text-xs text-muted-foreground">
        <Clock size={14} className="animate-pulse" />
        <span>Analyzing…</span>
      </div>
    );
  }

  const { direction, confluenceScore, isValid, price } = analysis;

  const dirColor =
    direction === "BUY"  ? "text-primary"     :
    direction === "SELL" ? "text-destructive"  :
    "text-muted-foreground";

  return (
    <div className="flex items-center justify-between px-3 py-2 bg-card border-b border-border font-mono text-xs">
      <span className="text-muted-foreground truncate max-w-[100px]">{instrument}</span>

      <div className={`flex items-center gap-1 font-black tracking-wider ${dirColor}`}>
        {direction === "BUY"  && <TrendingUp size={13} />}
        {direction === "SELL" && <TrendingDown size={13} />}
        {direction === "WAIT" && <Clock size={13} />}
        {direction}
      </div>

      <span className="text-foreground font-bold">{price.toFixed(2)}</span>

      <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${isValid ? "border-primary text-primary bg-primary/10" : "border-yellow-400 text-yellow-400 bg-yellow-400/10"}`}>
        {confluenceScore}/4
      </Badge>
    </div>
  );
}
