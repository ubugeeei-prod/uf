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
        The top of the home page is the hero alone: no masthead above it (the
        layout leaves it out here) and no tile around it. The mark is beside
        the copy at size, the one place the brand is stated that way.
      */}
      <section className="hero">
        <div className="hero-copy">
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
            <a href="https://github.com/ubugeeei-prod/uf">Source</a>
          </nav>
          <p className="hero-note">
            <strong>Pre-release.</strong> uf is in alpha. Commands, configuration and package APIs
            may change between releases. See <Link to="/guide/scope">current capabilities</Link>.
          </p>
        </div>

        {/*
          Decorative: the name is already in the heading, so announcing the
          mark again would only repeat it.

          The mark exists at two sizes and neither is a vector — the `.svg` in
          `brand/` is a PNG in an SVG wrapper. `srcset` lets a phone take the
          512px file and a retina desktop take the 1254px one. The intrinsic
          size is declared so the row does not reflow when it arrives.
        */}
        <img
          className="hero-mark"
          src="/brand/uniflowed-mark.png"
          srcSet="/brand/uniflowed-mark.png 512w, /brand/uf.png 1254w"
          sizes="(max-width: 52rem) 55vw, 30rem"
          alt=""
          width="1254"
          height="1254"
          fetchPriority="high"
        />
      </section>

      <section className="tile home-install">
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
      </section>

      <section className="tile">
        <h2>What you can do</h2>
        <p>A goal, whether it works today, and the pages to read in order. Each step is a link.</p>
        <GoalMap compact={true} />
      </section>

      <section className="tile">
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
