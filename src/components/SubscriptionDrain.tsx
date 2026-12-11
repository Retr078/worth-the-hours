import { formatMoney } from "@/lib/money";
import { formatWorkdays, subscriptionDrain } from "@/lib/subscriptions";
import type { Settings } from "@/lib/types";
import { cardClass } from "./ui";

const hintClass = "text-sm text-zinc-600 dark:text-zinc-400";

/** What subscriptions cost in workdays a year. Entered with the bills. */
export function SubscriptionDrain({ settings }: { settings: Settings }) {
  const currency = settings.activeCurrency;
  const { items, totalAnnualMinor, totalWorkdays, shareOfYear } = subscriptionDrain(
    settings,
    currency,
  );
  if (items.length === 0) return null;
  const money = (minor: number) => formatMoney(minor, currency);
  const share = (of: number) => (of > 0 && of < 0.001 ? "less than 0.1%" : `${(of * 100).toFixed(1)}%`);

  return (
    <section aria-labelledby="drain-heading" className={`${cardClass} space-y-3`}>
      <h2 id="drain-heading" className="text-lg font-semibold">
        Subscription drain ({currency})
      </h2>
      <p className={hintClass}>
        {totalWorkdays === null
          ? "Add your pay details above to see how many workdays these cost."
          : "How many days of work each one takes to pay for, at your true net rate."}
      </p>
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-baseline gap-x-3 py-2">
            <span className="mr-auto break-words font-medium">{item.name}</span>
            {item.workdays !== null && (
              <span className="font-semibold">{formatWorkdays(item.workdays)}</span>
            )}
            <span className={hintClass}>{money(item.annualMinor)} a year</span>
          </li>
        ))}
      </ul>
      <p className="font-semibold">
        {totalWorkdays === null || shareOfYear === null
          ? `Together: ${money(totalAnnualMinor)} a year.`
          : `Together: ${formatWorkdays(totalWorkdays)} (${money(totalAnnualMinor)}), ` +
            `${share(shareOfYear)} of your working year.`}
      </p>
    </section>
  );
}
