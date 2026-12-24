"use client";

export const CONTENT_ID = "contenu";

/** The first thing Tab reaches: jumps over the menu and the top bar. Hidden until it has the focus. */
export function SkipLink() {
  return (
    <a
      href={`#${CONTENT_ID}`}
      onClick={(event) => {
        // Without the "#" in the URL, which holds the lists' filters.
        event.preventDefault();
        const content = document.getElementById(CONTENT_ID);
        content?.focus();
        content?.scrollIntoView();
      }}
      className="fixed top-3 left-3 z-60 -translate-y-20 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-lg outline-none focus:translate-y-0 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      Aller au contenu
    </a>
  );
}
