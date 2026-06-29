import { useState } from "react";
import { useListSignals, useGetSignalStats, useListInstruments, useUpdateSignal, getListSignalsQueryKey, getGetSignalStatsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Check, TrendingUp, TrendingDown, Target, Activity, Trophy, ThumbsUp, ThumbsDown } from "lucide-react";

export default function History() {
  const [symbol, setSymbol] = useState<string>("ALL");
  const queryClient = useQueryClient();

  const { data: instruments } = useListInstruments({ query: { queryKey: ["/api/instruments"] } });

  const queryParams = symbol === "ALL" ? { limit: 100 } : { symbol, limit: 100 };
  const signalsQueryKey = getListSignalsQueryKey(queryParams);
  const statsQueryKey   = getGetSignalStatsQueryKey();

  const { data: signals } = useListSignals(queryParams, { query: { queryKey: signalsQueryKey } });
  const { data: stats }   = useGetSignalStats({ query: { queryKey: statsQueryKey } });

  const { mutate: updateSignal, isPending: isUpdating } = useUpdateSignal({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: signalsQueryKey });
        queryClient.invalidateQueries({ queryKey: statsQueryKey });
      },
    },
  });

  const setOutcome = (id: number, outcome: "win" | "loss" | null) => {
    updateSignal({ id, data: { outcome } });
  };

  const winCount  = stats?.winCount  ?? 0;
  const lossCount = stats?.lossCount ?? 0;
  const judged    = winCount + lossCount;
  const winRate   = judged > 0 ? Math.round((winCount / judged) * 100) : null;

  const statCards = [
    { label: "TOTAL",    value: stats?.totalSignals ?? 0, icon: <Activity size={14} />,    color: "" },
    { label: "VALID",    value: stats?.validSignals ?? 0, icon: <Target size={14} />,       color: "text-primary" },
    { label: "BUY",      value: stats?.buySignals   ?? 0, icon: <TrendingUp size={14} />,   color: "text-primary" },
    { label: "SELL",     value: stats?.sellSignals  ?? 0, icon: <TrendingDown size={14} />, color: "text-destructive" },
    {
      label: "WIN RATE",
      value: winRate !== null ? `${winRate}%` : "—",
      sub: winRate !== null ? `${winCount}W / ${lossCount}L` : `${judged} judged`,
      icon: <Trophy size={14} />,
      color: winRate !== null ? (winRate >= 50 ? "text-primary" : "text-destructive") : "text-muted-foreground",
    },
  ];

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* ── Header ── */}
      <header className="flex-shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 md:px-8 md:py-5 border-b border-border bg-card/50">
        <div>
          <h1 className="text-lg md:text-3xl font-bold tracking-tight font-mono text-primary">SIGNAL HISTORY</h1>
          <p className="text-muted-foreground font-mono text-xs md:text-sm mt-0.5">Audit log of detected trading opportunities.</p>
        </div>
        <Select value={symbol} onValueChange={setSymbol}>
          <SelectTrigger className="w-full sm:w-[200px] font-mono bg-card text-xs md:text-sm h-9">
            <SelectValue placeholder="Filter by Symbol" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL" className="font-mono">ALL SYMBOLS</SelectItem>
            {instruments?.map(inst => (
              <SelectItem key={inst.symbol} value={inst.symbol} className="font-mono text-xs">
                {inst.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </header>

      {/* ── Scrollable body ── */}
      <div className="flex-1 overflow-y-auto p-3 md:p-6 flex flex-col gap-4">
        {/* Stats — 3 on mobile, 5 across on md+ */}
        <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
          {statCards.map(({ label, value, sub, icon, color }) => (
            <Card key={label} className="bg-card border-border shadow-md">
              <CardHeader className="pb-1 pt-3 px-4">
                <CardTitle className="text-[10px] md:text-xs font-mono text-muted-foreground flex items-center gap-1.5">
                  {icon} {label}
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-3">
                <div className={`text-xl md:text-3xl font-mono font-bold ${color}`}>{value}</div>
                {sub && <div className="text-[10px] font-mono text-muted-foreground mt-0.5">{sub}</div>}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Table */}
        <Card className="bg-card border-border flex-1 flex flex-col shadow-md min-h-[300px]">
          <div className="overflow-auto flex-1">
            <Table>
              <TableHeader className="bg-muted/50 font-mono sticky top-0 z-10 shadow-sm">
                <TableRow>
                  <TableHead className="text-xs whitespace-nowrap">TIME</TableHead>
                  <TableHead className="text-xs whitespace-nowrap hidden sm:table-cell">SYMBOL</TableHead>
                  <TableHead className="text-xs whitespace-nowrap">DIR</TableHead>
                  <TableHead className="text-xs whitespace-nowrap hidden sm:table-cell">PRICE</TableHead>
                  <TableHead className="text-xs whitespace-nowrap">CONF</TableHead>
                  <TableHead className="text-xs whitespace-nowrap text-center">OUTCOME</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="font-mono text-xs md:text-sm">
                {signals?.map(signal => (
                  <TableRow key={signal.id}>
                    <TableCell className="text-muted-foreground whitespace-nowrap py-2">
                      <span className="hidden md:inline">{format(new Date(signal.createdAt), "MMM dd, HH:mm:ss")}</span>
                      <span className="md:hidden">{format(new Date(signal.createdAt), "MM/dd HH:mm")}</span>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell py-2 whitespace-nowrap">{signal.symbol}</TableCell>
                    <TableCell className="py-2">
                      <Badge
                        variant="outline"
                        className={`text-[10px] px-1.5 py-0
                          ${signal.direction === "BUY"  ? "text-primary border-primary bg-primary/10"            : ""}
                          ${signal.direction === "SELL" ? "text-destructive border-destructive bg-destructive/10" : ""}
                        `}
                      >
                        {signal.direction}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell py-2">{Number(signal.price).toFixed(4)}</TableCell>
                    <TableCell className="py-2">{signal.confluenceScore}/4</TableCell>
                    <TableCell className="py-1.5">
                      <div className="flex items-center justify-center gap-1">
                        {signal.outcome === "win" ? (
                          <>
                            <Badge className="bg-primary/20 text-primary border-primary/30 text-[10px] px-1.5 py-0 font-mono">WIN</Badge>
                            <Button
                              variant="ghost" size="icon"
                              className="h-6 w-6 text-muted-foreground hover:text-foreground"
                              disabled={isUpdating}
                              onClick={() => setOutcome(signal.id, null)}
                              title="Clear outcome"
                            >×</Button>
                          </>
                        ) : signal.outcome === "loss" ? (
                          <>
                            <Badge className="bg-destructive/20 text-destructive border-destructive/30 text-[10px] px-1.5 py-0 font-mono">LOSS</Badge>
                            <Button
                              variant="ghost" size="icon"
                              className="h-6 w-6 text-muted-foreground hover:text-foreground"
                              disabled={isUpdating}
                              onClick={() => setOutcome(signal.id, null)}
                              title="Clear outcome"
                            >×</Button>
                          </>
                        ) : (
                          <>
                            <Button
                              variant="outline" size="sm"
                              className="h-6 px-2 text-[10px] font-mono border-primary/40 text-primary hover:bg-primary/10"
                              disabled={isUpdating}
                              onClick={() => setOutcome(signal.id, "win")}
                            >
                              <ThumbsUp size={10} className="mr-1" />W
                            </Button>
                            <Button
                              variant="outline" size="sm"
                              className="h-6 px-2 text-[10px] font-mono border-destructive/40 text-destructive hover:bg-destructive/10"
                              disabled={isUpdating}
                              onClick={() => setOutcome(signal.id, "loss")}
                            >
                              <ThumbsDown size={10} className="mr-1" />L
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {!signals?.length && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground font-mono text-sm">
                      No signals found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      </div>
    </div>
  );
}
