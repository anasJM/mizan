"use client";

import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Rectangle,
  XAxis,
  YAxis,
  type BarRectangleItem,
  type BarShapeProps,
  type LabelProps,
  type YAxisTickContentProps,
} from "recharts";
import { barsHeight } from "@/components/dashboard/chart-sizes";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { cn } from "@/lib/utils";

/*
 * The three drawings of the dashboard. They are only the drawing: ChartCard adds the title, the text
 * for screen readers and the table. No animation: the page refreshes while the AI works.
 */

/** One bar. `axis` is the short text under or beside it, `label` the full one of the tooltip. */
export type BarDatum = { key: string; label: string; axis?: string; value: number; href: string };
export type StackDatum = { key: string; label: string; axis: string; todo: number; done: number; href: string };

const MAX_NAME = 21;
const NAME_WIDTH = 156;
const COLUMN_CHART = "aspect-auto h-56 w-full cursor-pointer";
const HOVER = { fill: "var(--muted)" };
const VALUE_LABEL = { className: "pointer-events-none fill-foreground font-medium", fontSize: 12 };
/** Invisible, over the bar's whole row or column: a short bar is hard to hit. */
const HIT_AREA = { fill: "transparent" };

/**
 * Opens the list a bar counts. On the bars and not on the chart: the chart only knows which bar is
 * hovered a moment after the pointer moved, so a tap on a phone would open nothing.
 */
function useOpenOnClick<T extends { href: string }>(isEmpty: (item: T) => boolean) {
  const router = useRouter();
  // The bar's own data, not its index: Recharts skips the empty bars when it counts.
  return ({ payload }: BarRectangleItem) => {
    const clicked = payload as T | undefined;
    if (clicked && !isEmpty(clicked)) router.push(clicked.href);
  };
}

/** The tooltip's title: the full label of the hovered bar. */
function fullLabel(_: unknown, payload: readonly { payload?: { label?: string } }[]) {
  return payload[0]?.payload?.label;
}

/** Horizontal bars with a name on the left and the value at the tip. */
export function HorizontalBars({ data, valueName }: { data: BarDatum[]; valueName: string }) {
  const open = useOpenOnClick<BarDatum>(({ value }) => value === 0);
  const names = new Map(data.map(({ key, label }) => [key, label]));
  const config: ChartConfig = { value: { label: valueName, color: "var(--chart-1)" } };
  return (
    <ChartContainer
      config={config}
      className="aspect-auto w-full cursor-pointer"
      style={{ height: barsHeight(data.length) }}
    >
      <BarChart accessibilityLayer={false} data={data} layout="vertical" margin={{ left: 0, right: 36 }}>
        <XAxis type="number" dataKey="value" domain={[0, "dataMax"]} hide />
        <YAxis
          type="category"
          // The key, not the name: two lawyers can have the same one.
          dataKey="key"
          tick={(tick: YAxisTickContentProps) => <NameTick {...tick} name={names.get(String(tick.payload.value)) ?? ""} />}
          width={NAME_WIDTH}
          interval={0}
          axisLine={false}
          tickLine={false}
        />
        <ChartTooltip cursor={HOVER} content={<ChartTooltipContent labelFormatter={fullLabel} />} />
        <Bar
          dataKey="value"
          fill="var(--color-value)"
          barSize={16}
          // Not the `radius` prop: without a shape of its own, a bar of 0 is dropped with its label.
          shape={(bar: BarShapeProps) => <Rectangle {...bar} radius={[0, 4, 4, 0]} />}
          background={HIT_AREA}
          onClick={open}
          isAnimationActive={false}
        >
          <LabelList dataKey="value" position="right" offset={8} {...VALUE_LABEL} />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

/** Vertical bars over time, the value on top. No scale on the left: every bar has its number. */
export function Columns({ data, valueName }: { data: BarDatum[]; valueName: string }) {
  const open = useOpenOnClick<BarDatum>(({ value }) => value === 0);
  const config: ChartConfig = { value: { label: valueName, color: "var(--chart-1)" } };
  return (
    <ChartContainer config={config} className={COLUMN_CHART}>
      <BarChart accessibilityLayer={false} data={data} margin={{ top: 20, left: 0, right: 0 }}>
        <XAxis dataKey="axis" tickLine={false} axisLine={{ stroke: "var(--border)" }} tickMargin={8} minTickGap={8} />
        <YAxis hide domain={[0, "dataMax"]} />
        <ChartTooltip cursor={HOVER} content={<ChartTooltipContent labelFormatter={fullLabel} />} />
        <Bar
          dataKey="value"
          fill="var(--color-value)"
          maxBarSize={24}
          radius={[4, 4, 0, 0]}
          background={HIT_AREA}
          onClick={open}
          isAnimationActive={false}
        >
          <LabelList dataKey="value" position="top" formatter={(value) => (value === 0 ? "" : value)} {...VALUE_LABEL} />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

/** Deadlines per week: what is left to do in emerald, what is done in grey on top of it. */
export function StackedWeeks({ data }: { data: StackDatum[] }) {
  const open = useOpenOnClick<StackDatum>(({ todo, done }) => todo + done === 0);
  const config: ChartConfig = {
    todo: { label: "À faire", color: "var(--chart-1)" },
    done: { label: "Faites", color: "var(--chart-muted)" },
  };
  return (
    <ChartContainer config={config} className={COLUMN_CHART}>
      <BarChart accessibilityLayer={false} data={data} margin={{ top: 8, left: 0, right: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="axis" tickLine={false} axisLine={{ stroke: "var(--border)" }} tickMargin={8} interval={0} />
        <YAxis allowDecimals={false} width={24} axisLine={false} tickLine={false} />
        <ChartTooltip cursor={HOVER} content={<ChartTooltipContent labelFormatter={fullLabel} />} />
        <ChartLegend itemSorter={null} content={<ChartLegendContent />} />
        <Bar
          dataKey="todo"
          stackId="week"
          fill="var(--color-todo)"
          barSize={24}
          shape={TodoShape}
          background={HIT_AREA}
          onClick={open}
          isAnimationActive={false}
        >
          <LabelList dataKey="todo" content={<InsideLabel className="fill-white" />} />
        </Bar>
        <Bar
          dataKey="done"
          stackId="week"
          fill="var(--color-done)"
          barSize={24}
          shape={DoneShape}
          background={HIT_AREA}
          onClick={open}
          isAnimationActive={false}
        >
          <LabelList dataKey="done" content={<InsideLabel className="fill-foreground" />} />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

/** A name on one line: Recharts would break a long one over the next rows. The tooltip has it in full. */
function NameTick({ x, y, name }: YAxisTickContentProps & { name: string }) {
  return (
    <text x={x} y={y} dy="0.35em" textAnchor="end" fontSize={12} className="fill-muted-foreground">
      {shorten(name)}
    </text>
  );
}

/** Rounded only when nothing is stacked on it. */
function TodoShape({ payload, ...bar }: BarShapeProps) {
  const covered = (payload as StackDatum | undefined)?.done;
  return <Rectangle {...bar} radius={covered ? 0 : [4, 4, 0, 0]} />;
}

/** A 2 px gap below it, so the two parts are told apart by more than their color. */
function DoneShape({ payload, height, ...bar }: BarShapeProps) {
  const stacked = (payload as StackDatum | undefined)?.todo;
  return <Rectangle {...bar} height={Math.max(0, stacked ? height - 2 : height)} radius={[4, 4, 0, 0]} />;
}

/** The value inside its part, when it fits; the tooltip and the table have it anyway. */
function InsideLabel({ x, y, width, height, value, className }: LabelProps) {
  if (!value || Number(height) < 16) return null;
  return (
    <text
      x={Number(x) + Number(width) / 2}
      y={Number(y) + Number(height) / 2}
      dy="0.35em"
      textAnchor="middle"
      fontSize={12}
      className={cn("pointer-events-none font-medium", className)}
    >
      {value}
    </text>
  );
}

function shorten(name: string): string {
  return name.length > MAX_NAME ? `${name.slice(0, MAX_NAME - 1).trimEnd()}…` : name;
}
