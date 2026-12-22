/** Shared Tailwind class strings, so the forms look consistent. */

export const fieldClass =
  "block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 " +
  "placeholder:text-zinc-500 focus:border-cobalt-600 focus:outline-2 focus:outline-transparent focus:ring-2 " +
  "focus:ring-cobalt-600/40 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-50 " +
  "dark:placeholder:text-zinc-400";

export const labelClass =
  "mb-1 block text-sm font-medium text-zinc-800 dark:text-zinc-200";

const buttonBase =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt-600 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

export const primaryButton = `${buttonBase} bg-cobalt-600 text-white hover:bg-cobalt-700 dark:bg-cobalt-300 dark:text-zinc-950 dark:hover:bg-zinc-100`;

export const successButton = `${buttonBase} bg-emerald-700 text-white hover:bg-emerald-800`;

export const secondaryButton = `${buttonBase} border border-zinc-300 bg-transparent text-zinc-900 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-100 dark:hover:bg-zinc-800`;

/** The three choices on an item: one colour each, the same everywhere. */
export const buyButton = `${buttonBase} border-2 border-red-700 text-red-700 hover:bg-red-50 dark:border-red-400 dark:text-red-400 dark:hover:bg-red-950`;

export const waitButton = `${buttonBase} border-2 border-amber-700 text-amber-800 hover:bg-amber-50 dark:border-amber-400 dark:text-amber-400 dark:hover:bg-amber-950`;

export const cardClass =
  "rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900";

export const errorClass =
  "rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100";

export const successClass =
  "rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100";
