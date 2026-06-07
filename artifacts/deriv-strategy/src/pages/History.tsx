import { useState } from "react";
import { useListSignals, useGetSignalStats, useListInstruments, getListSignalsQueryKey } from "@workspace/api-client-react";
import { format } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, TrendingUp, TrendingDown, Target, Activity } from "lucide-react";

export default function History() {
  const [symbol, setSymbol] = useState<string>("ALL");
  const { data: instruments } = useListInstruments({ query: { queryKey: ["/api/instruments"] } });
  
  const queryParams = symbol === "ALL" ? { limit: 100 } : { symbol, limit: 100 };
  const { data: signals } = useListSignals(queryParams, { query: { queryKey: getListSignalsQueryKey(queryParams) } });
  const { data: stats } = useGetSignalStats({ query: { queryKey: ["/api/signals/stats"] } });

  return (
    <div className="p-8 max-w-6xl mx-auto flex flex-col gap-8 h-full overflow-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-mono text-primary">SIGNAL HISTORY</h1>
          <p className="text-muted-foreground font-mono mt-1">Audit log of detected trading opportunities.</p>
        </div>
        <Select value={symbol} onValueChange={setSymbol}>
          <SelectTrigger className="w-[200px] font-mono bg-card">
            <SelectValue placeholder="Filter by Symbol" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL" className="font-mono">ALL SYMBOLS</SelectItem>
            {instruments?.map(inst => (
              <SelectItem key={inst.symbol} value={inst.symbol} className="font-mono">
                {inst.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card className="bg-card border-border shadow-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-2">
              <Activity size={14} /> TOTAL SIGNALS
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-mono font-bold">{stats?.totalSignals || 0}</div>
          </CardContent>
        </Card>
        <Card className="bg-card border-border shadow-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-2">
              <Target size={14} /> VALID SIGNALS
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-mono font-bold text-primary">{stats?.validSignals || 0}</div>
          </CardContent>
        </Card>
        <Card className="bg-card border-border shadow-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-2">
              <TrendingUp size={14} /> BUY SIGNALS
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-mono font-bold text-primary">{stats?.buySignals || 0}</div>
          </CardContent>
        </Card>
        <Card className="bg-card border-border shadow-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-2">
              <TrendingDown size={14} /> SELL SIGNALS
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-mono font-bold text-destructive">{stats?.sellSignals || 0}</div>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card border-border flex-1 flex flex-col min-h-[400px] shadow-md">
        <div className="overflow-auto flex-1">
          <Table>
            <TableHeader className="bg-muted/50 font-mono sticky top-0 z-10 shadow-sm">
              <TableRow>
                <TableHead>TIME</TableHead>
                <TableHead>SYMBOL</TableHead>
                <TableHead>DIRECTION</TableHead>
                <TableHead>PRICE</TableHead>
                <TableHead>CONFLUENCE</TableHead>
                <TableHead className="text-right">VALID</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="font-mono">
              {signals?.map(signal => (
                <TableRow key={signal.id}>
                  <TableCell className="text-muted-foreground">
                    {format(new Date(signal.createdAt), 'MMM dd, HH:mm:ss')}
                  </TableCell>
                  <TableCell>{signal.symbol}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={`
                      ${signal.direction === 'BUY' ? 'text-primary border-primary bg-primary/10' : ''}
                      ${signal.direction === 'SELL' ? 'text-destructive border-destructive bg-destructive/10' : ''}
                    `}>
                      {signal.direction}
                    </Badge>
                  </TableCell>
                  <TableCell>{signal.price.toFixed(4)}</TableCell>
                  <TableCell>
                    {signal.confluenceScore}/4
                  </TableCell>
                  <TableCell className="text-right">
                    {signal.isValid ? (
                      <Check className="inline-block text-primary" size={16} />
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {!signals?.length && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    No signals found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
