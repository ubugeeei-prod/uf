"use flow";
//
// The documentation home page: what uf is, how to install it, and where to go next.

import * as React from "@uniflowed/react";
import { Link } from "@uniflowed/router";
import type { Metadata } from "@uniflowed/router";

import { Command, Eyebrow, GoalMap, Lede, ReaderPaths } from "./_design/parts.js";

/**
 * The one page whose canonical URL is the site's own.
 *
 * Only `canonical`: the merge is shallow per key, so declaring this leaves the
 * title, the description and the card the root layout set exactly as they
 * were. Resolved against the layout's `metadataBase`, which is why it is a
 * path here and an absolute URL in the document.
 */
export const metadata: Metadata = { canonical: "/" };

export default component Home() {
  return (
    <div className="home" id="content">
      {/*
        The top of the page is three tiles: what uf is, how to install it,
        and the one thing to know before trying it. The mark is in the
        masthead already; stating it again at size here only pushed the
        install commands below the fold.
      */}
      <section className="home-top">
        <div className="tile tile-hero">
          <Eyebrow>Unified toolchain for Flow</Eyebrow>
          <h1>Build the strongest React experience with Modern Flow.</h1>
          <Lede>
            Build React apps with Modern Flow. Use one native toolchain for development, builds,
            tests, formatting and type checking.
          </Lede>
          <nav className="hero-actions" aria-label="Documentation">
            <Link className="hero-primary" to="/guide/start">
              Getting started
            </Link>
            <Link to="/reference">Reference</Link>
          </nav>
        </div>

        <div className="tile tile-install">
          <h2>Install it</h2>
          <p>On macOS or Linux, install the native CLI:</p>
          <Command>curl -fsSL https://setup.uniflowed.dev | sh</Command>
          <p>Then a project, its packages, and a dev server:</p>
          <Command>uf new my-site</Command>
          <Command>cd my-site &amp;&amp; uf install</Command>
          <Command>uf dev</Command>
          <p>
            See the <Link to="/guide/install">installation guide</Link> for Windows, Nix, source
            builds and JavaScript hosts.
          </p>
        </div>

        <div className="tile tile-notice">
          <strong>Pre-release</strong>
          <span>
            uf is in alpha. Commands, configuration and package APIs may change between releases.
            See <Link to="/guide/scope">current capabilities</Link>.
          </span>
        </div>
      </section>

      <section className="home-section">
        <h2>What you can do</h2>
        <p>A goal, whether it works today, and the pages to read in order. Each step is a link.</p>
        <GoalMap compact={true} />
      </section>

      <section className="home-section">
        <h2>Where to begin</h2>
        <p>
          Each part of the manual, the question it answers, and the pages most of its readers open
          first.
        </p>
        <ReaderPaths />
      </section>
    </div>
  );
}
