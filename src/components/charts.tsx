"use client";

import { useId } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Currency } from "@/lib/currency";
import { formatMetric, type Metric, type SavedRow, type TagRow, type TimeRow } from "@/lib/insights";
import { useChartTheme, usePrefersReducedMotion, type ChartTheme } from "./chart-theme";

interface BaseProps {
  metric: Metric;
  currency: Currency;
}

interface TableRow {
  label: string;
  saved: number;
  spent: number;
}

const metricName = (metric: Metric) => (metric === "money" ? "money" : "hours of work");

/** Short axis labels such as "$1.2K" or "3h". */
function formatTick(value: number, { metric, currency }: BaseProps): string {
  if (metric === "hours") return `${Math.round(value * 10) / 10}h`;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function sharedChartParts(theme: ChartTheme, props: BaseProps) {
  const tick = { fill: theme.text, fontSize: 12 };
  return {
    tick,
    tooltip: (
      <Tooltip
        formatter={(value) => formatMetric(Number(value), props.metric, props.currency)}
        cursor={{ fill: theme.grid, fillOpacity: 0.4 }}
        contentStyle={{
          background: theme.surface,
          border: `1px solid ${theme.grid}`,
          borderRadius: 8,
        }}
        labelStyle={{ color: theme.text, fontWeight: 600 }}
        itemStyle={{ color: theme.text }}
      />
    ),
    legend: (
      <Legend
        iconType="square"
        formatter={(name) => <span style={{ color: theme.text }}>{name}</span>}
      />
    ),
  };
}

/** The same data as the chart, for screen readers and anyone who prefers numbers. */
function DataTable({
  caption,
  firstColumn,
  rows,
  metric,
  currency,
}: BaseProps & { caption: string; firstColumn: string; rows: TableRow[] }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium text-emerald-700 dark:text-emerald-400">
        View as table
      </summary>
      <div className="mt-2 max-h-72 overflow-auto">
        <table className="w-full text-left">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-zinc-200 dark:border-zinc-700">
              <th scope="col" className="py-1 pr-4 font-medium">
                {firstColumn}
              </th>
              <th scope="col" className="py-1 pr-4 text-right font-medium">
                Saved
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Spent
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-zinc-100 dark:border-zinc-800">
                <th scope="row" className="py-1 pr-4 font-normal">
                  {row.label}
                </th>
                <td className="py-1 pr-4 text-right tabular-nums">
                  {formatMetric(row.saved, metric, currency)}
                </td>
                <td className="py-1 text-right tabular-nums">
                  {formatMetric(row.spent, metric, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Spent and saved for each tag, as horizontal bars. */
export function TagChart({ rows, metric, currency }: BaseProps & { rows: TagRow[] }) {
  const theme = useChartTheme();
  const animate = !usePrefersReducedMotion();
  const titleId = useId();
  const parts = sharedChartParts(theme, { metric, currency });
  const height = Math.max(200, rows.length * 60 + 72);

  return (
    <figure aria-labelledby={titleId} className="space-y-3">
      <figcaption id={titleId} className="text-lg font-semibold">
        Spent and saved by tag
      </figcaption>
      <div
        role="img"
        aria-label={`Bar chart of ${metricName(metric)} spent and saved across ${rows.length} ${
          rows.length === 1 ? "tag" : "tags"
        }, in ${currency}. The same data is in the table below.`}
        style={{ height }}
      >
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height }}>
          <BarChart
            data={rows}
            layout="vertical"
            barGap={2}
            margin={{ top: 4, right: 24, bottom: 4, left: 8 }}
            accessibilityLayer={false}
          >
            <CartesianGrid horizontal={false} stroke={theme.grid} />
            <XAxis
              type="number"
              tick={parts.tick}
              stroke={theme.grid}
              tickFormatter={(v) => formatTick(Number(v), { metric, currency })}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={112}
              tick={parts.tick}
              stroke={theme.grid}
              tickLine={false}
            />
            {parts.tooltip}
            {parts.legend}
            <Bar isAnimationActive={animate} dataKey="saved" name="Saved" fill={theme.saved} radius={[0, 4, 4, 0]} barSize={14} />
            <Bar isAnimationActive={animate} dataKey="spent" name="Spent" fill={theme.spent} radius={[0, 4, 4, 0]} barSize={14} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        caption="Spent and saved by tag"
        firstColumn="Tag"
        rows={rows.map((r) => ({ label: r.name, saved: r.saved, spent: r.spent }))}
        metric={metric}
        currency={currency}
      />
    </figure>
  );
}

/** Spent and saved per day or month, as columns. */
export function TimeChart({ rows, metric, currency }: BaseProps & { rows: TimeRow[] }) {
  const theme = useChartTheme();
  const animate = !usePrefersReducedMotion();
  const titleId = useId();
  const parts = sharedChartParts(theme, { metric, currency });

  return (
    <figure aria-labelledby={titleId} className="space-y-3">
      <figcaption id={titleId} className="text-lg font-semibold">
        Spent and saved over time
      </figcaption>
      <div
        role="img"
        aria-label={`Column chart of ${metricName(metric)} spent and saved over ${rows.length} ${
          rows.length === 1 ? "period" : "periods"
        }, in ${currency}. The same data is in the table below.`}
        style={{ height: 300 }}
      >
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 300 }}>
          <BarChart
            data={rows}
            barGap={2}
            margin={{ top: 8, right: 8, bottom: 4, left: 0 }}
            accessibilityLayer={false}
          >
            <CartesianGrid vertical={false} stroke={theme.grid} />
            <XAxis
              dataKey="label"
              tick={parts.tick}
              stroke={theme.grid}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis
              width={56}
              tick={parts.tick}
              stroke={theme.grid}
              tickLine={false}
              tickFormatter={(v) => formatTick(Number(v), { metric, currency })}
            />
            {parts.tooltip}
            {parts.legend}
            <Bar isAnimationActive={animate} dataKey="saved" name="Saved" fill={theme.saved} radius={[4, 4, 0, 0]} maxBarSize={14} />
            <Bar isAnimationActive={animate} dataKey="spent" name="Spent" fill={theme.spent} radius={[4, 4, 0, 0]} maxBarSize={14} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        caption="Spent and saved over time"
        firstColumn="Date"
        rows={rows.map((r) => ({ label: r.label, saved: r.saved, spent: r.spent }))}
        metric={metric}
        currency={currency}
      />
    </figure>
  );
}

/** A running total of what was saved, as a line. */
export function SavedChart({ rows, metric, currency }: BaseProps & { rows: SavedRow[] }) {
  const theme = useChartTheme();
  const animate = !usePrefersReducedMotion();
  const titleId = useId();
  const parts = sharedChartParts(theme, { metric, currency });
  const title = metric === "money" ? "Money saved so far" : "Life-hours reclaimed so far";

  return (
    <figure aria-labelledby={titleId} className="space-y-3">
      <figcaption id={titleId} className="text-lg font-semibold">
        {title}
      </figcaption>
      <div
        role="img"
        aria-label={`Line chart of ${metricName(metric)} saved so far over ${rows.length} ${
          rows.length === 1 ? "period" : "periods"
        }, in ${currency}. The same data is in the table below.`}
        style={{ height: 300 }}
      >
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 300 }}>
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 4, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke={theme.grid} />
            <XAxis
              dataKey="label"
              tick={parts.tick}
              stroke={theme.grid}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis
              width={56}
              tick={parts.tick}
              stroke={theme.grid}
              tickLine={false}
              tickFormatter={(v) => formatTick(Number(v), { metric, currency })}
            />
            {parts.tooltip}
            <Line
              isAnimationActive={animate}
              type="monotone"
              dataKey="saved"
              name="Saved so far"
              stroke={theme.saved}
              strokeWidth={2}
              dot={rows.length < 15}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-emerald-700 dark:text-emerald-400">
          View as table
        </summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full text-left">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-700">
                <th scope="col" className="py-1 pr-4 font-medium">
                  Date
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  Saved so far
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-b border-zinc-100 dark:border-zinc-800">
                  <th scope="row" className="py-1 pr-4 font-normal">
                    {row.label}
                  </th>
                  <td className="py-1 text-right tabular-nums">
                    {formatMetric(row.saved, metric, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
