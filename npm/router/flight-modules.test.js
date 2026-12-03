"use flow";
//
// A navigation waits for the client components its payload names.
//
// React's Flight client asks `parcelRequire.load` for every chunk a payload
// names and renders each reference as a lazy component until that load
// settles — even for a chunk the page already ran. The router commits a
// navigation with `flushSync` inside a view transition, and a lazy component
// read in a synchronous render suspends to the nearest `<Suspense>`: on the
// docs site that was a boundary around the whole page, which went blank for a
// frame on every navigation. `modulesLoaded` is what the router awaits first.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { afterEach, describe, expect, it } from "@uniflowed/test";

import { fetchFlight, installBrowserModules } from "./internal/flight-browser.js";

const globals: $FlowFixMe = globalThis;
const saved = { fetch: globals.fetch, window: globals.window };

afterEach(() => {
  globals.fetch = saved.fetch;
  globals.window = saved.window;
});

/** A payload for `href`, fetched on a page whose `fetch` answers with an empty one. */
async function payloadFor(href: string): Promise<() => Promise<void>> {
  globals.fetch = () => {
    const payload = new Response("", { headers: { "content-type": "text/x-component" } });
    Object.defineProperty(payload, "url", { value: `file://${href}/__uf.flight` });
    return Promise.resolve(payload);
  };
  const fetched = await fetchFlight(href);
  const modulesLoaded = fetched.kind === "flight" ? fetched.modulesLoaded : null;
  if (fetched.kind !== "flight" || modulesLoaded == null) {
    throw new Error("expected a payload that can wait for its modules");
  }
  void fetched.root.catch(() => {});
  return modulesLoaded;
}

describe("waiting for a payload's client modules", () => {
  // One test, because the module hook is installed once per page.
  it("waits for the chunks its own payload asked for, and no others", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "uf-flight-modules-"));
    const nav = path.join(root, "nav.js");
    fs.writeFileSync(nav, "export const Nav = 'nav';\n");
    // A chunk that finishes loading only when the test says so.
    const slow = path.join(root, "slow.js");
    fs.writeFileSync(slow, "await globalThis.__ufSlowChunk;\nexport const Slow = 'slow';\n");
    let release = () => {};
    globals.__ufSlowChunk = new Promise((resolve) => {
      release = resolve;
    });
    // A `file:` page, so the chunks are on its origin.
    globals.window = { location: new URL(pathToFileURL(path.join(root, "index.html")).href) };
    installBrowserModules();

    const back = await payloadFor("/back");
    void globals.parcelRequire.load(pathToFileURL(nav).href);
    expect(() => globals.parcelRequire(pathToFileURL(nav).href)).toThrow(/before it loaded/);
    await back();
    expect(globals.parcelRequire(pathToFileURL(nav).href).Nav).toBe("nav");

    // A newer navigation asks for a chunk that is slow to arrive, and the
    // reader goes back before it does: the page kept from before is not held
    // up by it.
    const abandoned = await payloadFor("/abandoned");
    const slowLoad = globals.parcelRequire.load(pathToFileURL(slow).href);
    let abandonedSettled = false;
    void abandoned().then(() => {
      abandonedSettled = true;
    });
    await back();
    expect(abandonedSettled).toBe(false);

    release();
    await slowLoad;
    await abandoned();
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });
    expect(abandonedSettled).toBe(true);
    expect(globals.parcelRequire(pathToFileURL(slow).href).Slow).toBe("slow");

    fs.rmSync(root, { force: true, recursive: true });
  });
});
