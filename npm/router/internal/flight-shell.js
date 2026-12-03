"use flow";
//
// Internal to `@uniflowed/router`: waiting for the part of a payload a
// navigation shows at once.
//
// A navigation commits inside a view transition with `flushSync` (see
// `./runtime.js`), and a component that suspends in a synchronous render
// shows the nearest `<Suspense>` fallback instead of leaving the old page up.
// A payload's root resolves when its first row arrives, but much of the tree
// is still on its way: rows the root names lazily that arrive later in the
// stream, and client components whose chunk React's client is still asking
// `parcelRequire.load` for, which it does even for a chunk the page already
// ran. Committing then blanked whatever boundary was nearest — for a layout,
// the whole page — for at least the 300 ms React holds a fallback once shown.
//
// So a navigation first waits for the tree. What is outside every
// `<Suspense>` it waits for however long it takes, since nothing could show in
// its place. What is inside one it waits for only briefly: a boundary already
// on screen — a layout's, around the whole page — goes back to its fallback
// if its content suspends in a synchronous commit, so a payload still
// streaming the last of a prerendered page is worth the wait; a route
// streaming slow data into a boundary of its own is not, and is committed
// with that boundary's fallback after `STREAMING_WAIT_MS`. Each payload's own
// tree is walked, so a page kept from an earlier visit, already loaded, waits
// for nothing — not even for a chunk a newer, abandoned navigation asked for.
//
// The walk reads a lazy value the way React does, by calling its `_init` with
// its `_payload`: it returns the value, or throws a thenable while the value is
// pending. That is the protocol React's renderer itself relies on, and the
// Flight client is what built these values.

const LAZY = Symbol.for("react.lazy");
const ELEMENTS: $ReadOnlyArray<symbol> = [
  Symbol.for("react.transitional.element"),
  Symbol.for("react.element"),
];
const SUSPENSE = Symbol.for("react.suspense");

/** Whether `value` is a thenable: something a pending lazy value throws. */
function isThenable(value: mixed): boolean {
  return value != null && typeof value === "object" && typeof value.then === "function";
}

/**
 * How long a navigation waits for content inside a `<Suspense>` before it
 * commits with the fallback. Longer than React's own 300 ms hold on a shown
 * fallback would be a wait for less than it costs.
 */
export const STREAMING_WAIT_MS = 500;

/** The prototype of an object literal, which is what a payload's models are. */
const PLAIN: mixed = Object.getPrototypeOf({});

/**
 * Settles once nothing in `root` outside a `<Suspense>` is still pending, and
 * what is inside one has arrived or had `STREAMING_WAIT_MS` to.
 *
 * Never rejects: a value that failed is left for React to render, which shows
 * the error boundary the project wrote for it.
 */
export async function shellLoaded(root: mixed): Promise<void> {
  const seen: Set<mixed> = new Set();
  let outside: Array<Promise<void>> = [];
  let inside: Array<Promise<void>> = [];

  const visit = (node: mixed, suspended: boolean): void => {
    if (node == null || typeof node !== "object" || seen.has(node)) {
      return;
    }
    seen.add(node);
    // React's lazy values and elements, and the payload's models: objects
    // whose shape only their `$$typeof` says.
    const model: $FlowFixMe = node;
    const tag = model.$$typeof;
    if (tag === LAZY) {
      let value;
      try {
        value = model._init(model._payload);
      } catch (thrown) {
        if (isThenable(thrown)) {
          const arrived = Promise.resolve(thrown).then(
            () => {
              seen.delete(node);
              visit(node, suspended);
            },
            () => {},
          );
          (suspended ? inside : outside).push(arrived);
        }
        return;
      }
      visit(value, suspended);
      return;
    }
    if (ELEMENTS.includes(tag)) {
      const { type, props } = model;
      visit(type, suspended);
      if (props == null || typeof props !== "object") {
        return;
      }
      for (const key of Object.keys(props)) {
        visit(props[key], suspended || (type === SUSPENSE && key !== "fallback"));
      }
      return;
    }
    if (Array.isArray(model)) {
      for (const item of model) {
        visit(item, suspended);
      }
      return;
    }
    const prototype: mixed = Object.getPrototypeOf(model);
    if (prototype === PLAIN || prototype === null) {
      for (const key of Object.keys(model)) {
        visit(model[key], suspended);
      }
    }
  };

  visit(root, false);
  while (outside.length > 0) {
    const now = outside;
    outside = [];
    await Promise.all(now);
  }
  if (inside.length === 0) {
    return;
  }
  const streamed = (async () => {
    while (inside.length > 0) {
      const now = inside;
      inside = [];
      await Promise.all(now);
    }
  })();
  let timer: ?TimeoutID = null;
  await Promise.race([
    streamed,
    new Promise((resolve) => {
      timer = setTimeout(resolve, STREAMING_WAIT_MS);
    }),
  ]);
  if (timer != null) {
    clearTimeout(timer);
  }
}
