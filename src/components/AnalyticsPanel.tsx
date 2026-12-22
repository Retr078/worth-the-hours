"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { filterByRange } from "@/lib/analytics";
import { browserTimeZone, dayKey, dayPartsOf } from "@/lib/calendar";
import { CURRENCIES, type Currency } from "@/lib/currency";
import { formatHours } from "@/lib/hours";
import {
  highlights,
  summaryFor,
  tagChartRows,
  timeChartRows,
  timeSeries,
  cumulativeSavedRows,
  statusCounts,
  type Metric,
} from "@/lib/insights";
import { formatMoney } from "@/lib/money";
import { monthsWithData, periodRange, yearsWithData, type Period } from "@/lib/period";
import type { Decision, Tag, WaitingItem } from "@/lib/types";
import { regretStats } from "@/lib/regret";
import { SavedChart, TagChart, TimeChart } from "./charts";
import { TriggerInsights } from "./TriggerInsights";
import { LiveMessage } from "./LiveMessage";
import { cardClass, fieldClass, labelClass } from "./ui";

type Kind = "last7" | "last30" | "month" | "year" | "all" | "custom";

const KIND_LABELS: [Kind, string][] = [
  ["last7", "Last 7 days"],
  ["last30", "Last 30 days"],
  ["month", "Month"],
  ["year", "Year"],
  ["all", "All time"],
  ["custom", "Custom range"],
];

const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });

const monthValue = (m: { year: number; month: number }) => `${m.year}-${m.month}`;

interface Props {
  decisions: Decision[];
  tags: Tag[];
  /** Items still waiting on a decision. They count as neither spent nor saved. */
  waiting?: WaitingItem[];
  /** The currency the user last logged in; used until they pick another. */
  defaultCurrency: Currency;
  /** The zone days are counted in. Defaults to this browser's. */
  timeZone?: string;
  /** Injectable for tests. Defaults to the current time. */
  now?: Date;
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

function StatCard({
  name,
  swatch,
  children,
}: {
  name: string;
  swatch?: string;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={name} className={`${cardClass} space-y-1`}>
      <p className="flex items-center gap-2 text-sm font-medium text-zinc-600 dark:text-zinc-400">
        {swatch && <span aria-hidden="true" className={`size-2.5 rounded-sm ${swatch}`} />}
        {name}
      </p>
      {children}
    </div>
  );
}

const percent = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;

function Regrets({ decisions, tags }: { decisions: Decision[]; tags: Tag[] }) {
  const { regretted, answered, byTag } = regretStats(decisions, tags);
  return (
    <section aria-labelledby="regrets-heading" className="space-y-3">
      <h2 id="regrets-heading" className="text-lg font-semibold">
        Regrets
      </h2>
      <div className={`${cardClass} space-y-3`}>
        {answered === 0 ? (
          <p>No answers yet for this period. A week after a purchase, Decide asks if it was worth it.</p>
        ) : (
          <>
            <p className="text-2xl font-bold">{percent(regretted, answered)}</p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {`You regret ${regretted} of ${plural(answered, "purchase", "purchases")} you looked back on.`}
            </p>
            <ul aria-label="Regret by tag" className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {byTag.map((tag) => (
                <li key={tag.tagId} className="flex justify-between gap-3 py-2">
                  <span className="break-words font-medium">{tag.name}</span>
                  <span className="shrink-0">
                    {`${percent(tag.regretted, tag.answered)} (${tag.regretted} of ${tag.answered})`}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

export function AnalyticsPanel({ decisions, tags, waiting = [], defaultCurrency, timeZone, now }: Props) {
  const metricGroup = useId();
  const zone = timeZone ?? browserTimeZone();
  const [clock, setClock] = useState(() => new Date());
  const today = now ?? clock;

  // A tab left open overnight would keep yesterday as "today". When the user
  // comes back, move on if the calendar day has changed.
  useEffect(() => {
    if (now) return;
    const refresh = () =>
      setClock((previous) => {
        const next = new Date();
        return dayKey(dayPartsOf(next, zone)) === dayKey(dayPartsOf(previous, zone))
          ? previous
          : next;
      });
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [now, zone]);

  const [kind, setKind] = useState<Kind>("last30");
  const todayParts = dayPartsOf(today, zone);
  const months = monthsWithData(decisions, zone);
  const monthOptions = months.length
    ? months
    : [{ year: todayParts.year, month: todayParts.month }];
  const years = yearsWithData(decisions, zone);
  const yearOptions = years.length ? years : [todayParts.year];
  const [chosenMonth, setMonth] = useState(() => monthValue(monthOptions[0]));
  const [chosenYear, setYear] = useState(() => String(yearOptions[0]));
  // If the chosen month or year no longer has data, fall back to the newest.
  const month = monthOptions.some((m) => monthValue(m) === chosenMonth)
    ? chosenMonth
    : monthValue(monthOptions[0]);
  const year = yearOptions.some((y) => String(y) === chosenYear)
    ? chosenYear
    : String(yearOptions[0]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [metric, setMetric] = useState<Metric>("money");

  const withData = new Set(decisions.map((d) => d.currency));
  const [currency, setCurrency] = useState<Currency>(
    () =>
      (withData.has(defaultCurrency)
        ? defaultCurrency
        : CURRENCIES.find((c) => withData.has(c))) ?? defaultCurrency,
  );
  const currencyOptions = CURRENCIES.filter((c) => withData.has(c) || c === defaultCurrency);

  const period: Period = (() => {
    switch (kind) {
      case "last7":
        return { kind: "last", days: 7 };
      case "last30":
        return { kind: "last", days: 30 };
      case "month": {
        const [y, m] = month.split("-").map(Number);
        return { kind: "month", year: y, month: m };
      }
      case "year":
        return { kind: "year", year: Number(year) };
      case "all":
        return { kind: "all" };
      case "custom":
        return { kind: "custom", from, to };
    }
  })();

  const range = periodRange(period, today, decisions, zone);
  const waitingForDates = kind === "custom" && (!from || !to);
  const inRange = range.ok ? filterByRange(decisions, range.value) : [];
  const scoped = inRange.filter((d) => d.currency === currency);

  const rangeError = !range.ok && !waitingForDates ? range.error : null;
  /** aria attributes that tie the date inputs to the range error. */
  const dateField = rangeError
    ? ({ "aria-invalid": true, "aria-describedby": "range-error" } as const)
    : {};
  const resultCount = scoped.length;

  const filters = (
    <section aria-label="Filters" className={`${cardClass} grid gap-4 sm:grid-cols-2`}>
      <div>
        <label htmlFor="period" className={labelClass}>
          Period
        </label>
        <select
          id="period"
          className={fieldClass}
          value={kind}
          onChange={(e) => setKind(e.target.value as Kind)}
        >
          {KIND_LABELS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="analytics-currency" className={labelClass}>
          Currency
        </label>
        <select
          id="analytics-currency"
          className={fieldClass}
          value={currency}
          onChange={(e) => setCurrency(e.target.value as Currency)}
        >
          {currencyOptions.map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </select>
      </div>

      {kind === "month" && (
        <div>
          <label htmlFor="month" className={labelClass}>
            Month
          </label>
          <select
            id="month"
            className={fieldClass}
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          >
            {monthOptions.map((m) => (
              <option key={monthValue(m)} value={monthValue(m)}>
                {monthFormat.format(new Date(m.year, m.month, 1))}
              </option>
            ))}
          </select>
        </div>
      )}

      {kind === "year" && (
        <div>
          <label htmlFor="year" className={labelClass}>
            Year
          </label>
          <select
            id="year"
            className={fieldClass}
            value={year}
            onChange={(e) => setYear(e.target.value)}
          >
            {yearOptions.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>
      )}

      {kind === "custom" && (
        <>
          <div>
            <label htmlFor="from" className={labelClass}>
              From
            </label>
            <input
              id="from"
              type="date"
              className={fieldClass}
              value={from}
              {...dateField}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="to" className={labelClass}>
              To
            </label>
            <input
              id="to"
              type="date"
              className={fieldClass}
              value={to}
              {...dateField}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        </>
      )}

      <LiveMessage kind="error" id="range-error" className="sm:col-span-2">
        {rangeError}
      </LiveMessage>
      <p role="status" className="sr-only">
        {range.ok
          ? `Showing ${resultCount} ${currency} ${resultCount === 1 ? "decision" : "decisions"}.`
          : ""}
      </p>
    </section>
  );

  if (!range.ok) {
    return (
      <div className="space-y-5">
        {filters}
        {waitingForDates && (
          <p className={cardClass}>Choose a start and an end date to see your analytics.</p>
        )}
        <TriggerInsights decisions={decisions} timeZone={zone} />
      </div>
    );
  }

  const status = statusCounts(scoped, waiting, currency);
  const statusSection = (
    <section aria-labelledby="status-heading" className="space-y-3">
        <h2 id="status-heading" className="text-lg font-semibold">
          Status
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {(
            [
              ["Bought", status.bought],
              ["Skipped", status.skipped],
              ["Waiting", status.waiting],
            ] as const
          ).map(([name, count]) => (
            <div key={name} className={cardClass}>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{name}</p>
              <p className="text-2xl font-bold">{count}</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Bought and skipped follow the period. Waiting is what is still waiting now.
        </p>
      </section>
  );

  if (scoped.length === 0) {
    return (
      <div className="space-y-5">
        {filters}
        {statusSection}
        <TriggerInsights decisions={decisions} timeZone={zone} />
        <div className={`${cardClass} space-y-2`}>
          <p>No {currency} decisions in this period.</p>
          <Link
            href="/"
            className="font-semibold text-emerald-700 underline dark:text-emerald-400"
          >
            Log a decision
          </Link>
        </div>
      </div>
    );
  }

  const summary = summaryFor(scoped, currency);
  const facts = highlights(scoped, tags, currency);
  const buckets = timeSeries(scoped, range.value, currency, zone);
  const timeRows = timeChartRows(buckets, metric, currency);
  const savedRows = cumulativeSavedRows(buckets, metric, currency);
  const tagRows = tagChartRows(scoped, tags, metric, currency);

  return (
    <div className="space-y-8">
      {filters}

      <section aria-labelledby="summary-heading" className="space-y-3">
        <h2 id="summary-heading" className="text-lg font-semibold">
          Summary
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <StatCard name="Spent" swatch="bg-[#f47230] dark:bg-[#e76624]">
            <p className="text-2xl font-bold">{formatMoney(summary.spentMinor, currency)}</p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {formatHours(summary.spentHours)} of work · {plural(summary.buyCount, "purchase", "purchases")}
            </p>
          </StatCard>
          <StatCard name="Saved" swatch="bg-[#257de0] dark:bg-[#338ced]">
            <p className="text-2xl font-bold">{formatMoney(summary.savedMinor, currency)}</p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {formatHours(summary.savedHours)} of work · {summary.skipCount} skipped
            </p>
          </StatCard>
        </div>
      </section>

      {statusSection}

      <section aria-labelledby="highlights-heading" className="space-y-3">
        <h2 id="highlights-heading" className="text-lg font-semibold">
          Highlights
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {facts.biggestSkip && (
            <StatCard name="Biggest skip">
              <p className="font-semibold">{facts.biggestSkip.title}</p>
              <p className="text-2xl font-bold">
                {formatMoney(facts.biggestSkip.priceMinor, currency)}
              </p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {formatHours(facts.biggestSkip.hoursCost)} of work saved
              </p>
            </StatCard>
          )}
          {facts.biggestBuy && (
            <StatCard name="Biggest buy">
              <p className="font-semibold">{facts.biggestBuy.title}</p>
              <p className="text-2xl font-bold">
                {formatMoney(facts.biggestBuy.priceMinor, currency)}
              </p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {formatHours(facts.biggestBuy.hoursCost)} of work
              </p>
            </StatCard>
          )}
          {facts.topTag && (
            <StatCard name="Top spending tag">
              <p className="font-semibold">{facts.topTag.name}</p>
              <p className="text-2xl font-bold">{formatMoney(facts.topTag.spentMinor, currency)}</p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {formatHours(facts.topTag.spentHours)} of work
              </p>
            </StatCard>
          )}
          {facts.skipShare !== null && (
            <StatCard name="Skip rate">
              <p className="text-2xl font-bold">{Math.round(facts.skipShare * 100)}%</p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                of the money you considered was skipped
              </p>
            </StatCard>
          )}
          {facts.longestSkipStreak >= 2 && (
            <StatCard name="Skip streak">
              <p className="text-2xl font-bold">{facts.longestSkipStreak}</p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">skips in a row</p>
            </StatCard>
          )}
        </div>
      </section>

      <Regrets decisions={scoped} tags={tags} />

      <section aria-labelledby="charts-heading" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="charts-heading" className="text-lg font-semibold">
            Charts
          </h2>
          <fieldset className="flex items-center gap-4">
            <legend className="sr-only">Show charts as</legend>
            {(["money", "hours"] as const).map((value) => (
              <label key={value} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={metricGroup}
                  checked={metric === value}
                  onChange={() => setMetric(value)}
                />
                {value === "money" ? "Money" : "Hours"}
              </label>
            ))}
          </fieldset>
        </div>
        <div className={cardClass}>
          <TagChart rows={tagRows} metric={metric} currency={currency} />
        </div>
        <div className={cardClass}>
          <TimeChart rows={timeRows} metric={metric} currency={currency} />
        </div>
        <div className={cardClass}>
          <SavedChart rows={savedRows} metric={metric} currency={currency} />
        </div>
      </section>

      <TriggerInsights decisions={decisions} timeZone={zone} />
    </div>
  );
}
