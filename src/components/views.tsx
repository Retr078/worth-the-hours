"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { useAppData } from "./AppDataProvider";
import { BackupPanel } from "./BackupPanel";
import { BillsPanel } from "./BillsPanel";
import { PayPanel } from "./PayPanel";
import { RateBasisPanel } from "./RateBasisPanel";
import { beforeBills, billsFor } from "@/lib/bills";
import { DecisionForm } from "./DecisionForm";
import { FollowUpCard } from "./FollowUpCard";
import { dueFollowUps } from "@/lib/followup";
import { dueWaiting } from "@/lib/waiting";
import { filterByRange, lastDaysRange } from "@/lib/analytics";
import { highlights, summaryFor } from "@/lib/insights";
import type { Settings } from "@/lib/types";
import { WaitingPanel } from "./WaitingPanel";
import { timeZoneFor } from "@/lib/settings";
import { GoalPanel } from "./GoalPanel";
import { GoalProgress } from "./GoalProgress";
import { delayLookup } from "@/lib/goal";
import { FIRST_GOAL_ID } from "@/lib/schemas";
import { HistoryList } from "./HistoryList";
import { RecoveryPanel } from "./RecoveryPanel";
import { SettingsForm } from "./SettingsForm";
import { SkipRateCard, SpentSavedCards, TopTagCard } from "./StatCards";
import { SubscriptionDrain } from "./SubscriptionDrain";
import { ThemePicker } from "./ThemePicker";
import { TagsPanel } from "./TagsPanel";
import { LiveMessage } from "./LiveMessage";

function Page({ title, children }: { title: string; children: ReactNode }) {
  const { status, loadError } = useAppData();
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <LiveMessage kind="error">{status === "ready" ? loadError : null}</LiveMessage>
      <div role="status">{status === "loading" ? "Loading…" : null}</div>
      {status === "ready" && children}
    </div>
  );
}

/**
 * Kept apart from DecideView because it reads the clock. Page only renders its
 * children once data has loaded in the browser, so this never runs while the
 * page is prerendered, where the current time would be baked into the HTML.
 */
function Prompts() {
  const {
    settings,
    decisions,
    waiting,
    answerFollowUp,
    snoozeFollowUp,
    decideWaiting,
    postponeWaiting,
    removeWaiting,
  } = useAppData();
  // Moves on while the page is open, so a timer that ends is noticed without a reload.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const timeZone = timeZoneFor(settings);
  const delayFor = useMemo(() => delayLookup(settings, decisions), [settings, decisions]);
  const parkedDue = useMemo(() => dueWaiting(waiting, now, timeZone), [waiting, now, timeZone]);
  const followUps = useMemo(
    () => dueFollowUps(decisions, now, timeZone),
    [decisions, now, timeZone],
  );
  return (
    <>
      <WaitingPanel
        delayNote={(item) => {
          const found = delayFor(item.currency, item.priceMinor);
          return found && `Buying it delays ${found.goal} by ${found.delay}.`;
        }}
        items={waiting}
        due={parkedDue}
        settings={settings}
        now={now}
        timeZone={timeZone}
        onDecide={decideWaiting}
        onPostpone={postponeWaiting}
        onRemove={removeWaiting}
      />
      {/* One question at a time. The card stays mounted so it can still announce. */}
      <FollowUpCard
        due={parkedDue.length > 0 ? [] : followUps}
        onAnswer={answerFollowUp}
        onLater={snoozeFollowUp}
      />
    </>
  );
}

/** The basics at a glance. Reads the clock, so like Prompts it only renders once data has loaded. */
function ThisWeek() {
  const { settings, decisions, tags } = useAppData();
  const currency = settings?.activeCurrency ?? "USD";
  // Read on every render, so a purchase logged after midnight still counts.
  const week = filterByRange(decisions, lastDaysRange(new Date(), 7, timeZoneFor(settings)));
  const facts = highlights(week, tags, currency);
  return (
    <section aria-labelledby="week-heading" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="week-heading" className="text-lg font-semibold">
          Last 7 days
        </h2>
        <Link
          href="/analytics"
          className="py-1 text-sm font-semibold text-emerald-700 underline dark:text-emerald-400"
        >
          See all analytics
        </Link>
      </div>
      <SpentSavedCards summary={summaryFor(week, currency)} currency={currency} />
      <div className="grid gap-3 empty:hidden sm:grid-cols-2">
        <TopTagCard tag={facts.topTag} currency={currency} />
        <SkipRateCard share={facts.skipShare} />
      </div>
    </section>
  );
}

/** One optional step at a time: bills first, then pay details. */
function SetupPrompt({ settings }: { settings: Settings }) {
  const currency = settings.activeCurrency;
  const step =
    billsFor(settings, currency).length === 0
      ? { link: "Add your monthly bills", why: "to see what purchases cost from the money you have left." }
      : !settings.pay?.[currency]
        ? { link: "Add your pay details", why: "to see what an hour of your life really earns." }
        : null;
  if (!step) return null;
  return (
    <p className="text-sm text-zinc-600 dark:text-zinc-400">
      <Link href="/settings" className="font-semibold underline">
        {step.link}
      </Link>{" "}
      {step.why}
    </p>
  );
}

export function DecideView() {
  const { settings, decisions, tags, recordDecision, parkItem, addTag, setActiveCurrency } = useAppData();
  return (
    <Page title="Is it worth the hours?">
      {settings?.profile && (
        <p className="text-zinc-600 dark:text-zinc-400">Hi, {settings.profile.name}.</p>
      )}
      <DecisionForm
        settings={settings}
        tags={tags}
        decisions={decisions}
        onRecord={recordDecision}
        onWait={parkItem}
        onAddTag={addTag}
        onChangeCurrency={setActiveCurrency}
      />
      <Prompts />
      <ThisWeek />
      <GoalProgress settings={settings} decisions={decisions} />
      {settings && <SetupPrompt settings={settings} />}
    </Page>
  );
}

export function HistoryView() {
  const { decisions, tags, settings, deleteDecision, updateDecision } = useAppData();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const delayFor = useMemo(() => delayLookup(settings, decisions), [settings, decisions]);

  const handleDelete = (id: string) => {
    const result = deleteDecision(id);
    setDeleteError(result.ok ? null : result.error);
    return result;
  };

  return (
    <Page title="History">
      <LiveMessage kind="error">{deleteError}</LiveMessage>
      <HistoryList
        delayNote={(d) => {
          // A skip counted toward the goal of its day; a buy weighs on today's.
          const goalId = d.outcome === "skip" ? (d.goalId ?? FIRST_GOAL_ID) : undefined;
          const found = delayFor(d.currency, d.priceMinor, goalId);
          return found && `${found.delay} of saving for ${found.goal}`;
        }}
        decisions={decisions}
        tags={tags}
        onDelete={handleDelete}
        onUpdate={updateDecision}
        timeZone={timeZoneFor(settings)}
      />
    </Page>
  );
}

export function AnalyticsView() {
  const { decisions, tags, settings, waiting } = useAppData();
  return (
    <Page title="Analytics">
      <AnalyticsPanel
        decisions={decisions}
        tags={tags}
        waiting={waiting}
        defaultCurrency={settings?.activeCurrency ?? "USD"}
        timeZone={timeZoneFor(settings)}
      />
    </Page>
  );
}

export function SettingsView() {
  const {
    settings,
    decisions,
    waiting,
    saveSettings,
    savePayDetails,
    removePayDetails,
    setRateBasis,
    saveBill,
    removeBill,
    resolveBeforeBills,
    saveGoal,
    selectGoal,
    removeGoal,
    tags,
    renameTag,
    deleteTag,
    exportBackup,
    importBackup,
  } = useAppData();
  // The form copies settings when it mounts, so a restore has to remount it.
  const [restores, setRestores] = useState(0);
  return (
    <Page title="Settings">
      <SettingsForm key={restores} settings={settings} onSave={saveSettings} />
      <ThemePicker />
      {settings && (
        <PayPanel
          key={`pay-${settings.activeCurrency}-${restores}`}
          settings={settings}
          onSave={savePayDetails}
          onRemove={removePayDetails}
        />
      )}
      {settings && (
        <BillsPanel
          key={`${settings.activeCurrency}-${restores}`}
          settings={settings}
          unadjusted={beforeBills(decisions, settings.activeCurrency).length}
          onSave={saveBill}
          onRemove={removeBill}
          onResolve={resolveBeforeBills}
        />
      )}
      {settings && <SubscriptionDrain settings={settings} />}
      {settings && (
        <RateBasisPanel
          key={`basis-${settings.activeCurrency}`}
          settings={settings}
          onChoose={setRateBasis}
        />
      )}
      {settings && (
        <GoalPanel
          key={`goal-${settings.activeCurrency}-${restores}`}
          settings={settings}
          onSave={saveGoal}
          onSelect={selectGoal}
          onRemove={removeGoal}
        />
      )}
      <TagsPanel
        tags={tags}
        uses={[...decisions, ...waiting].reduce(
          (counts, d) => counts.set(d.tagId, (counts.get(d.tagId) ?? 0) + 1),
          new Map<string, number>(),
        )}
        parked={new Set(waiting.map((w) => w.tagId))}
        onRename={renameTag}
        onDelete={deleteTag}
      />
      <BackupPanel
        onExport={exportBackup}
        onImport={(data) => {
          const result = importBackup(data);
          if (result.ok) setRestores((n) => n + 1);
          return result;
        }}
      />
    </Page>
  );
}

/** First-use setup: name, time zone and pay, from which the hourly rate is worked out. */
export function OnboardingView({ onRestored }: { onRestored?: () => void }) {
  const { settings, settingsUnreadable, decisions, waiting, saveSettings, exportBackup, importBackup } =
    useAppData();
  const [restores, setRestores] = useState(0);
  return (
    <Page title="Welcome to Time-Cost">
      <p>
        Time-Cost shows what a purchase costs in hours of your work. To start, tell us your
        name, where you are, and what you earn. Enter an hourly rate, or your monthly income
        and we will work out the hourly rate for you.
      </p>
      {settingsUnreadable ? (
        <RecoveryPanel />
      ) : (
        <SettingsForm
          key={restores}
          settings={settings}
          onSave={saveSettings}
          variant="onboarding"
        />
      )}
      {/* Someone who cleared their browser lands here, so restoring must be possible. */}
      <BackupPanel
        // Older data can reach this screen, so let it be saved before it is replaced.
        // A normal save file cannot be made from unreadable settings; the panel above covers that.
        onExport={!settingsUnreadable && decisions.length + waiting.length > 0 ? exportBackup : undefined}
        onImport={(data) => {
          const result = importBackup(data);
          if (result.ok) {
            setRestores((n) => n + 1);
            onRestored?.();
          }
          return result;
        }}
      />
    </Page>
  );
}
