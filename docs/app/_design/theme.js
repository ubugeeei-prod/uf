"use client";
"use flow";
//
// Light and dark.
//
// Three states, not two: "system" is the default and follows the operating
// system, and the two explicit choices are stored so a reader who prefers
// dark on a light machine keeps it. The stored choice is written to
// `data-theme` on the root element, which every colour in `site.css` keys off.
//
// This is the first `"use client"` in this repository, and it is here because
// the module is honest about what it needs: `useEffect`, `localStorage` and
// `document.documentElement` are the browser's, and a module that reaches for
// them is a client module whether or not it says so. `uf build` used to count
// the five resulting contract violations and print the number; now it reports
// them and fails, so the boundary has to be declared rather than tolerated.
// See ubugeeei-prod/uf#281.

import { useEffect, useState } from "@uniflowed/react";

import { nextTheme, STORAGE_KEY, themeLabel } from "./theme-static.js";
import type { Theme } from "./theme-static.js";

/**
 * The current theme and a way to change it.
 *
 * Starts at "system" on the server and on the first client render, because
 * the server cannot know the stored value and hydrating with a different one
 * would be a mismatch. The stored value is adopted in an effect, one frame
 * later — by which time the bootstrap script has already painted it.
 */
export hook useTheme(): [Theme, (next: Theme) => void] {
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    // This adopts browser storage after hydration; the server and first client
    // render must keep the deterministic "system" value.
    // uf-lint-disable-next-line react-compiler/set-state-in-effect
    setTheme(stored());
  }, []);

  const choose = (next: Theme) => {
    setTheme(next);
    apply(next);
    try {
      if (next === "system") {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // A browser with storage blocked still gets the theme for this page.
    }
  };

  return [theme, choose];
}

/**
 * One button, drawn as the theme it is on: a sun, a moon, or a circle half of
 * each for "system". Its name says the same in words, for a reader who cannot
 * see the drawing, and its tooltip for one who cannot tell what it means.
 */
export component ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const label = themeLabel(theme);

  return (
    <button
      aria-label={label}
      className="theme-toggle"
      title={label}
      type="button"
      onClick={() => setTheme(nextTheme(theme))}
    >
      <ThemeIcon theme={theme} />
    </button>
  );
}

component ThemeIcon(theme: Theme) {
  return (
    <svg aria-hidden="true" fill="none" height="16" viewBox="0 0 16 16" width="16">
      {
        match (theme) {
          "light"  =>
            <g stroke="currentColor" strokeLinecap="round" strokeWidth="1.4">
              <circle cx="8" cy="8" r="2.9" />
              <path d="M8 1.2v1.4M8 13.4v1.4M1.2 8h1.4M13.4 8h1.4M3.2 3.2l1 1M11.8 11.8l1 1M3.2 12.8l1-1M11.8 4.2l1-1" />
            </g>,
          "dark"   =>
            <path
              d="M13.6 9.9A5.9 5.9 0 0 1 6.1 2.4a5.9 5.9 0 1 0 7.5 7.5Z"
              stroke="currentColor"
              strokeLinejoin="round"
              strokeWidth="1.4"
            />,
          "system" =>
            <g>
              <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.4" />
              <path d="M8 2.4a5.6 5.6 0 0 1 0 11.2Z" fill="currentColor" />
            </g>,
        }
      }
    </svg>
  );
}

function stored(): Theme {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === "dark" || value === "light") {
      return value;
    }
  } catch {
    // Fall through to the system preference.
  }
  return "system";
}

function apply(theme: Theme): void {
  const root = document.documentElement;
  if (root == null) {
    return;
  }
  if (theme === "system") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = theme;
  }
}
