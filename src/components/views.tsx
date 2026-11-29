"use client";

import { useState, type ReactNode } from "react";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { useAppData } from "./AppDataProvider";
import { DecisionForm } from "./DecisionForm";
import { HistoryList } from "./HistoryList";
import { SettingsForm } from "./SettingsForm";
import { errorClass } from "./ui";

function Page({ title, children }: { title: string; children: ReactNode }) {
  const { status, loadError } = useAppData();
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {status === "loading" ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          {loadError && (
            <p role="alert" className={errorClass}>
              {loadError}
            </p>
          )}
          {children}
        </>
      )}
    </div>
  );
}

export function DecideView() {
  const { settings, tags, recordDecision, addTag, setActiveCurrency } = useAppData();
  return (
    <Page title="Is it worth the hours?">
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
  const { decisions, tags, deleteDecision } = useAppData();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = (id: string) => {
    const result = deleteDecision(id);
    setDeleteError(result.ok ? null : result.error);
  };

  return (
    <Page title="History">
      {deleteError && (
        <p role="alert" className={errorClass}>
          {deleteError}
        </p>
      )}
      <HistoryList decisions={decisions} tags={tags} onDelete={handleDelete} />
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
      />
    </Page>
  );
}

export function SettingsView() {
  const { settings, saveSettings } = useAppData();
  return (
    <Page title="Settings">
      <SettingsForm settings={settings} onSave={saveSettings} />
    </Page>
  );
}
