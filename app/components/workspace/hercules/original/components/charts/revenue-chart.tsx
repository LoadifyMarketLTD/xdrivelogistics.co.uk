import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "../ui/chart";
import { formatCompactMoney, formatDay } from "../../lib/format";
import { useId } from "react";
type WeekPoint = {week:string;valuePence:number};

/** Weekly value of the tenant's own completed work (see domain/analytics.ts). */
export default function RevenueChart({ weeks, label, className }: { weeks: WeekPoint[]; label: string; className?: string }) {
  const config = { revenue: { label: `${label} (£)`, color: "var(--chart-1)" } } satisfies ChartConfig;
  const gradient = "rev-fill-" + useId().replace(/:/g, "");
  const data = weeks.map((w) => ({ week: formatDay(w.week), revenue: w.valuePence / 100 }));
  return (
    <ChartContainer config={config} className={className}>
      <AreaChart data={data} margin={{ left: 4, right: 12, top: 8 }}>
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-revenue)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--color-revenue)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="week" tickLine={false} axisLine={false} tickMargin={8} fontSize={11} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={48}
          fontSize={11}
          tickFormatter={(v: number) => formatCompactMoney(v * 100)}
        />
        <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
        <Area dataKey="revenue" type="monotone" stroke="var(--color-revenue)" strokeWidth={2} fill={"url(#"+gradient+")"} isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  );
}
