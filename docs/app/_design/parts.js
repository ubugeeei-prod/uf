"use flow";
//
// The pieces the documentation is built from.
//
// A region of a page is a tile, and a thing inside a region is an inset tile
// or a tag. There are no rules between rows, no numbered badges and no drawn
// arrows: order is the order on the page. See `site.css` for why.

import * as React from "@uniflowed/react";
import { Link, useRoute } from "@uniflowed/router";

import { goals } from "./goals.js";
import type { Goal } from "./goals.js";
import { NavOverflow } from "./nav-overflow.js";
import { ManualNavSections } from "./nav-sections.js";
import { currentHref, featuredIn, openSectionFor, readinessFor, sections } from "./nav.js";
import type { Entry, Section } from "./nav.js";

/**
 * The small label above a heading that says which part of the manual a page
 * is in — the running head of a manual, not decoration.
 */
export component Eyebrow(children: React.Node) {
  return <p className="eyebrow">{children}</p>;
}

/** The one paragraph under a title that says what the page is for. */
export component Lede(children: React.Node) {
  return <p className="lede">{children}</p>;
}

/** The page's declared capability status, in words and linked to its meaning. */
export component PageReadiness(pathname: string) {
  const readiness = readinessFor(pathname);
  if (readiness == null) return null;
  return (
    <p className="page-readiness">
      <Link to="/guide/goals">Readiness</Link>: <strong>{readiness}</strong>
    </p>
  );
}

/**
 * A command the reader is meant to run. The `$` is drawn by CSS rather than
 * written into the text, so selecting the line copies the command alone.
 */
export component Command(children: string) {
  return (
    <div className="command">
      <code>{children}</code>
    </div>
  );
}

/**
 * The manual's sidebar.
 *
 * Every section is a disclosure. The one the open page is in starts open, and
 * a section a reader opens stays open when they follow a link: the next page
 * adds its own section rather than closing the ones already open. That set is
 * kept for the tab, so crossing from the guide into the reference does not
 * fold it back up. Remembering it reads `sessionStorage`, so the list lives in
 * `nav-sections.js`, a client module; this one stays a server module. Without
 * JavaScript only the current section is open, which is also what the first
 * paint is, so the marked link is visible before hydration. `<details>` rather
 * than a script for the disclosure itself: it opens and closes without
 * JavaScript, and a screen reader already knows what it is. Listing every
 * section's pages at once made a sidebar several screens
 * tall whose bottom edge looked like its end; a closed section is a heading
 * and a page count.
 *
 * The section's landing page is the first link inside it, so opening a section
 * and following a link are two different gestures rather than one heading
 * that does either depending on where it is clicked.
 *
 * `aria-current="page"` is what marks the open page — the border colour is a
 * consequence of it, not the other way round, so the state survives with CSS
 * off and is announced by a screen reader. `NavOverflow` is the part that needs
 * a script: it says how much of the list is below the fold, and scrolls the
 * open page into view.
 */
export component ManualNav() {
  const { pathname } = useRoute();
  const marked = currentHref(pathname);
  const current = openSectionFor(pathname);
  const currentTitle = current == null ? null : current.title;

  return (
    <nav className="manual-nav" id="manual-nav" aria-label="Documentation">
      <h2 className="manual-nav-title">All pages</h2>
      <div className="manual-nav-list" id="manual-nav-list">
        <ManualNavSections currentTitle={currentTitle} marked={marked} />
      </div>
      <NavOverflow path={pathname} />
    </nav>
  );
}

/**
 * The home page's way into the manual: one entry per section, its name as a
 * link to its landing page and the one line that says whether it is the
 * right one. Nothing else — the pages inside a section are on its landing
 * page, a click away.
 *
 * Generated from `nav.js`, so the home page cannot offer a section the
 * manual does not have or leave out one it does.
 */
export component ReaderPaths() {
  return (
    <ul className="home-list">
      {sections.map((section) => (
        <li key={section.title}>
          <Link to={section.landing.href}>{section.title}</Link>
          <span>{section.landing.blurb}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The home page's short version of the goals: the goals marked `onHome`, each
 * as its title — a link to the first page of its path — and the one line
 * saying what the reader has at the end. A goal that is not `Implemented`
 * says so beside its title; the whole map, with every step, is a link away.
 */
export component HomeGoals() {
  return (
    <>
      <ul className="home-list">
        {goals
          .filter((goal) => goal.onHome)
          .map((goal) => (
            <li key={goal.title}>
              <Link to={goal.steps[0].href}>{goal.title}</Link>
              {goal.status === "Implemented" ? null : (
                <span className="home-list-status">{goal.status}</span>
              )}
              <span>{goal.outcome.replaceAll("`", "")}</span>
            </li>
          ))}
      </ul>
      <p className="home-more">
        <Link to="/guide/goals">Every goal, with the pages to read for each</Link>
      </p>
    </>
  );
}

/**
 * The top of a section's landing page: the three to five pages most of its
 * readers open first, as tiles a reader takes in at a glance. The first is the
 * place to start, and is drawn as the wide tile across the top of the grid
 * rather than labelled. The full list in reading order follows it on the page;
 * this is not a second copy of that list but the part of it that matters most.
 *
 * `section` is the section's title, and a title nothing matches fails the
 * build the same way `SectionContents` does.
 */
export component SectionLead(section: string) {
  const featured = featuredIn(sectionTitled(section));

  return (
    <ol className="lead-links">
      {featured.map((page) => (
        <li key={page.href}>
          <Link to={page.href}>
            <strong>{page.title}</strong>
            <span>{page.blurb}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/**
 * A section's pages, in reading order, on that section's landing page: a grid
 * of small tiles, read left to right. The list is still an `ol`, so a screen
 * reader hears the order as well.
 *
 * Rendered from `nav.js` rather than written out on each landing page, so a
 * page added to a section is on its landing page by construction, and the
 * order a landing page recommends is the order "next page" walks.
 *
 * `section` is the section's title. A title nothing matches fails the render —
 * and with it the build — rather than printing an empty list on a page whose
 * whole job is the list.
 */
export component SectionContents(section: string) {
  const found = sectionTitled(section);

  return (
    <ol className="section-contents">
      {found.pages.map((page) => (
        <li key={page.href}>
          <Link to={page.href}>{page.title}</Link>
          <span>{page.blurb}</span>
        </li>
      ))}
    </ol>
  );
}

function sectionTitled(title: string): Section {
  for (const section of sections) {
    if (section.title === title) {
      return section;
    }
  }
  throw new Error(`docs/app/_design/nav.js has no section titled ${JSON.stringify(title)}`);
}

/**
 * The foot of a manual page: the page before it in its section, and the next
 * page in reading order. A `nav` with `rel` links, so a reader, a screen
 * reader's landmark list and a browser's own "next page" all find the pair.
 */
export component PageTurn(previous: ?Entry, next: ?Entry) {
  if (previous == null && next == null) {
    return null;
  }
  return (
    <nav className="page-turn" aria-label="Pages">
      {previous != null ? (
        <Link to={previous.href} rel="prev" className="page-turn-previous">
          <span className="page-turn-label">Previous</span>
          <span>{previous.title}</span>
        </Link>
      ) : null}
      {next != null ? (
        <Link to={next.href} rel="next" className="page-turn-next">
          <span className="page-turn-label">Next</span>
          <span>{next.title}</span>
        </Link>
      ) : null}
    </nav>
  );
}

/** Where the repository is browsed, for a link to the file a page is written in. */
const SOURCE_BASE = "https://github.com/ubugeeei-prod/uf/blob/main/";

/**
 * The foot of a manual page: the file it is written in, as a link to edit it.
 *
 * A reader who found something wrong is one click from the file, and the path
 * is printed as well as linked — a contributor with the repository open wants
 * the path, not a web page.
 */
export component PageSource(file: string) {
  return (
    <p className="page-source">
      <a href={`${SOURCE_BASE}${file}`}>Edit this page</a>
      <code>{file}</code>
    </p>
  );
}

/**
 * What a reader can do, and the pages that get them there: one entry per goal
 * in `goals.js`, its status in words, and its path as a row of links.
 *
 * A list of lists rather than a drawing, because that is what it is and what a
 * screen reader should hear — a goal, whether it works, and the steps in
 * order. The steps are an `ol`, so the order is announced; on screen it is
 * simply the order they are written in, without numbers or arrows. The status
 * is a word in a tag. The home page shows a shorter version, `HomeGoals`.
 */
export component GoalMap() {
  return (
    <div className="goals">
      <ol className="goals-list">
        {goals.map((goal) => (
          <GoalRow key={goal.title} goal={goal} />
        ))}
      </ol>
    </div>
  );
}

component GoalRow(goal: Goal) {
  return (
    <li className="goal">
      <div className="goal-head">
        <h3>{goal.title}</h3>
        <span className="goal-status" data-status={goal.status.toLowerCase()}>
          {goal.status}
        </span>
      </div>
      <p className="goal-outcome">{goal.outcome}</p>
      {goal.caveat != null ? <p className="goal-caveat">{goal.caveat}</p> : null}
      <ol className="goal-steps" aria-label={`Steps to ${goal.title.toLowerCase()}`}>
        {goal.steps.map((step) => (
          <li key={step.href + step.label}>
            <Link to={step.href}>{step.label}</Link>
          </li>
        ))}
      </ol>
    </li>
  );
}
