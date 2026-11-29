import { Line, LineChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./ui/chart";
import { day } from "@/api";

export function MilkTrend({
  points,
}: {
  points: ({ date: string } & Record<string, unknown>)[];
}) {
  const records = points.map((p) => ({
    timestamp: new Date(p.date + "T12:00:00").getTime(),
    milk: Number(p.milk_kg),
  }));
  return (
    <ChartContainer
      config={{ milk: { label: "Удой, кг/сут.", color: "var(--chart-line)" } }}
      className="milk-trend"
      aria-label={`Контрольные дойки: ${points.length} измерений`}
    >
      <LineChart
        data={records}
        accessibilityLayer
        margin={{ top: 18, right: 22, bottom: 8, left: 0 }}
      >
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey="timestamp"
          type="number"
          scale="time"
          domain={["dataMin", "dataMax"]}
          tickFormatter={(v) =>
            new Date(v).toLocaleDateString("ru-RU", {
              month: "short",
              day: "numeric",
            })
          }
          axisLine={false}
          tickLine={false}
          minTickGap={45}
          tickMargin={12}
        />
        <YAxis
          width={40}
          axisLine={false}
          tickLine={false}
          domain={[0, "auto"]}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(value) =>
                day(new Date(Number(value)).toISOString())
              }
            />
          }
        />
        <Line
          type="linear"
          dataKey="milk"
          stroke="var(--color-milk)"
          strokeWidth={2.5}
          dot={{ r: 3, strokeWidth: 0 }}
          activeDot={{ r: 6, stroke: "var(--card)", strokeWidth: 3 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
