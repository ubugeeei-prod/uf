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

describe("waiting for a payload's client modules", () => {
  it("settles only once every chunk asked for has loaded", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "uf-flight-modules-"));
    const chunk = path.join(root, "nav.js");
    fs.writeFileSync(chunk, "export const Nav = 'nav';\n");
    const url = pathToFileURL(chunk).href;
    // A `file:` page, so the chunk is on its origin.
    globals.window = { location: new URL(pathToFileURL(path.join(root, "index.html")).href) };
    const payload = new Response("", { headers: { "content-type": "text/x-component" } });
    Object.defineProperty(payload, "url", { value: "file:///a/__uf.flight" });
    globals.fetch = () => Promise.resolve(payload);

    installBrowserModules();
    const fetched = await fetchFlight("/a");
    const modulesLoaded = fetched.kind === "flight" ? fetched.modulesLoaded : null;
    if (fetched.kind !== "flight" || modulesLoaded == null) {
      throw new Error("expected a payload that can wait for its modules");
    }
    void fetched.root.catch(() => {});

    void globals.parcelRequire.load(url);
    expect(() => globals.parcelRequire(url)).toThrow(/before it loaded/);
    await modulesLoaded();
    expect(globals.parcelRequire(url).Nav).toBe("nav");

    fs.rmSync(root, { force: true, recursive: true });
  });
});
