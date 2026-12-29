import type { MaybeRefOrGetter } from 'vue'
import type { RouteLocationNormalized, Router, RouterHistory } from 'vue-router'
import {
  inheritLayerHref,
  isLiveLayerMarker,
  isUntrustedLayerMarker,
  LAYER_HREF_KEY,
  LAYER_ID_KEY,
  layerDepth,
  layerMarkerInfo,
  markerState,
  normalizeColdState,
  pathWithoutBase,
  promotedPageState,
  recordOf,
  resolveLayerHref,
  staleSkipStep,
  stripLayerKeys,
} from '../utils/layerHistory'

/**
 * The system Back closes what is open on top of the page — a sheet, a dialog,
 * the search — instead of leaving the page (#62): Android's
 * back gesture and button, the browser's Back, iOS's edge swipe in a Safari
 * tab. Each open layer has a history entry of its own on top of the page's,
 * a copy of the page's entry (same address, same router state) marked with its
 * depth, so Back lands on the layer below and only closes the top one.
 *
 * - Closing a layer any other way (Cancel, the scrim, a swipe, Escape) takes
 *   its entry off again, so no Back is ever spent on something already gone.
 *   One layer closing as another opens (Progress → Finish) reuses the entry.
 * - Every change of page closes the sheets, dialogs and the menu: a page they
 *   were opened on never shows them on the next one. Before the router moves
 *   (a link, `router.push`/`replace`/`back`), the layers' entries come off
 *   first, so the page's history is exactly what it would be without them.
 *   The search (`keepOnRouteChange`) keeps its own rule (SearchOverlay.vue)
 *   and, if it stays open, gets a fresh entry on the new page.
 *
 * The router never sees a Back that only closes a layer: this module's
 * `popstate` listener is added before the router's own (`listenForBack`, from
 * router.options.ts), so it runs first and stops it.
 *
 * Nor does it see a Back off an entry another part of the page keeps for a
 * layer of its own: Regal's row (ShelfRow) pushes a copy of the page's entry
 * while a Book is broken out of it and puts the Book back on its popstate.
 * Landing on an entry with the router's own place and address is no change of
 * page, so the router is told to let that popstate pass (`pauseListeners`):
 * no navigation from /profile to /profile, no guards, no loading indicator.
 * The same when the row stands in a sheet (Home's "Read in 2026"): its entry
 * sits on top of the sheet's, so a Back puts the Book back first and the next
 * one closes the sheet.
 *
 * - Addressable layers (opt-in `layerHref`): instead of copying the page's
 *   address, the layer's entry displays its own router-resolved internal address
 *   (`/book/K?with=…`) while the router still sits on the page below. Its state
 *   keeps the base entry's router fields (`current`, `position`, `back`, …) and
 *   unrelated keys, plus the marker depth, a per-document token and the expected
 *   address. Children inherit the nearest address override. A layer shown over
 *   `/library` therefore keeps that page, its DOM and scroll, while the URL and
 *   a reload show the Book page. A reload normally loses the layer: the base
 *   history factory (`normalizeColdEntry`) turns the marked entry into a clean
 *   page entry at its visible address before `createWebHistory` reads it.
 *   Forward onto a marker whose layer is gone promotes it to that clean page
 *   without a second navigation; a stale marker from an older document is
 *   skipped one verified entry at a time (bounded) or promoted when it names
 *   the displayed page. A marker naming another address is untrusted and only
 *   loses its layer keys. Layers without a valid `layerHref` keep the legacy
 *   same-address copies (`layerHref` is a router path only; no origin, never
 *   arbitrary URLs).
 */
type Entry = {
  close: () => void
  keepOnRouteChange: boolean
  /** Nearest layer address override for this layer, as a router path getter. */
  layerHref?: () => string | undefined
}

/** Options of `useBackDismiss`: page-route retention and the opt-in layer address. */
export type BackDismissOptions = {
  /** A change of page does not close this layer (the search has its own rule). */
  keepOnRouteChange?: boolean
  /**
   * Router-resolved internal destination displayed while the layer is open
   * (`/book/K?with=member`). Invalid or missing values keep the legacy
   * same-address entry.
   */
  layerHref?: MaybeRefOrGetter<string | undefined>
}

/** The open layers, in the order they opened. */
const entries: Entry[] = []
/** How many layer entries are on top of the page's entry, as far as this module has asked for. */
let depth = 0
/** The page's own entry (its state and address), copied for each layer's entry. */
let base: { state: Record<string, unknown> | null; href: string } | null = null
/** Popstates this module caused itself and swallows. */
let pending = 0
/**
 * Where the router is moving (from this module's first guard to that
 * navigation's `afterEach`): no entries are added meanwhile. A navigation
 * cancelled by a newer one gets its `afterEach` while the newer one still runs,
 * so only the one this names clears it.
 */
let navigatingTo: RouteLocationNormalized | null = null
/** A traversal of the router's own (`router.back()`, or undoing a refused Back) is on its way: its popstate belongs to the router. */
let routerTraversal = false
let routerTraversalTimer: ReturnType<typeof setTimeout> | undefined
/** What waits for this module's own traversals to land. */
let waiting: (() => void)[] = []
let scheduled = false
let installed: Router | null = null
/** The router's history (router.options.ts, `keepsForeignLayers`). */
let routerHistory: RouterHistory | null = null
let listening = false
let watchdog: ReturnType<typeof setTimeout> | undefined

/** Per-document stack token (never serialized beyond its own history markers). */
const docToken =
  typeof globalThis.crypto !== 'undefined' && 'randomUUID' in globalThis.crypto
    ? globalThis.crypto.randomUUID()
    : `ui-${Date.now()}-${Math.random().toString(36).slice(2)}`
/** Expected address per live layer level (1-based; index 0 is layer 1). */
const expectedHrefs: (string | undefined)[] = []
/** Stepping over stale markers from an older document, one entry at a time. */
let skipTraversal = false
let skipCount = 0
/** A popstate this module synthesized to hand a clean state to the router. */
let syntheticPop = false
/** A popstate result is being repaired after a foreign entry; the router's own listener fires again. */
let repairTimer: ReturnType<typeof setTimeout> | undefined

/** Runs `fn` once no traversal of this module's own is on its way. */
function whenSettled(fn: () => void) {
  if (pending === 0) fn()
  else waiting.push(fn)
}

function settle() {
  clearTimeout(watchdog)
  const run = waiting
  waiting = []
  for (const fn of run) fn()
}

/** A traversal that never fired its popstate (nothing to go back to) must not hold everything up. */
function expectPopstate() {
  pending++
  clearTimeout(watchdog)
  watchdog = setTimeout(() => {
    pending = 0
    settle()
    schedule()
  }, 1000)
}

/** The router's own traversal is on its way; like ours, it may never fire (nothing to go back to). */
function expectRouterTraversal() {
  routerTraversal = true
  clearTimeout(routerTraversalTimer)
  routerTraversalTimer = setTimeout(() => {
    routerTraversal = false
    schedule()
  }, 1000)
}

function urlOfHref(href: string): string {
  // Router paths exclude the history base; the layer's address is pushed under it.
  const trimmed = (routerHistory?.base ?? '/').replace(/^\/+|\/+$/g, '')
  const path = trimmed && href.startsWith('/') ? `/${trimmed}${href}` : href
  return new URL(path, window.location.origin).href
}

/** The router path of the address the browser displays (base path removed, matched fullPath when known). */
function visibleRouterPath(): string {
  const path = pathWithoutBase(window.location.pathname, routerHistory?.base ?? '/')
  const raw = path + window.location.search + window.location.hash
  if (!installed) return raw
  try {
    const resolved = installed.resolve(raw)
    if (resolved.matched.length) return resolved.fullPath
  } catch {}
  return raw
}

/** The nearest address override for this layer (own, else inherited below; never reset to base). */
function desiredHrefFor(level: number, entry: Entry): string | undefined {
  const own = resolveLayerHref(entry.layerHref?.(), installed)
  return inheritLayerHref(level, own, expectedHrefs)
}

function liveMarkerContext() {
  return {
    token: docToken,
    expectedHrefs,
    baseState: base?.state ?? null,
    baseHref: base?.href ?? null,
    displayedHref: window.location.href,
    origin: window.location.origin,
    basePath: routerHistory?.base ?? '/',
    entryCount: entries.length,
  }
}

/** Brings the layer entries in line with the open layers. */
function reconcile() {
  scheduled = false
  if (pending > 0 || navigatingTo || routerTraversal) return
  const want = entries.length
  if (want > depth) {
    if (depth === 0) base = { state: recordOf(history.state), href: window.location.href }
    for (let level = depth + 1; level <= want; level++) {
      const entry = entries[level - 1]!
      const href = desiredHrefFor(level, entry)
      expectedHrefs[level - 1] = href
      if (href) {
        history.pushState(markerState(base?.state, level, { token: docToken, href }), '', urlOfHref(href))
      } else {
        // Legacy same-address copy (no token, no address).
        history.pushState(markerState(base?.state, level), '', '')
      }
    }
    depth = want
  } else if (want < depth) {
    const by = want - depth
    depth = want
    expectedHrefs.length = want
    expectPopstate()
    history.go(by)
  } else if (want > 0 && want === depth) {
    // Address changed at unchanged depth (edition replace, layer replacement).
    reconcileAddress()
  }
}

/**
 * Updates the top marker's address with replaceState when its layerHref changes
 * at unchanged depth (edition replace, Book B). While a child is above, the
 * change queues until the owning layer is exposed again; a closed layer is
 * ignored. The entry, depth and token stay the same.
 */
function reconcileAddress() {
  if (!base || depth < 1 || depth !== entries.length) return
  const level = depth
  const entry = entries[level - 1]!
  const own = resolveLayerHref(entry.layerHref?.(), installed)
  if (!own || own === expectedHrefs[level - 1]) return
  const state = recordOf(history.state)
  if (!state || layerDepth(state) !== level || state[LAYER_ID_KEY] !== docToken) return
  try {
    history.replaceState({ ...state, [LAYER_HREF_KEY]: own }, '', urlOfHref(own))
    expectedHrefs[level - 1] = own
  } catch {
    // The marker stays on its previous address; a later change retries.
  }
}

function schedule() {
  if (scheduled) return
  scheduled = true
  void nextTick(reconcile)
}

/** Closes the layers a change of page closes, top-most first. */
function closeForRouteChange() {
  for (const entry of [...entries].reverse()) if (!entry.keepOnRouteChange) entry.close()
}

/** Strips a rejected marker's layer keys from the current entry without navigating. */
function stripMarkerEntry(state: Record<string, unknown>) {
  try {
    history.replaceState(stripLayerKeys(state), '', window.location.href)
  } catch {}
}

/**
 * Promotes a departed/stale address marker to a clean router entry at its visible
 * URL. The browser already moved; only the entry's state is normalized, then the
 * same popstate is delivered to the router's own history listener carrying the
 * clean state (no second navigation, no `router.replace` overwriting position/back).
 */
function promoteMarker(event: PopStateEvent, state: Record<string, unknown>, info: { level: number }): boolean {
  const clean = promotedPageState(state, info.level, visibleRouterPath(), history.length - 1)
  try {
    history.replaceState(clean, '', window.location.href)
  } catch {
    return false
  }
  let patched = false
  try {
    Object.defineProperty(event, 'state', { configurable: true, value: clean })
    patched = (event as PopStateEvent).state === clean
  } catch {}
  depth = 0
  expectedHrefs.length = 0
  base = null
  if (patched) {
    // Let the router's history listener process this same popstate with the clean state.
    schedule()
    return true
  }
  event.stopImmediatePropagation()
  syntheticPop = true
  try {
    window.dispatchEvent(new PopStateEvent('popstate', { state: clean }))
  } finally {
    syntheticPop = false
  }
  schedule()
  return true
}

/**
 * The router's own popstate handler updates its internal location/state even when
 * paused. With an address marker that would cache the marker's URL/state for later
 * `router.push()`. Put its internal view back on the base entry after the event,
 * while the native entry keeps the marker and its address. A macrotask, not a
 * microtask: Chromium runs a microtask checkpoint between popstate listeners.
 */
function repairForeignRouterState(state: Record<string, unknown>) {
  const router = installed
  const historyRouter = routerHistory
  const baseAtLanding = base
  if (!router || !historyRouter || !baseAtLanding) return
  const markerUrl = window.location.href
  const markerStateNow = { ...state }
  const cleanBase = { ...(baseAtLanding.state ?? {}) }
  const basePath =
    typeof baseAtLanding.state?.current === 'string' ? baseAtLanding.state.current : router.currentRoute.value.fullPath
  const expectedLevel = depth
  clearTimeout(repairTimer)
  repairTimer = setTimeout(() => {
    if (depth !== expectedLevel || base !== baseAtLanding || window.location.href !== markerUrl) return
    try {
      history.replaceState(cleanBase, '', markerUrl)
      historyRouter.replace(basePath)
      history.replaceState(markerStateNow, '', markerUrl)
    } catch {}
  }, 0)
}

function onPopState(event: PopStateEvent) {
  if (syntheticPop) return
  if (pending > 0) {
    // One of this module's own traversals has landed.
    event.stopImmediatePropagation()
    pending--
    if (pending === 0) settle()
    schedule()
    return
  }
  const state = recordOf(event.state)
  const info = layerMarkerInfo(state)

  if (skipTraversal) {
    // Bounded, marked stale-chain skip: only walk one step at a time while landing on a marker that
    // is not a live marker of this document. A live marker is handled by the normal rules below.
    if (!state || !info || isLiveLayerMarker(state, info, liveMarkerContext())) {
      skipTraversal = false
      skipCount = 0
    } else {
      event.stopImmediatePropagation()
      if (isUntrustedLayerMarker(info, window.location.href, window.location.origin, routerHistory?.base ?? '/')) stripMarkerEntry(state)
      const step = staleSkipStep(skipCount)
      if (!step.skip) {
        skipTraversal = false
        skipCount = 0
        schedule()
        return
      }
      skipCount = step.skipped
      history.back()
      return
    }
  }

  if (routerTraversal) {
    // The router's own: it sees it (it may be waiting to ignore it).
    clearTimeout(routerTraversalTimer)
    routerTraversal = false
    if (state && info && isLiveLayerMarker(state, info, liveMarkerContext()) && info.level !== depth) {
      depth = info.level
      schedule()
    }
    return
  }

  // 1. A live marker of this document: token + level + router place + expected address + displayed URL.
  if (state && info && isLiveLayerMarker(state, info, liveMarkerContext())) {
    if (info.level === depth) {
      // Landing on the entry directly below a foreign entry (Regal's row over a layer): let the
      // router pause and the foreign owner answer, and repair the router's cached internal state.
      routerHistory?.pauseListeners()
      repairForeignRouterState(state)
      return
    }
    event.stopImmediatePropagation()
    if (info.level < depth) {
      depth = info.level
      for (const entry of entries.slice(info.level).reverse()) entry.close()
    } else {
      // Forward onto an entry whose layer is already open / out of step: reconcile off it.
      depth = info.level
    }
    schedule()
    return
  }

  // 2. A marker naming another address than the browser displays is untrusted: strip its layer keys
  //    without navigating, closing anything or opening a sheet.
  if (state && info && isUntrustedLayerMarker(info, window.location.href, window.location.origin, routerHistory?.base ?? '/')) {
    event.stopImmediatePropagation()
    stripMarkerEntry(state)
    schedule()
    return
  }

  // 3. Stale marker from a previous document (reload/restored entry): its token is absent or differs.
  if (state && info && info.token !== docToken) {
    if (info.href !== undefined) {
      // The address matches the displayed URL (untrusted already rejected). Already on the page this
      // stale ancestor displays: skip it one entry at a time; otherwise Forward promotes it clean.
      let markerPath = info.href
      try {
        const resolved = installed?.resolve(info.href)
        if (resolved?.matched.length) markerPath = resolved.fullPath
      } catch {}
      if (installed?.currentRoute.value.fullPath === markerPath) {
        event.stopImmediatePropagation()
        skipTraversal = true
        skipCount = 0
        history.back()
        return
      }
      if (!promoteMarker(event, state, info)) event.stopImmediatePropagation()
      return
    }
    // Stale legacy same-address copy: strip the marker and step back off it.
    event.stopImmediatePropagation()
    stripMarkerEntry(state)
    skipTraversal = true
    skipCount = 0
    history.back()
    return
  }

  // 4. Same-document marker that is not live (departed layer reached by Forward). An address marker
  //    with its displayed address becomes a clean page entry; a legacy marker steps back off.
  if (state && info && info.token === docToken) {
    if (info.href !== undefined) {
      // Let the router's listener process the same popstate with the promoted clean state.
      if (!promoteMarker(event, state, info)) {
        event.stopImmediatePropagation()
        schedule()
      }
    } else {
      event.stopImmediatePropagation()
      stripMarkerEntry(state)
      skipTraversal = true
      skipCount = 0
      history.back()
    }
    return
  }

  const level = layerDepth(state)
  // This page's own entry or one of its layers' entries: the address, the router's place in the
  // history and the route the router is on all agree.
  const onPage =
    base !== null &&
    window.location.href === base.href &&
    state?.position === base.state?.position &&
    state?.current === installed?.currentRoute.value.fullPath

  if (level === 0 && depth === 0 && entries.length === 0 && onRouterEntry(state)) {
    // A copy of the router's own entry that another part of the page keeps (Regal's row while a Book
    // is broken out of it): Back off it, or Forward onto it, is no change of page. The router takes
    // note of the entry and lets the popstate pass; the part that pushed it answers it.
    routerHistory!.pauseListeners()
    return
  }
  if (depth > 0 && level === depth && onRouterEntry(state)) {
    // The same over an open layer (Regal's row in a sheet): Back off the entry the row keeps on top
    // of the sheet's lands on the sheet's own. That closes nothing, and is not this module's to
    // answer: the router lets it pass, the row puts its Book back, and the next Back closes the sheet.
    routerHistory!.pauseListeners()
    return
  }
  if (!onPage || (level === 0 && depth === 0)) {
    // Another page (or the router's own entry): the router takes it, and the page's layers close.
    if (!onPage) base = null
    if (depth > 0 || entries.length) {
      depth = 0
      expectedHrefs.length = 0
      closeForRouteChange()
    }
    return
  }
  // Back (or Forward) between the page and its layers: no page change.
  event.stopImmediatePropagation()
  if (level < depth) {
    depth = level
    for (const entry of entries.slice(level).reverse()) entry.close()
  } else depth = level // Forward onto an entry whose layer is gone: reconcile goes back off it.
  schedule()
}

/** Whether a popstate lands on an entry with the router's own place in the history and address. */
function onRouterEntry(state: Record<string, unknown> | null): boolean {
  const current = routerHistory?.state
  return (
    !!routerHistory &&
    !!current &&
    typeof state?.position === 'number' &&
    state.position === current.position &&
    state.current === routerHistory.location
  )
}

/**
 * The router's history, handed over as router.options.ts creates it, so a Back
 * off an entry another part of the page keeps (onto the router's own) can pass
 * the router by (`onRouterEntry`).
 */
export function keepsForeignLayers(history: RouterHistory): RouterHistory {
  routerHistory = history
  return history
}

/**
 * Base-history cold normalization: called once before `createWebHistory(base)`
 * reads `history.state` (router.options.ts; a plugin runs too late). An address
 * marker whose address matches the displayed URL promotes that URL to a clean
 * router entry: `current` is the actual router path, `back` the verified page
 * below, `position` moved past the layer depth; only the layer keys come off.
 * A legacy same-address marker only loses its layer keys, and an address marker
 * naming another address is refused the same way. Returns whether the entry was
 * changed; a `replaceState` refusal leaves the page exactly as it was. Never
 * runs on `pageshow`/BFCache, only at history creation.
 */
export function normalizeColdEntry(basePath: string): boolean {
  if (typeof window === 'undefined') return false
  let state: unknown
  try {
    state = history.state
  } catch {
    return false
  }
  const result = normalizeColdState(state, {
    basePath,
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
    displayedHref: window.location.href,
    origin: window.location.origin,
  })
  if (result.kind === 'none') return false
  try {
    history.replaceState(result.state, '', window.location.href)
    return true
  } catch {
    return false
  }
}

/**
 * Starts listening for Back. Called before the router creates its history, so
 * this listener runs before the router's and a Back that only closes a layer
 * never reaches it (listeners run in the order they were added).
 */
export function listenForBack() {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener('popstate', onPopState)
}

function install(router: Router) {
  installed = router
  listenForBack()

  // A change of page closes the layers and takes their entries off first.
  router.beforeEach((to) => {
    navigatingTo = to
  })
  router.beforeResolve((to, from) => {
    if (to.fullPath !== from.fullPath) closeForRouteChange()
    if (depth === 0 && pending === 0) return
    return new Promise<void>((resolve) => {
      whenSettled(() => {
        if (depth > 0) {
          expectPopstate()
          history.go(-depth)
          depth = 0
          expectedHrefs.length = 0
        }
        whenSettled(resolve)
      })
    })
  })
  router.afterEach((to, from, failure) => {
    if (to !== navigatingTo) return
    navigatingTo = null
    if (!failure && to.fullPath !== from.fullPath) {
      // A new page: the old one's entries are history now.
      base = null
      depth = 0
      expectedHrefs.length = 0
      closeForRouteChange()
    }
    schedule()
  })
  router.onError((_error, to) => {
    if (to !== navigatingTo) return
    navigatingTo = null
    schedule()
  })

  // `router.back()` / `router.go(-n)` from a page with layers open: one
  // traversal past the layers' entries, so the router lands where it meant to.
  const routerHistory: RouterHistory = router.options.history
  const go = routerHistory.go.bind(routerHistory)
  routerHistory.go = (delta, triggerListeners) =>
    whenSettled(() => {
      if (delta < 0 && depth > 0) {
        const by = delta - depth
        depth = 0
        expectedHrefs.length = 0
        expectRouterTraversal()
        closeForRouteChange()
        go(by, triggerListeners)
      } else {
        // Undoing a refused Back (`triggerListeners` false) lands where the
        // router waits to ignore the popstate: it has to reach the router.
        if (triggerListeners === false) expectRouterTraversal()
        go(delta, triggerListeners)
      }
    })
}

/**
 * Lets the system Back close this layer while `open` is true. `close` is how
 * the layer closes itself (it may refuse, as a dialog does while its action
 * runs: then its entry goes back on). `keepOnRouteChange`: a change of page
 * does not close it (the search, which has its own rule). `layerHref`: optional
 * router-resolved internal destination displayed while open; absent/invalid
 * keeps the legacy same-address entry.
 */
export function useBackDismiss(
  open: MaybeRefOrGetter<boolean>,
  close: () => void,
  { keepOnRouteChange = false, layerHref }: BackDismissOptions = {},
) {
  if (!import.meta.client) return
  if (!installed) install(useRouter())
  const entry: Entry = { close, keepOnRouteChange, layerHref: layerHref ? () => toValue(layerHref) : undefined }

  function remove() {
    const index = entries.indexOf(entry)
    if (index === -1) return
    entries.splice(index, 1)
    schedule()
  }

  watch(
    () => toValue(open),
    (isOpen) => {
      if (isOpen && !entries.includes(entry)) {
        entries.push(entry)
        schedule()
      } else if (!isOpen) remove()
    },
    { immediate: true },
  )
  if (layerHref) {
    watch(
      () => toValue(layerHref),
      () => schedule(),
    )
  }
  onUnmounted(remove)
}
