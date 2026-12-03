"use flow";
//
// Internal to `@uniflowed/router`: React Server Components, in the browser.
//
// A route's tree reaches the browser as React's Flight payload
// (ubugeeei-prod/uf#519), by one of two doors. The first page arrives inside
// its document, as the chunks `./flight-chunks.js` describes, and is read here
// while the document is still streaming so that `hydrateRoot` can start before
// the slowest boundary has resolved. Every page after that is a `fetch` of the
// route's payload URL (`./flight.js`), read the same way by React's own client.
//
// # The one hook React's Parcel client asks for
//
// `react-server-dom-parcel` resolves a client reference through a global
// `parcelRequire`: `load(url)` for each chunk a reference names, then
// `parcelRequire(id)` for the module, synchronously, once they have loaded. uf
// has no Parcel; this module is that hook. A reference's id *is* its chunk's
// URL — `@uniflowed/vite` writes it that way — so loading a chunk and
// remembering its namespace under the same string is the whole of it.
//
// It imports same-origin URLs and nothing else. The payload comes from the
// page's own origin, so a URL that points somewhere else is not a URL uf wrote,
// and turning it into an `import()` would be letting bytes decide which script
// runs.

import {
  createFromFetch,
  createFromReadableStream,
  setServerCallback,
} from "react-server-dom-parcel/client.browser";

import { callServerReference } from "../action.js";
import { withDeployment } from "./deployment.js";
import { FLIGHT_CHUNK_ATTRIBUTE, flightChunkBytes } from "./flight-chunks.js";
import {
  FLIGHT_CONTENT_TYPE,
  INTERCEPTED_FROM_HEADER,
  NOT_FOUND_HEADER,
  type FetchedFlight,
  type FlightFetchOptions,
  type FlightRoot,
  documentPathOf,
  flightUrl,
} from "./flight.js";
import { requireServerComponentsReact } from "./react-version.js";

/** A module namespace, as far as the loader looks into one. */
type ModuleNamespace = { readonly [string]: mixed };

/** The entry a refusal names: the one an application reaches this module through. */
const ENTRY = "@uniflowed/router/rsc/client";

/**
 * Install the call React's Flight client makes for a server reference.
 *
 * A Server Component that passes a `"use server"` function to a Client
 * Component as a prop sends a server reference, and React's browser client
 * decodes it into a function that calls this one callback with the reference's
 * id and its arguments, bound ones first. uf answers with the call an imported
 * reference makes, over the same JSON action wire (`callServerReference` in
 * `../action.js`). See ubugeeei-prod/uf#1359.
 */
export function installServerCallback(): void {
  requireServerComponentsReact(ENTRY);
  setServerCallback(callServerReference);
}

/**
 * The newest evaluation of the client module at `url`, in development.
 *
 * `@uniflowed/vite`'s Fast Refresh wrapper publishes every evaluation of a
 * component module under its path, in `window.__UF_LATEST_MODULES__`. A
 * client reference is a `React.lazy` that React matches against the component
 * already mounted by identity, and after a hot update that component is the
 * module's *newest* evaluation — so a payload that answered with the first one
 * would be a different component, and a server edit would remount every client
 * component it rendered, state and all. The registry never exists in a build.
 */
function latestModule(url: string): ?ModuleNamespace {
  const registry = window.__UF_LATEST_MODULES__;
  if (registry == null) {
    return null;
  }
  return registry.get(new URL(url, window.location.href).pathname);
}

/** Chunk loads that have not settled, by the order they started in. */
const pendingLoads: Map<number, Promise<void>> = new Map();

/** How many chunk loads this page has started. */
let loadsStarted = 0;

/**
 * A wait for the client modules one payload named, loaded and known to
 * React's client.
 *
 * A payload's root resolves before the client components inside it: React's
 * client hands each reference to `parcelRequire.load`, gets a promise back
 * even for a chunk this page already ran, and renders the reference as a lazy
 * component until that promise settles. A navigation commits inside a view
 * transition with `flushSync`, and a lazy component read in a synchronous
 * render suspends to the nearest `<Suspense>` — for a layout's own client
 * component, that is a boundary around the whole page, so the page went blank
 * for a frame on every navigation. Waiting here first means the commit finds
 * every component it needs already loaded.
 *
 * The loads are the payload's own: the ones started between its fetch and the
 * first time it is waited for. A payload kept from an earlier visit was waited
 * for then, so going back to it does not wait on a slow chunk that a newer,
 * abandoned navigation asked for.
 *
 * The wait ends with a task rather than a microtask: React learns a chunk has
 * loaded from its own `then` on the loads, and a task runs only after every
 * pending `then` has.
 */
function clientModulesLoaded(first: number): () => Promise<void> {
  let last: ?number = null;
  return async () => {
    const end = last ?? loadsStarted;
    last = end;
    if (end === first) {
      return;
    }
    const mine = () =>
      [...pendingLoads].filter(([order]) => order >= first && order < end).map(([, load]) => load);
    for (let loads = mine(); loads.length > 0; loads = mine()) {
      await Promise.allSettled(loads);
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  };
}

/**
 * Install the module hook React's Flight client resolves references through.
 *
 * Once per page. Defined rather than assigned, for the reason
 * `./boundaries.js` gives about its own global: a name a page already defined
 * as an accessor cannot be assigned to, and hydration must not throw over it.
 */
export function installBrowserModules(): void {
  requireServerComponentsReact(ENTRY);
  const loaded: Map<string, ModuleNamespace> = new Map();
  // A function with three properties, which is the shape React's Parcel client
  // calls: `parcelRequire(id)` for a module, `parcelRequire.load(url)` for the
  // chunk it lives in. Declared and then given its properties, so the hook is
  // built rather than merged into something that already existed.
  function parcelRequire(id: string): ModuleNamespace {
    const namespace = latestModule(id) ?? loaded.get(id);
    if (namespace == null) {
      throw new Error(
        `@uniflowed/router: the client module ${id} was required before it loaded. React's ` +
          "Flight client loads every chunk a reference names before it asks for the module.",
      );
    }
    return namespace;
  }
  parcelRequire.load = (url: string): Promise<void> => {
    const target = new URL(url, window.location.href);
    if (target.origin !== window.location.origin) {
      return Promise.reject(
        new Error(
          `@uniflowed/router: a payload named the client module ${url}, which is not on this ` +
            "page's origin. uf writes same-origin chunk URLs only, so it is not loaded.",
        ),
      );
    }
    // A chunk the payload names, known only at run time and checked to be on
    // this origin above; Flow types only a literal specifier.
    // $FlowFixMe[unsupported-syntax]
    const load = import(target.href).then((namespace: ModuleNamespace) => {
      loaded.set(url, namespace);
    });
    const order = loadsStarted;
    loadsStarted += 1;
    pendingLoads.set(order, load);
    const settled = () => {
      pendingLoads.delete(order);
    };
    load.then(settled, settled);
    return load;
  };
  parcelRequire.extendImportMap = (): void => {
    throw new Error("@uniflowed/router: a payload asked for an import map, which uf never writes");
  };
  parcelRequire.meta = { publicUrl: "", devServer: null };
  // `Reflect`, because Flow reads a property name given to
  // `Object.defineProperty` as one the target must already declare, and
  // `parcelRequire` is exactly the global nothing declares. `Object`'s throws
  // where this answers `false`, so the throw is kept.
  const defined = Reflect.defineProperty(globalThis, "parcelRequire", {
    value       : parcelRequire,
    writable    : true,
    configurable: true,
  });
  if (!defined) {
    throw new TypeError("@uniflowed/router: could not install parcelRequire on the global object");
  }
}

/** The parts of a `Document` the reader uses. */
type DocumentLike = interface {
  // A method, as a `Document`'s is: a method cannot be read off as a property.
  querySelectorAll(selector: string): Iterable<ElementLike>,
  readonly documentElement: mixed,
};

/** The parts of an `Element` the reader uses. */
type ElementLike = interface {
  readonly textContent: string | null,
};

/**
 * The payload a document carries, as the byte stream React's client reads.
 *
 * Every chunk element already in the document is read at once, in document
 * order, and a `MutationObserver` reads the ones the server has not written
 * yet. The stream ends at the end marker and the observer is disconnected with
 * it, so a prerendered document — every chunk already there — never installs
 * one.
 *
 * `observe` is passed in rather than reached for, so the reader can be driven
 * by a test with a document it mutates by hand; `domObserver` in
 * `./payload-rows.js` is the browser's.
 */
export function documentPayload(
  document: DocumentLike,
  observe : ?(callback: () => void) => (() => void) | null,
): ReadableStream<Uint8Array> {
  const seen: WeakSet<ElementLike> = new WeakSet();
  let stop: (() => void) | null = null;
  let done = false;
  return new ReadableStream({
    start(controller) {
      const sweep = () => {
        if (done) {
          return;
        }
        for (const element of document.querySelectorAll(`script[${FLIGHT_CHUNK_ATTRIBUTE}]`)) {
          if (seen.has(element)) {
            continue;
          }
          seen.add(element);
          let bytes;
          try {
            bytes = flightChunkBytes(element.textContent ?? "null");
          } catch (error) {
            done = true;
            stop?.();
            controller.error(error);
            return;
          }
          if (bytes == null) {
            done = true;
            stop?.();
            controller.close();
            return;
          }
          controller.enqueue(bytes);
        }
      };
      sweep();
      if (!done && observe != null) {
        stop = observe(sweep);
      }
    },
    cancel() {
      done = true;
      stop?.();
    },
  });
}

/** Read the payload a document carries into its root value. */
export function readDocumentPayload(
  document: DocumentLike,
  observe : ?(callback: () => void) => (() => void) | null,
): Promise<FlightRoot> {
  requireServerComponentsReact(ENTRY);
  return createFromReadableStream(documentPayload(document, observe));
}

/**
 * Fetch `url`'s payload.
 *
 * A redirect is followed by `fetch`, and the route the payload is for is read
 * back off the URL the answer came from — so a loader's `redirect()` during a
 * navigation lands the history entry on the target, as a document request
 * would have. Anything that is not a payload is handed back as a document to
 * load instead of being fed to React's client.
 *
 * The status is not what decides, the content type is. A route that resolved
 * to its not-found or error boundary is answered with a 404 or a 500 *and a
 * payload*, and that payload is the page to show; what is not a payload — a
 * static host's `404.html` for a file it does not have, a middleware's own
 * refusal — is a document, whatever its status.
 */
export async function fetchFlight(
  url     : string,
  options?: FlightFetchOptions,
): Promise<FetchedFlight> {
  // Outside the `try` below, which answers every failure to fetch with a
  // document load: too old a React is not a network failure, and a navigation
  // that quietly reloaded the page would hide it.
  requireServerComponentsReact(ENTRY);
  const first = loadsStarted;
  // With the page's build, so a server on another one refuses the request
  // rather than answering with a payload that names chunks this page does not
  // have. The refusal is not a payload, so it becomes a document load below.
  const headers = new Headers(withDeployment({ accept: FLIGHT_CONTENT_TYPE }));
  const interceptedFrom = options?.interceptedFrom;
  if (interceptedFrom != null) {
    headers.set(INTERCEPTED_FROM_HEADER, interceptedFrom);
  }
  if (options?.notFound === true) {
    headers.set(NOT_FOUND_HEADER, "1");
  }
  let response: Response;
  try {
    response = await fetch(flightUrl(url), {
      credentials: "same-origin",
      headers,
    });
  } catch {
    // A request that could not be made or followed: a dropped connection, or a
    // redirect to another origin — a sign-in page — which `fetch` may not
    // follow without CORS. The browser can still load the document, and a
    // top-level navigation follows any redirect, so that is what the router
    // does rather than leave the click doing nothing.
    return { kind: "document", url };
  }
  const landed = new URL(response.url, window.location.href);
  const document = documentPathOf(landed.pathname);
  const type = response.headers.get("content-type") ?? "";
  // A payload file a static host could not type (#1495) is taken for what it
  // is only after its first bytes say so; see [`untypedPayload`].
  const payload =
    landed.origin === window.location.origin && document != null
      ? type.startsWith(FLIGHT_CONTENT_TYPE)
        ? response
        : await untypedPayload(response, type)
      : null;
  if (payload == null || document == null) {
    void response.body?.cancel().catch(() => {});
    // The URL the reader asked for when the redirect did not end on a payload,
    // rather than the one it ended on. A middleware that answered with its
    // sign-in page wrote a `next=` naming the payload URL; loading the document
    // URL lets it see the document and name that instead.
    return { kind: "document", url: document == null ? url : `${document}${landed.search}` };
  }
  return {
    kind         : "flight",
    url          : `${document}${landed.search}`,
    root         : createFromFetch(Promise.resolve(payload)),
    modulesLoaded: clientModulesLoaded(first),
  };
}

/** The types a host sends for a file it does not know, or no type at all. */
const UNTYPED: $ReadOnlyArray<string> = Object.freeze([
  "",
  "application/octet-stream",
  "binary/octet-stream",
]);

/** How far into a body to look for the first row before giving up. */
const SNIFF_LIMIT = 256;

/**
 * `response` as a payload, when a host served one without saying so.
 *
 * A prerendered page's payload is a file, `<route>/__uf.flight`, and a static
 * host that does not know the extension sends it with no `Content-Type` (the
 * Workers asset server, Pages) or as `application/octet-stream`. Refusing it
 * made every client navigation on such a host a full page load. The type
 * check is not dropped for it, it is replaced by one that cannot be fooled the
 * same way: the answer has to be a `200` for the payload URL itself (no
 * redirect — a sign-in page reached by one is what the type check is for),
 * untyped rather than typed as something else (`text/html` is a document,
 * whatever its bytes), and its first line has to be a Flight row, `<hex id>:`.
 * Anything else answers `null` and the router loads the document, as before.
 *
 * The bytes read to decide are put back in front of the rest, so React reads
 * the whole payload.
 */
async function untypedPayload(response: Response, type: string): Promise<Response | null> {
  const media = type.split(";")[0].trim().toLowerCase();
  if (!UNTYPED.includes(media) || response.status !== 200 || response.redirected) return null;
  const body = response.body;
  if (body == null) return null;
  const reader = body.getReader();
  const read: Array<Uint8Array> = [];
  let seen = "";
  const decoder = new TextDecoder();
  while (!seen.includes("\n") && seen.length < SNIFF_LIMIT) {
    const step = await reader.read();
    if (step.done === true) break;
    read.push(step.value);
    seen += decoder.decode(step.value, { stream: true });
  }
  if (!/^[0-9a-f]+:/i.test(seen)) {
    void reader.cancel().catch(() => {});
    return null;
  }
  const replayed = new ReadableStream({
    start(controller) {
      for (const chunk of read) controller.enqueue(chunk);
    },
    async pull(controller) {
      const step = await reader.read();
      if (step.done === true) controller.close();
      else controller.enqueue(step.value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
  const headers = new Headers(response.headers);
  headers.set("content-type", FLIGHT_CONTENT_TYPE);
  return new Response(replayed, { status: 200, headers });
}
