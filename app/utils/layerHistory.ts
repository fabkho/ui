import type { Router } from 'vue-router'

/**
 * Pure parts of the addressable UI-layer history (composables/useBackDismiss.ts):
 * marker validation, per-document token and expected-address matching, cold-boot
 * normalization, dead-Forward promotion and the bounded stale-marker skip. No DOM
 * or Vue state here, so the rules can be tested directly.
 */

/** Marks a layer's history entry with its depth (1 for the first layer). */
export const LAYER_KEY = 'uiLayer'
/** The per-document stack token of an addressable layer marker. */
export const LAYER_ID_KEY = 'uiLayerId'
/** The address the layer displays while open. */
export const LAYER_HREF_KEY = 'uiLayerHref'
/** How many stale ancestor entries the same document will step over one at a time. */
export const MAX_STALE_SKIPS = 20

type StateRecord = Record<string, unknown>

export type LayerMarker = {
  /** Depth of the layer entry, 1 for the first layer over the page. */
  level: number
  /** Present on addressable layers: the document that pushed the marker. */
  token?: string
  /** Present on addressable layers: the address the layer displays. */
  href?: string
}

export type LiveMarkerContext = {
  token: string
  expectedHrefs: readonly (string | undefined)[]
  baseState: StateRecord | null
  baseHref: string | null
  /** `location.href` now. */
  displayedHref: string
  /** `location.origin`. */
  origin: string
  /** Base path passed to `createWebHistory(base)`; router paths exclude it. */
  basePath?: string
  entryCount: number
}

export type ColdStateEnvironment = {
  /** Base path passed to `createWebHistory(base)`. */
  basePath: string
  pathname: string
  search: string
  hash: string
  displayedHref: string
  origin: string
}

export type ColdStateResult =
  | { kind: 'none' }
  /** A layer marker that may not be promoted: only its layer keys come off. */
  | { kind: 'strip'; state: StateRecord }
  /** An address marker whose address matches the displayed page: the page becomes a clean router entry. */
  | { kind: 'promote'; state: StateRecord }

function isStateRecord(value: unknown): value is StateRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function recordOf(state: unknown): StateRecord | null {
  return isStateRecord(state) ? state : null
}

export function layerDepth(state: unknown): number {
  const record = recordOf(state)
  const value = record?.[LAYER_KEY]
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 ? value : 0
}

export function layerMarkerInfo(state: unknown): LayerMarker | null {
  const record = recordOf(state)
  if (!record) return null
  const level = record[LAYER_KEY]
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1) return null
  const token = record[LAYER_ID_KEY]
  const href = record[LAYER_HREF_KEY]
  return {
    level,
    token: typeof token === 'string' ? token : undefined,
    href: typeof href === 'string' ? href : undefined,
  }
}

/** A same-origin path with no scheme or protocol-relative prefix. */
export function isInternalLayerPath(raw: unknown): raw is string {
  return (
    typeof raw === 'string' &&
    raw.startsWith('/') &&
    !raw.startsWith('//') &&
    !raw.includes('://') &&
    !raw.includes('\\') &&
    !/[\u0000-\u001F\u007F]/.test(raw)
  )
}

/**
 * Resolves a layer's requested address against the app's router. Only an internal
 * path (path, query, hash; no origin) that matches a real route becomes an address;
 * anything else is absent and the layer keeps the legacy same-address entry.
 */
export function resolveLayerHref(raw: unknown, router: Pick<Router, 'resolve'> | null | undefined): string | undefined {
  if (!router || !isInternalLayerPath(raw)) return undefined
  try {
    const resolved = router.resolve(raw)
    if (!resolved.matched.length || !isInternalLayerPath(resolved.fullPath)) return undefined
    return resolved.fullPath
  } catch {
    return undefined
  }
}

/**
 * Whether `href` is the same full address as the one the browser displays.
 * Router paths exclude the history base (`createWebHistory('/app/')` still has
 * `router.resolve('/book/K1').fullPath === '/book/K1'`), so an internal path is
 * also compared with the base prefix added.
 */
export function sameLayerAddress(href: string, displayedHref: string, origin: string, basePath = '/'): boolean {
  try {
    const target = new URL(href, origin).href
    if (target === displayedHref) return true
    const trimmed = basePath.replace(/^\/+|\/+$/g, '')
    if (!trimmed || !isInternalLayerPath(href)) return false
    return new URL(`/${trimmed}${href}`, origin).href === displayedHref
  } catch {
    return false
  }
}

/** The nearest address override below this level, never the base address. */
export function inheritLayerHref(
  level: number,
  ownHref: string | undefined,
  expectedHrefs: readonly (string | undefined)[],
): string | undefined {
  if (ownHref) return ownHref
  for (let index = level - 2; index >= 0; index--) {
    const inherited = expectedHrefs[index]
    if (inherited) return inherited
  }
  return undefined
}

/** A clean copy of an entry's state without the layer-only keys. */
export function stripLayerKeys(state: StateRecord): StateRecord {
  const clean = { ...state }
  delete clean[LAYER_KEY]
  delete clean[LAYER_ID_KEY]
  delete clean[LAYER_HREF_KEY]
  return clean
}

/**
 * The state pushed for a layer at `level`: the page's router fields and unrelated
 * keys, no stale layer keys, plus this marker. `address` is absent for a legacy
 * same-address copy.
 */
export function markerState(
  baseState: StateRecord | null | undefined,
  level: number,
  address?: { token: string; href: string },
): StateRecord {
  const state = stripLayerKeys(isStateRecord(baseState) ? baseState : {})
  state[LAYER_KEY] = level
  if (address) {
    state[LAYER_ID_KEY] = address.token
    state[LAYER_HREF_KEY] = address.href
  }
  return state
}

function markerPlaceMatches(state: StateRecord, baseState: StateRecord | null): boolean {
  return Boolean(baseState) && typeof state.position === 'number' && state.position === baseState!.position && state.current === baseState!.current
}

/**
 * Whether a popstate landed on a live marker of this document: its token, level
 * and router place agree, its expected address matches this layer, and the
 * browser displays that address. A legacy same-address copy below an address
 * override (for example Search under Book) is live when it carries no token or
 * address and the displayed URL is the base entry's.
 */
export function isLiveLayerMarker(state: StateRecord, info: LayerMarker, context: LiveMarkerContext): boolean {
  if (!context.baseState) return false
  if (info.level < 1 || info.level > context.entryCount) return false
  if (!markerPlaceMatches(state, context.baseState)) return false
  const expected = context.expectedHrefs[info.level - 1]
  if (expected) {
    if (info.token !== context.token || info.href !== expected) return false
    return sameLayerAddress(expected, context.displayedHref, context.origin, context.basePath)
  }
  if (info.token !== undefined || info.href !== undefined) return false
  return context.baseHref !== null && context.displayedHref === context.baseHref
}

/** A marker naming an address the browser is not displaying must not promote or open anything. */
export function isUntrustedLayerMarker(
  info: LayerMarker | null,
  displayedHref: string,
  origin: string,
  basePath = '/',
): boolean {
  return Boolean(info && info.href !== undefined && !sameLayerAddress(info.href, displayedHref, origin, basePath))
}

/** A pathname relative to the router's base path (base may be `/`, `/app` or `/app/`). */
export function pathWithoutBase(pathname: string, basePath: string): string {
  const trimmed = basePath.replace(/^\/+|\/+$/g, '')
  if (!trimmed) return pathname
  const normalizedBase = `/${trimmed}/`
  return pathname.startsWith(normalizedBase) ? pathname.slice(normalizedBase.length - 1) : pathname
}

function underlyingAddress(state: StateRecord, actual: string): string {
  return isInternalLayerPath(state.current) && !state.current.startsWith('//') ? state.current : actual
}

/**
 * Cold-boot normalization, before `createWebHistory(base)` reads `history.state`.
 * An address marker matching the displayed URL promotes that URL to a clean
 * router entry (current = actual router path, back = verified underlying route,
 * position reconciled by the layer depth) and strips only the layer keys. A
 * legacy same-address copy only loses the layer keys. An address marker that
 * does not match the displayed URL is refused and loses the layer keys.
 */
export function normalizeColdState(state: unknown, env: ColdStateEnvironment): ColdStateResult {
  const record = recordOf(state)
  const info = layerMarkerInfo(record)
  if (!record || !info) return { kind: 'none' }

  if (info.href !== undefined) {
    if (!sameLayerAddress(info.href, env.displayedHref, env.origin, env.basePath)) {
      return { kind: 'strip', state: stripLayerKeys(record) }
    }
    const actual = pathWithoutBase(env.pathname, env.basePath) + env.search + env.hash
    const clean = stripLayerKeys(record)
    clean.current = actual
    clean.back = underlyingAddress(record, actual)
    clean.replaced = true
    if (typeof record.position === 'number') clean.position = record.position + info.level
    return { kind: 'promote', state: clean }
  }
  return { kind: 'strip', state: stripLayerKeys(record) }
}

/**
 * The clean router state for an entry whose layer is gone (Forward onto a dead
 * marker): visible URL as `current`, underlying route as `back`, position moved
 * past the layer depth. Unrelated keys (scroll included) stay.
 */
export function promotedPageState(
  state: StateRecord,
  level: number,
  actualPath: string,
  fallbackPosition: number,
): StateRecord {
  const clean = stripLayerKeys(state)
  clean.current = actualPath
  clean.back = isInternalLayerPath(state.current) && !state.current.startsWith('//') ? state.current : null
  clean.forward = state.forward ?? null
  clean.replaced = true
  clean.position = (typeof state.position === 'number' ? state.position : fallbackPosition) + level
  return clean
}

/** One bounded stale-marker skip step: false once `MAX_STALE_SKIPS` steps were taken. */
export function staleSkipStep(skipped: number): { skip: boolean; skipped: number } {
  if (skipped >= MAX_STALE_SKIPS) return { skip: false, skipped: 0 }
  return { skip: true, skipped: skipped + 1 }
}
/** What a per-document token needs from `crypto`; both members are optional (old WebViews, test shims). */
export type DocumentTokenCrypto = {
  randomUUID?: unknown
  getRandomValues?: (array: Uint8Array) => Uint8Array
}

/**
 * The per-document layer stack token. `randomUUID` is used only when it really is a function (an insecure context or
 * an old WebView can expose the name without it), else 16 random bytes from `getRandomValues` as hex, else the
 * timestamp/Math.random fallback — never a throw from a missing or refusing crypto object.
 */
export function createDocumentToken(
  cryptoSource: DocumentTokenCrypto | undefined = typeof globalThis !== 'undefined'
    ? (globalThis.crypto as DocumentTokenCrypto | undefined)
    : undefined,
): string {
  if (cryptoSource && typeof cryptoSource.randomUUID === 'function') {
    try {
      const token = (cryptoSource.randomUUID as () => unknown)()
      if (typeof token === 'string' && token) return token
    } catch {
      // A crypto object that throws falls through to getRandomValues, then to the fallback.
    }
  }
  if (cryptoSource && typeof cryptoSource.getRandomValues === 'function') {
    try {
      const bytes = new Uint8Array(16)
      cryptoSource.getRandomValues(bytes)
      let hex = ''
      for (const byte of bytes) hex += byte.toString(16).padStart(2, '0')
      return `ui-${hex}`
    } catch {
      // Same as above: the fallback always answers.
    }
  }
  return `ui-${Date.now()}-${Math.random().toString(36).slice(2)}`
}
