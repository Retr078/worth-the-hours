"use client";

import { useState } from "react";
import { useAppData } from "./AppDataProvider";
import { download } from "./BackupPanel";
import { LiveMessage } from "./LiveMessage";
import { cardClass, secondaryButton } from "./ui";

/**
 * Shown instead of setup when saved settings exist but cannot be read, so that
 * setting up again never silently replaces them.
 */
export function RecoveryPanel() {
  const { exportRaw, discardSettings } = useAppData();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDownload = () => {
    const result = exportRaw();
    setError(result.ok ? null : result.error);
    if (result.ok) download(result.value, "time-cost-stored-data.json");
  };

  const handleDiscard = () => {
    const result = discardSettings();
    if (!result.ok) setError(result.error);
  };

  return (
    <section aria-labelledby="recovery-heading" className={`${cardClass} space-y-4`}>
      <h2 id="recovery-heading" className="text-lg font-semibold">
        Your saved settings cannot be read
      </h2>
      <p>
        Nothing has been changed. Download the stored data to keep a copy, then either restore an
        earlier save file below or start over. Starting over deletes your pay, bills and goals;
        your decisions stay.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={secondaryButton} onClick={handleDownload}>
          Download stored data
        </button>
        {confirming ? (
          <button type="button" className={secondaryButton} onClick={handleDiscard}>
            Delete my settings
          </button>
        ) : (
          <button type="button" className={secondaryButton} onClick={() => setConfirming(true)}>
            Start over
          </button>
        )}
      </div>
      <LiveMessage kind="error">{error}</LiveMessage>
    </section>
  );
}
