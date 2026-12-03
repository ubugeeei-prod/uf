"use flow";
//
// The document.
//
// Everything every page shares: the head, the masthead, the colophon, and the
// one inline script on the site — the theme bootstrap, which has to run before
// first paint. The manual's sidebar is not here; it belongs to `/guide` and
// `/reference`, which have their own layout.

import * as React from "@uniflowed/react";
import { Suspense } from "@uniflowed/react";
import { Link, useRoute } from "@uniflowed/router";
import type { Metadata } from "@uniflowed/router";

import "./_design/site.css";
import { SearchDialog } from "./_design/search-dialog.js";
import { themeBootstrap } from "./_design/theme-static.js";
import { ThemeToggle } from "./_design/theme.js";

// The version of the packages this site was built beside, rather than a string
// somebody has to remember to change: it read "0.0.0-alpha" through 0.1.0.
import reactManifest from "@uniflowed/react/package.json";

const VERSION: string =
  typeof reactManifest.version === "string" ? reactManifest.version : "unreleased";

/**
 * What every page shares, and what a page overrides by declaring its own.
 *
 * The router merges this under each page's front matter, and renders the
 * result as a hoistable `<title>` — which is why there is no `<title>` in the
 * head below. Two of them is what you get if you write one here as well.
 *
 * `metadataBase` is the same origin as `site.url` in `uf.config.js`, and it is
 * written twice because the two are read by different things at different
 * times: `site.url` is what `uf build` puts in a `<loc>`, in Rust, with no
 * JavaScript in the process; this is what the renderer resolves `/brand/og.png`
 * against. Keep them in step.
 *
 * There is deliberately no `canonical` here. A canonical URL is one page's own
 * URL, and a layout's metadata reaches every page under it — so declaring one
 * here would tell a search engine that all thirty pages of the manual are the
 * home page.
 */
export const metadata: Metadata = {
  title: "uf — Unified Toolchain for Flow",
  description:
    "The best React experience for Flow: run, build, test, format and lint from one command, without Babel or plugin assembly.",
  metadataBase: "https://docs.uniflowed.dev",
  // No `title` or `description` here: they fall back to the document's, which
  // is what a page that already said what it is called meant. `siteName` is
  // the one a card cannot derive.
  openGraph: {
    siteName: "uf",
    images  : ["/brand/og.png"],
    imageAlt: "The uf mark beside the word uf, on a dark ground.",
  },
  // No `title` or `description` here either: they fall back through the card's
  // to the document's, so a page says what it is called once.
  // `site` is the one card field left unset, and it is the one uf cannot
  // derive: it is an X handle, and this project has not said it has one. The
  // field exists — `twitter: { site: "@…" }` — for the day it does.
  twitter: { card: "summary_large_image", images: ["/brand/og.png"] },
  // What the site is, in the vocabulary a search engine reads rather than the
  // sentence a person does. On the layout because it describes the site, and
  // `jsonLd` is the one metadata field that *adds* to what an outer layout
  // declared rather than replacing it — so a page describing itself as an
  // `Article` keeps this rather than deleting it.
  jsonLd: [
    {
      "@context" : "https://schema.org",
      "@type"    : "WebSite",
      name       : "uf",
      url        : "https://docs.uniflowed.dev",
      description: "The Unified Toolchain for Flow (React).",
    },
  ],
};

/**
 * The theme bootstrap, as an element.
 *
 * Written out here rather than in the head below because the suppression it
 * carries needs a line of its own: a `//` directive inside JSX children would
 * be text on the page, and the rule reads the line the attribute is written
 * on.
 *
 * `security/no-dangerously-set-inner-html` is about HTML that came from
 * somewhere — a comment, a profile, a response — and its escape hatch is a
 * `@uniflowed/markdown` sanitizer, which is the right answer for markup and no
 * answer at all for a script. This is the opposite end of the rule's subject:
 * a string constant in `_design/theme.js`, assembled from a literal through
 * `JSON.stringify`, with no parameter and nothing user-supplied within reach
 * of it. There is also no other spelling. A script's body has to be `__html`
 * because React escapes a text child — `t === "dark"` would reach the page as
 * `t === &quot;dark&quot;` — and it has to be inline because an external one
 * costs a round trip before first paint, which is the white flash the script
 * exists to prevent.
 */
// uf-lint-disable-next-line security/no-dangerously-set-inner-html
const themeBootstrapScript = <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />;

export component Layout(children: React.Node) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <link rel="icon" href="/brand/favicon.svg" />
        <link rel="stylesheet" href="/brand/tokens.css" />
        {themeBootstrapScript}
      </head>
      <body>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <div className="shell">
          <Masthead />
          <Suspense fallback={null}>{children}</Suspense>
          <Colophon />
        </div>
      </body>
    </html>
  );
}

component Masthead() {
  const { pathname } = useRoute();

  // The home page opens on its hero, with no bar above it; its own links go
  // to the guide, the reference and the source.
  if (pathname === "/") {
    return null;
  }

  return (
    <header className="masthead">
      <Link className="masthead-brand" to="/">
        <img src="/brand/uniflowed-mark.svg" alt="" width="22" height="22" />
        uf
        <span className="version">{VERSION}</span>
      </Link>
      {/*
        Two doors into the manual, each opening on a landing page. "Guide"
        opens Start, the one section that assumes nothing, with every other
        section a reader might have meant listed in the sidebar beside it;
        "Reference" opens the reference's own landing page rather than the
        first reference page. Which one is highlighted is read from the URL,
        and every guide section lives under `/guide`.
      */}
      {/*
        Search sits between the name and the destinations rather than among
        them: it is not a place to go, and on a phone it stays on the name's
        row while the destinations take the row below.
      */}
      <SearchDialog />
      <nav className="masthead-nav" aria-label="Site">
        <Link to="/guide/start" aria-current={section(pathname) === "guide" ? "page" : undefined}>
          Guide
        </Link>
        <Link to="/reference" aria-current={section(pathname) === "reference" ? "page" : undefined}>
          Reference
        </Link>
        <a href="https://github.com/ubugeeei-prod/uf">Source</a>
        <ThemeToggle />
      </nav>
    </header>
  );
}

component Colophon() {
  return (
    <footer className="colophon">
      <span>uf is MIT licensed and pre-release. Nothing here is stable yet.</span>
      <span>
        Built with uf — this site is a uf project, in Flow, in{" "}
        <a href="https://github.com/ubugeeei-prod/uf/tree/main/docs">docs/</a>.
      </span>
    </footer>
  );
}

/** Which top-level part of the site a pathname belongs to. */
function section(pathname: string): "home" | "guide" | "reference" {
  if (pathname.startsWith("/reference")) {
    return "reference";
  }
  if (pathname.startsWith("/guide")) {
    return "guide";
  }
  return "home";
}
