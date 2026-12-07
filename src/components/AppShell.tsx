"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useAppData } from "./AppDataProvider";
import { LiveMessage } from "./LiveMessage";
import { NavBar } from "./NavBar";
import { MAIN_CONTENT_ID } from "./SkipLink";
import { OnboardingView } from "./views";

/**
 * The frame around every page. Until the user has set up a profile (name,
 * time zone and pay) it shows the setup screen instead of the page and the
 * navigation, so nothing can be recorded without a rate.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { status, settings } = useAppData();
  const needsSetup = status === "ready" && !settings?.profile;
  const [restored, setRestored] = useState(false);

  // Restoring during setup removes the setup screen, taking focus and the
  // panel's own message with it, so both are handled out here.
  useEffect(() => {
    if (restored && !needsSetup) document.getElementById(MAIN_CONTENT_ID)?.focus();
  }, [restored, needsSetup]);

  return (
    <>
      {!needsSetup && <NavBar />}
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="mx-auto w-full max-w-2xl flex-1 px-4 pb-28 pt-6 outline-none md:pb-10 md:pt-8"
      >
        <LiveMessage kind="status" className="mb-4">
          {restored && !needsSetup ? "Your save file was restored." : null}
        </LiveMessage>
        {needsSetup ? <OnboardingView onRestored={() => setRestored(true)} /> : children}
      </main>
    </>
  );
}
