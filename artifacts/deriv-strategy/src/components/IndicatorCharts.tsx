import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Cell,
  ComposedChart,
} from "recharts";

export function StochChart({
  data,
}: {
  data: { time: string; stochK: number; stochD: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <YAxis domain={[0, 100]} hide />
        <ReferenceLine y={80} stroke="hsl(var(--destructive))" strokeDasharray="3 3" />
        <ReferenceLine y={20} stroke="hsl(var(--chart-1))"     strokeDasharray="3 3" />
        <Tooltip
          contentStyle={{
            backgroundColor: "hsl(var(--card))",
            border: "1px solid hsl(var(--border))",
            fontFamily: "monospace",
          }}
          formatter={(value: number, name: string) => [value.toFixed(2), name === "stochK" ? "%K" : "%D"]}
        />
        {/* Slow %K */}
        <Line type="monotone" dataKey="stochK" stroke="hsl(var(--chart-4))" dot={false} isAnimationActive={false} strokeWidth={2} name="stochK" />
        {/* %D */}
        <Line type="monotone" dataKey="stochD" stroke="hsl(var(--chart-2))" dot={false} isAnimationActive={false} strokeWidth={1.5} strokeDasharray="4 2" name="stochD" />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function MACDChart({
  data,
}: {
  data: { time: string; macd: number; signal: number; hist: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <YAxis hide />
        <Tooltip
          contentStyle={{
            backgroundColor: "hsl(var(--card))",
            border: "1px solid hsl(var(--border))",
            color: "hsl(var(--foreground))",
            fontFamily: "monospace",
          }}
        />
        <Bar dataKey="hist" isAnimationActive={false}>
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={entry.hist > 0 ? "hsl(var(--chart-1))" : "hsl(var(--destructive))"} />
          ))}
        </Bar>
        <Line type="monotone" dataKey="macd"   stroke="hsl(var(--chart-3))" dot={false} isAnimationActive={false} strokeWidth={2} />
        <Line type="monotone" dataKey="signal" stroke="hsl(var(--chart-4))" dot={false} isAnimationActive={false} strokeWidth={2} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function AOChart({ data }: { data: { time: string; ao: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <YAxis hide />
        <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" />
        <Tooltip
          contentStyle={{
            backgroundColor: "hsl(var(--card))",
            border: "1px solid hsl(var(--border))",
            fontFamily: "monospace",
          }}
        />
        <Bar dataKey="ao" isAnimationActive={false}>
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={entry.ao > 0 ? "hsl(var(--chart-1))" : "hsl(var(--destructive))"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
