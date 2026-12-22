"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { MAX_BACKUP_CHARS, parseBackup, type Backup, type BackupData } from "@/lib/backup";
import type { Result } from "@/lib/result";
import { LiveMessage } from "./LiveMessage";
import { cardClass, labelClass, primaryButton, secondaryButton } from "./ui";

interface Props {
  /** Returns the save file text. Left out when there is nothing to save yet. */
  onExport?: () => Result<string>;
  onImport: (data: BackupData) => Result<void>;
}

type Message = { id: number; kind: "error" | "status"; text: string };

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** Download everything as a file, or restore it from one. */
export function BackupPanel({ onExport, onImport }: Props) {
  const [pending, setPending] = useState<Backup | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const messageCount = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // Focus goes to the safe choice, which also reads out the warning.
  useEffect(() => {
    if (pending) cancelRef.current?.focus();
  }, [pending]);

  const show = (kind: Message["kind"], text: string) => {
    messageCount.current += 1;
    setMessage({ id: messageCount.current, kind, text });
  };

  const handleExport = () => {
    const result = onExport?.();
    if (!result) return;
    if (!result.ok) return show("error", result.error);
    download(result.value, `time-cost-${new Date().toISOString().slice(0, 10)}.json`);
    show("status", "Save file downloaded. Keep it somewhere safe.");
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setPending(null);
    setMessage(null);
    try {
      // Checked before reading, so a huge file is never loaded into memory.
      const parsed = parseBackup(
        file.size > MAX_BACKUP_CHARS ? "" : await readText(file),
      );
      if (parsed.ok) setPending(parsed.value);
      else show("error", parsed.error);
    } catch {
      show("error", "That file could not be read.");
    }
    // Lets the same file be chosen again.
    input.value = "";
  };

  const close = () => {
    setPending(null);
    inputRef.current?.focus();
  };

  const confirm = (backup: Backup) => {
    const result = onImport(backup);
    close();
    if (result.ok) show("status", "Your save file was restored.");
    else show("error", result.error);
  };

  return (
    <section aria-labelledby="backup-heading" className={`${cardClass} space-y-4`}>
      <h2 id="backup-heading" className="text-lg font-semibold">
        Save file
      </h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Your data lives only in this browser. Clearing your browsing data deletes it, so keep
        a save file to restore from. The file is not encrypted and includes your pay.
      </p>

      {onExport && (
        <button type="button" className={secondaryButton} onClick={handleExport}>
          Download save file
        </button>
      )}

      <div>
        <label htmlFor="save-file" className={labelClass}>
          Upload a save file
        </label>
        <input
          id="save-file"
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          className="block w-full text-sm"
          onChange={handleFile}
        />
      </div>

      {pending && (
        <div
          role="group"
          aria-label="Confirm restoring"
          className="space-y-3"
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
        >
          <p id="restore-warning" className="text-sm">
            This file from {new Date(pending.exportedAt).toLocaleDateString("en-US")} holds{" "}
            {pending.decisions.length}{" "}
            {pending.decisions.length === 1 ? "decision" : "decisions"}
            {pending.waiting.length > 0 && ` and ${pending.waiting.length} waiting`}. It will replace
            everything saved in this browser.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              ref={cancelRef}
              aria-describedby="restore-warning"
              className={secondaryButton}
              onClick={close}
            >
              Cancel
            </button>
            <button type="button" className={primaryButton} onClick={() => confirm(pending)}>
              Replace my data
            </button>
          </div>
        </div>
      )}

      <LiveMessage kind="error" nonce={message?.id}>
        {message?.kind === "error" ? message.text : null}
      </LiveMessage>
      <LiveMessage kind="status" nonce={message?.id}>
        {message?.kind === "status" ? message.text : null}
      </LiveMessage>
    </section>
  );
}
