"use flow";
//
// A navigation commits once the next page has arrived: all of what is outside
// any `<Suspense>`, and what streams into one if it is quick.
//
// The router commits a navigation with `flushSync` inside a view transition,
// and a lazy value read in a synchronous render suspends to the nearest
// `<Suspense>`. A payload's root resolves when its first row arrives, so on a
// real network the rest of the shell — rows still streaming, client
// components still loading — suspended, and the docs site went blank below its
// header for 300 ms on most navigations — the layout's own boundary, already
// on screen, went back to its fallback. `shellLoaded` is what the router waits
// for first. See `internal/flight-shell.js`.

import { describe, expect, it } from "@uniflowed/test";

import { shellLoaded, STREAMING_WAIT_MS } from "./internal/flight-shell.js";

const ELEMENT = Symbol.for("react.transitional.element");
const SUSPENSE = Symbol.for("react.suspense");

/** A lazy value the way React's Flight client builds one, settled by hand. */
function lazy(): {| node: mixed, resolve: (value: mixed) => void |} {
  let state: { status: string, value: mixed } = { status: "pending", value: null };
  let listeners: Array<() => void> = [];
  const chunk = {
    then(onFulfilled: () => void) {
      if (state.status === "fulfilled") {
        onFulfilled();
      } else {
        listeners.push(onFulfilled);
      }
    },
  };
  const node = {
    $$typeof: Symbol.for("react.lazy"),
    _payload: chunk,
    _init: () => {
      if (state.status !== "fulfilled") {
        throw chunk;
      }
      return state.value;
    },
  };
  const resolve = (value: mixed) => {
    state = { status: "fulfilled", value };
    const waiting = listeners;
    listeners = [];
    waiting.forEach((listener) => listener());
  };
  return { node, resolve };
}

function element(type: mixed, props: { ... }): mixed {
  return { $$typeof: ELEMENT, type, key: null, props };
}

/** Whether `promise` has settled once pending callbacks have run. */
async function settled(promise: Promise<void>): Promise<boolean> {
  let done = false;
  void promise.then(() => {
    done = true;
  });
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  return done;
}

describe("waiting for a payload's shell", () => {
  it("waits for a row the tree names that has not arrived, and for what it names", async () => {
    const row = lazy();
    const inner = lazy();
    const wait = shellLoaded(element("main", { children: [element("nav", {}), row.node] }));

    expect(await settled(wait)).toBe(false);
    row.resolve(element("section", { children: inner.node }));
    expect(await settled(wait)).toBe(false);
    inner.resolve("text");
    expect(await settled(wait)).toBe(true);
  });

  it("waits for a client component whose module is still loading", async () => {
    const component = lazy();
    const wait = shellLoaded(element(component.node, { href: "/guide" }));

    expect(await settled(wait)).toBe(false);
    component.resolve(function Link() {});
    expect(await settled(wait)).toBe(true);
  });

  it("waits a little for what streams into a Suspense boundary, and no longer", async () => {
    const streamed = lazy();
    const fallback = lazy();
    const arrives = shellLoaded(
      element(SUSPENSE, { children: streamed.node, fallback: fallback.node }),
    );
    expect(await settled(arrives)).toBe(false);
    fallback.resolve("Loading");
    expect(await settled(arrives)).toBe(false);
    streamed.resolve("Here");
    expect(await settled(arrives)).toBe(true);

    const slow = lazy();
    const started = Date.now();
    await shellLoaded(element(SUSPENSE, { children: slow.node, fallback: "Loading" }));
    expect(Date.now() - started >= STREAMING_WAIT_MS - 20).toBe(true);
  });

  it("does not wait for a value that failed, and does not wait at all for a tree that arrived", async () => {
    const failed = {
      $$typeof: Symbol.for("react.lazy"),
      _payload: null,
      _init: () => {
        throw new Error("the row errored");
      },
    };
    expect(await settled(shellLoaded(element("main", { children: failed })))).toBe(true);
    expect(await settled(shellLoaded(element("main", { children: ["already", "here"] })))).toBe(
      true,
    );
  });
});
