/** The id of the element the skip link jumps to. */
export const MAIN_CONTENT_ID = "main-content";

/**
 * Lets keyboard users jump past the navigation. It is hidden until it gets
 * focus, so it must be the first focusable element on the page.
 */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-20 focus:rounded-lg focus:bg-zinc-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:focus:bg-zinc-100 dark:focus:text-zinc-900"
    >
      Skip to main content
    </a>
  );
}
