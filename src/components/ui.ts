/** Shared Tailwind class strings, so the forms look consistent. */

export const fieldClass =
  "block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 " +
  "placeholder:text-zinc-500 focus:border-emerald-600 focus:outline-2 focus:outline-transparent focus:ring-2 " +
  "focus:ring-emerald-600/40 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-50 " +
  "dark:placeholder:text-zinc-400";

export const labelClass =
  "mb-1 block text-sm font-medium text-zinc-800 dark:text-zinc-200";

const buttonBase =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

export const primaryButton = `${buttonBase} bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300`;

export const successButton = `${buttonBase} bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500`;

export const secondaryButton = `${buttonBase} border border-zinc-300 bg-transparent text-zinc-900 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-100 dark:hover:bg-zinc-800`;

export const cardClass =
  "rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900";

export const errorClass =
  "rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100";

export const successClass =
  "rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100";
