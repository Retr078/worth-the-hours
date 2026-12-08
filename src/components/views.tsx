"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { useAppData } from "./AppDataProvider";
import { BackupPanel } from "./BackupPanel";
import { BillsPanel } from "./BillsPanel";
import { beforeBills, billsFor } from "@/lib/bills";
import { DecisionForm } from "./DecisionForm";
import { FollowUpCard } from "./FollowUpCard";
import { dueFollowUps } from "@/lib/followup";
import { timeZoneFor } from "@/lib/settings";
import { HistoryList } from "./HistoryList";
import { SettingsForm } from "./SettingsForm";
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
function DueFollowUps() {
  const { settings, decisions, answerFollowUp } = useAppData();
  // Fixed when the page opens: follow-ups are counted in whole days, so it need not tick.
  const [now] = useState(() => new Date());
  const timeZone = timeZoneFor(settings);
  const due = useMemo(() => dueFollowUps(decisions, now, timeZone), [decisions, now, timeZone]);
  return <FollowUpCard due={due} onAnswer={answerFollowUp} />;
}

export function DecideView() {
  const { settings, tags, recordDecision, addTag, setActiveCurrency } = useAppData();
  return (
    <Page title="Is it worth the hours?">
      {settings?.profile && (
        <p className="text-zinc-600 dark:text-zinc-400">Hi, {settings.profile.name}.</p>
      )}
      <DueFollowUps />
      {settings && billsFor(settings, settings.activeCurrency).length === 0 && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          <Link href="/settings" className="font-semibold underline">
            Add your monthly bills
          </Link>{" "}
          to see what purchases cost from the money you have left.
        </p>
      )}
      <DecisionForm
        settings={settings}
        tags={tags}
        onRecord={recordDecision}
        onAddTag={addTag}
        onChangeCurrency={setActiveCurrency}
      />
    </Page>
  );
}

export function HistoryView() {
  const { decisions, tags, settings, deleteDecision, updateDecision } = useAppData();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = (id: string) => {
    const result = deleteDecision(id);
    setDeleteError(result.ok ? null : result.error);
    return result;
  };

  return (
    <Page title="History">
      <LiveMessage kind="error">{deleteError}</LiveMessage>
      <HistoryList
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
  const { decisions, tags, settings } = useAppData();
  return (
    <Page title="Analytics">
      <AnalyticsPanel
        decisions={decisions}
        tags={tags}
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
    saveSettings,
    saveBill,
    removeBill,
    resolveBeforeBills,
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
      <TagsPanel
        tags={tags}
        uses={decisions.reduce(
          (counts, d) => counts.set(d.tagId, (counts.get(d.tagId) ?? 0) + 1),
          new Map<string, number>(),
        )}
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
  const { settings, decisions, saveSettings, exportBackup, importBackup } = useAppData();
  const [restores, setRestores] = useState(0);
  return (
    <Page title="Welcome to Time-Cost">
      <p>
        Time-Cost shows what a purchase costs in hours of your work. To start, tell us your
        name, where you are, and what you earn. Enter an hourly rate, or your monthly income
        and we will work out the hourly rate for you.
      </p>
      <SettingsForm
        key={restores}
        settings={settings}
        onSave={saveSettings}
        variant="onboarding"
      />
      {/* Someone who cleared their browser lands here, so restoring must be possible. */}
      <BackupPanel
        // Older data can reach this screen, so let it be saved before it is replaced.
        onExport={decisions.length > 0 ? exportBackup : undefined}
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
