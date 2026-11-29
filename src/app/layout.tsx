import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppDataProvider } from "@/components/AppDataProvider";
import { NavBar } from "@/components/NavBar";
import { MAIN_CONTENT_ID, SkipLink } from "@/components/SkipLink";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Time-Cost", template: "%s · Time-Cost" },
  description: "See what a purchase really costs in hours of work.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SkipLink />
        <AppDataProvider>
          <NavBar />
          <main
            id={MAIN_CONTENT_ID}
            tabIndex={-1}
            className="mx-auto w-full max-w-2xl flex-1 px-4 pb-28 pt-6 outline-none md:pb-10 md:pt-8"
          >
            {children}
          </main>
        </AppDataProvider>
      </body>
    </html>
  );
}
