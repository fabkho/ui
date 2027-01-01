import { describe, expect, it, vi } from 'vitest'
import {
  createDocumentToken,
  inheritLayerHref,
  isLiveLayerMarker,
  isUntrustedLayerMarker,
  LAYER_HREF_KEY,
  LAYER_ID_KEY,
  LAYER_KEY,
  layerMarkerInfo,
  MAX_STALE_SKIPS,
  markerState,
  normalizeColdState,
  pathWithoutBase,
  promotedPageState,
  resolveLayerHref,
  staleSkipStep,
  stripLayerKeys,
} from '../app/utils/layerHistory'

/**
 * Pure rules of the addressable layer history (useBackDismiss.ts): resolver and
 * validation, per-document token/level/expected-address matching, untrusted
 * rejection, cold normalization/promotion position and back reconciliation,
 * bounded stale skip and the legacy same-address marker.
 */

const origin = 'https://app.test'
const baseState = {
  current: '/library?filter=dune',
  position: 1,
  back: null,
  forward: null,
  scroll: { x: 0, y: 300 },
  unrelated: 'kept',
}
const bookHref = '/book/K1?with=m1'
const bookUrl = `${origin}${bookHref}`
const libraryUrl = `${origin}/library?filter=dune`

function addressMarker(overrides: Record<string, unknown> = {}) {
  return {
    ...baseState,
    [LAYER_KEY]: 1,
    [LAYER_ID_KEY]: 'doc-1',
    [LAYER_HREF_KEY]: bookHref,
    ...overrides,
  }
}

describe('resolveLayerHref', () => {
  const router = {
    resolve: vi.fn((raw: string) => {
      const query = raw.indexOf('?')
      const hash = raw.indexOf('#')
      const path = hash === -1 ? raw : raw.slice(0, hash)
      const fullPath = path.startsWith('/book/')
        ? `/book/K1${query === -1 ? '' : raw.slice(query, hash === -1 ? undefined : hash)}`
        : path
      return { matched: raw === '/missing' ? [] : [{}], fullPath }
    }),
  }

  it('resolves an internal path with query and hash to the router fullPath', () => {
    expect(resolveLayerHref('/book/K1?with=m1#top', router)).toBe('/book/K1?with=m1')
  })

  it('rejects external, protocol-relative, relative and malformed addresses', () => {
    for (const raw of [
      undefined,
      null,
      42,
      '',
      'book/K1',
      'https://evil.test/book/K1',
      '//evil.test/book/K1',
      '/\\evil.test/book/K1',
      '/book/K1\r\nX',
      '/book/K1://x',
    ]) {
      expect(resolveLayerHref(raw, router)).toBeUndefined()
    }
  })

  it('rejects a path that matches no route or whose resolver throws', () => {
    expect(resolveLayerHref('/missing', router)).toBeUndefined()
    const throwing = {
      resolve: () => {
        throw new Error('bad path')
      },
    }
    expect(resolveLayerHref('/book/K1', throwing)).toBeUndefined()
    expect(resolveLayerHref('/book/K1', null)).toBeUndefined()
  })
})

describe('live marker matching', () => {
  const context = {
    token: 'doc-1',
    expectedHrefs: [bookHref],
    baseState,
    baseHref: libraryUrl,
    displayedHref: bookUrl,
    origin,
    entryCount: 1,
  }

  it('accepts token + level + router place + expected address + displayed URL', () => {
    expect(isLiveLayerMarker(addressMarker(), layerMarkerInfo(addressMarker())!, context)).toBe(true)
  })

  it('rejects a wrong token, address, level, place or displayed URL', () => {
    const badMarker = (overrides: Record<string, unknown>) => {
      const state = addressMarker(overrides)
      return isLiveLayerMarker(state, layerMarkerInfo(state)!, context)
    }
    expect(badMarker({ [LAYER_ID_KEY]: 'other-doc' })).toBe(false)
    expect(badMarker({ [LAYER_HREF_KEY]: '/book/K2' })).toBe(false)
    expect(badMarker({ [LAYER_KEY]: 2 })).toBe(false)
    expect(badMarker({ position: 2 })).toBe(false)
    expect(badMarker({ current: '/profile' })).toBe(false)
    expect(isLiveLayerMarker(addressMarker(), layerMarkerInfo(addressMarker())!, { ...context, displayedHref: `${origin}/library?filter=dune` })).toBe(false)
    expect(isLiveLayerMarker(addressMarker(), layerMarkerInfo(addressMarker())!, { ...context, entryCount: 0 })).toBe(false)
    expect(isLiveLayerMarker(addressMarker(), layerMarkerInfo(addressMarker())!, { ...context, baseState: null })).toBe(false)
  })

  it('inherits the nearest address override for a child layer', () => {
    const child = addressMarker({ [LAYER_KEY]: 2, [LAYER_HREF_KEY]: bookHref })
    const childContext = {
      ...context,
      expectedHrefs: [bookHref, bookHref],
      entryCount: 2,
    }
    expect(isLiveLayerMarker(child, layerMarkerInfo(child)!, childContext)).toBe(true)
    expect(
      isLiveLayerMarker(addressMarker(), layerMarkerInfo(addressMarker())!, {
        ...context,
        displayedHref: `${origin}/app${bookHref}`,
        basePath: '/app/',
      }),
    ).toBe(true)
    expect(inheritLayerHref(2, undefined, [bookHref])).toBe(bookHref)
    expect(inheritLayerHref(3, undefined, [undefined, bookHref, bookHref])).toBe(bookHref)
    expect(inheritLayerHref(1, undefined, [bookHref])).toBeUndefined()
    expect(inheritLayerHref(2, '/book/K2', [bookHref])).toBe('/book/K2')
  })

  it('recognises a legacy same-address copy below an address override', () => {
    const legacy = {
      ...baseState,
      [LAYER_KEY]: 1,
    }
    const legacyContext = {
      ...context,
      expectedHrefs: [undefined, bookHref],
      displayedHref: libraryUrl,
      baseHref: libraryUrl,
      entryCount: 2,
    }
    expect(isLiveLayerMarker(legacy, layerMarkerInfo(legacy)!, legacyContext)).toBe(true)
    expect(isLiveLayerMarker({ ...legacy, [LAYER_ID_KEY]: 'doc-1' }, layerMarkerInfo({ ...legacy, [LAYER_ID_KEY]: 'doc-1' })!, legacyContext)).toBe(false)
    expect(isLiveLayerMarker(legacy, layerMarkerInfo(legacy)!, { ...legacyContext, displayedHref: bookUrl })).toBe(false)
    expect(isLiveLayerMarker({ ...baseState, [LAYER_KEY]: 1, [LAYER_HREF_KEY]: bookHref }, layerMarkerInfo({ ...baseState, [LAYER_KEY]: 1, [LAYER_HREF_KEY]: bookHref })!, legacyContext)).toBe(false)
  })
})

describe('untrusted markers', () => {
  it('flags a marker naming another address than the displayed one', () => {
    expect(isUntrustedLayerMarker({ level: 1, href: bookHref }, libraryUrl, origin)).toBe(true)
    expect(isUntrustedLayerMarker({ level: 1, href: bookHref }, bookUrl, origin)).toBe(false)
    expect(isUntrustedLayerMarker({ level: 1 }, libraryUrl, origin)).toBe(false)
    expect(isUntrustedLayerMarker(null, libraryUrl, origin)).toBe(false)
  })

  it('strips a cold address marker that does not match the displayed URL without promoting it', () => {
    const state = addressMarker({ [LAYER_ID_KEY]: 'evil', [LAYER_HREF_KEY]: bookHref, scroll: { x: 0, y: 12 } })
    const result = normalizeColdState(state, {
      basePath: '/',
      pathname: '/library',
      search: '?filter=dune',
      hash: '',
      displayedHref: libraryUrl,
      origin,
    })
    expect(result.kind).toBe('strip')
    if (result.kind !== 'strip') return
    expect(result.state).toEqual({ current: '/library?filter=dune', position: 1, back: null, forward: null, scroll: { x: 0, y: 12 }, unrelated: 'kept' })
    expect(result.state).not.toHaveProperty(LAYER_KEY)
    expect(result.state).not.toHaveProperty(LAYER_ID_KEY)
    expect(result.state).not.toHaveProperty(LAYER_HREF_KEY)
  })
})

describe('position and back reconciliation', () => {
  it('promotes a dead marker to a clean page entry at its visible URL', () => {
    const state = addressMarker({ forward: null, scroll: { x: 0, y: 300 } })
    const clean = promotedPageState(state, 1, bookHref, 7)
    expect(clean).toEqual({
      current: bookHref,
      back: '/library?filter=dune',
      forward: null,
      replaced: true,
      position: 2,
      scroll: { x: 0, y: 300 },
      unrelated: 'kept',
    })
    expect(clean).not.toHaveProperty(LAYER_KEY)
    expect(clean).not.toHaveProperty(LAYER_ID_KEY)
    expect(clean).not.toHaveProperty(LAYER_HREF_KEY)
    // The input state is not mutated.
    expect(state[LAYER_KEY]).toBe(1)
  })

  it('reconciles position by layer depth, including a nested child marker', () => {
    expect(promotedPageState(addressMarker({ [LAYER_KEY]: 2 }), 2, bookHref, 7).position).toBe(3)
    const withoutPosition: Record<string, unknown> = { ...baseState }
    delete withoutPosition.position
    expect(promotedPageState({ ...withoutPosition, [LAYER_KEY]: 1, [LAYER_HREF_KEY]: bookHref }, 1, bookHref, 5).position).toBe(6)
  })

  it('keeps unrelated state and nulls a non-internal back route', () => {
    const clean = promotedPageState(
      { ...baseState, current: '//evil.test/x', [LAYER_KEY]: 1, [LAYER_HREF_KEY]: bookHref, scroll: { x: 0, y: 40 } },
      1,
      bookHref,
      0,
    )
    expect(clean.back).toBeNull()
    expect(clean.scroll).toEqual({ x: 0, y: 40 })
    expect(clean.position).toBe(2)
  })

  it('promotes a cold address marker before the router reads state', () => {
    const state = addressMarker({ [LAYER_KEY]: 2, scroll: { x: 0, y: 300 } })
    const result = normalizeColdState(state, {
      basePath: '/',
      pathname: '/book/K1',
      search: '?with=m1',
      hash: '',
      displayedHref: bookUrl,
      origin,
    })
    expect(result.kind).toBe('promote')
    if (result.kind !== 'promote') return
    expect(result.state).toEqual({
      current: bookHref,
      back: '/library?filter=dune',
      position: 3,
      replaced: true,
      forward: null,
      scroll: { x: 0, y: 300 },
      unrelated: 'kept',
    })
    expect(result.state).not.toHaveProperty(LAYER_KEY)
    expect(result.state).not.toHaveProperty(LAYER_ID_KEY)
    expect(result.state).not.toHaveProperty(LAYER_HREF_KEY)
  })

  it('removes the router base path, query and hash from the promoted current path', () => {
    const state = addressMarker({ position: 1, [LAYER_HREF_KEY]: `${bookHref}#top` })
    const result = normalizeColdState(state, {
      basePath: '/app/',
      pathname: '/app/book/K1',
      search: '?with=m1',
      hash: '#top',
      displayedHref: `${origin}/app/book/K1?with=m1#top`,
      origin,
    })
    expect(result.kind).toBe('promote')
    if (result.kind !== 'promote') return
    expect(result.state.current).toBe('/book/K1?with=m1#top')
    expect(result.state.back).toBe('/library?filter=dune')
    expect(result.state.position).toBe(2)
    expect(pathWithoutBase('/app/book/K1', '/app/')).toBe('/book/K1')
    expect(pathWithoutBase('/book/K1', '/')).toBe('/book/K1')
  })

  it('falls back to the actual path when the underlying route is not internal', () => {
    const state = addressMarker({ current: 'https://evil.test/x' })
    const result = normalizeColdState(state, {
      basePath: '/',
      pathname: '/book/K1',
      search: '?with=m1',
      hash: '',
      displayedHref: bookUrl,
      origin,
    })
    expect(result.kind).toBe('promote')
    if (result.kind !== 'promote') return
    expect(result.state.back).toBe(bookHref)
  })
})

describe('stale skip and marker state', () => {
  it('bounds the stale ancestor skip to MAX_STALE_SKIPS steps', () => {
    let skipped = 0
    let steps = 0
    for (;;) {
      const step = staleSkipStep(skipped)
      if (!step.skip) break
      skipped = step.skipped
      steps++
    }
    expect(MAX_STALE_SKIPS).toBe(20)
    expect(steps).toBe(20)
    expect(skipped).toBe(20)
    const exhausted = staleSkipStep(MAX_STALE_SKIPS)
    expect(exhausted.skip).toBe(false)
    expect(exhausted.skipped).toBe(0)
  })

  it('pushes a marker that keeps the base router fields and unrelated keys without stale layer keys', () => {
    const baseWithStaleMarker = {
      ...baseState,
      [LAYER_KEY]: 1,
      [LAYER_ID_KEY]: 'old-doc',
      [LAYER_HREF_KEY]: '/book/old',
    }
    const address = markerState(baseWithStaleMarker, 2, { token: 'doc-1', href: bookHref })
    expect(address).toEqual({
      current: '/library?filter=dune',
      position: 1,
      back: null,
      forward: null,
      scroll: { x: 0, y: 300 },
      unrelated: 'kept',
      [LAYER_KEY]: 2,
      [LAYER_ID_KEY]: 'doc-1',
      [LAYER_HREF_KEY]: bookHref,
    })
    const legacy = markerState(baseWithStaleMarker, 1)
    expect(legacy).toEqual({ ...baseState, [LAYER_KEY]: 1 })
    expect(legacy).not.toHaveProperty(LAYER_ID_KEY)
    expect(legacy).not.toHaveProperty(LAYER_HREF_KEY)
  })

  it('validates marker levels and rejects malformed state', () => {
    expect(layerMarkerInfo(null)).toBeNull()
    expect(layerMarkerInfo({})).toBeNull()
    expect(layerMarkerInfo({ [LAYER_KEY]: 0 })).toBeNull()
    expect(layerMarkerInfo({ [LAYER_KEY]: 1.5 })).toBeNull()
    expect(layerMarkerInfo({ [LAYER_KEY]: '1' })).toBeNull()
    expect(layerMarkerInfo({ [LAYER_KEY]: 1, [LAYER_ID_KEY]: 4, [LAYER_HREF_KEY]: 5 })).toEqual({ level: 1, token: undefined, href: undefined })
    expect(stripLayerKeys(addressMarker({ extra: true }))).toEqual({ ...baseState, extra: true })
  })
})

describe('legacy same-address cold cleanup', () => {
  it('strips only the layer keys and keeps the router fields', () => {
    const state = { current: '/library?filter=dune', position: 1, back: null, forward: null, scroll: { y: 3 }, uiLayer: 2, keep: true }
    const result = normalizeColdState(state, {
      basePath: '/',
      pathname: '/library',
      search: '?filter=dune',
      hash: '',
      displayedHref: libraryUrl,
      origin,
    })
    expect(result).toEqual({
      kind: 'strip',
      state: { current: '/library?filter=dune', position: 1, back: null, forward: null, scroll: { y: 3 }, keep: true },
    })
  })

  it('leaves an unmarked entry alone', () => {
    expect(
      normalizeColdState(baseState, {
        basePath: '/',
        pathname: '/library',
        search: '?filter=dune',
        hash: '',
        displayedHref: libraryUrl,
        origin,
      }),
    ).toEqual({ kind: 'none' })
    expect(normalizeColdState(null, { basePath: '/', pathname: '/', search: '', hash: '', displayedHref: origin + '/', origin })).toEqual({
      kind: 'none',
    })
  })
})

describe('createDocumentToken (useBackDismiss randomUUID guard)', () => {
  const bytes = () => {
    const filled = new Uint8Array(16)
    for (let i = 0; i < filled.length; i++) filled[i] = i + 1
    return filled
  }

  it('uses randomUUID only when it is really a function', () => {
    const getRandomValues = vi.fn((array: Uint8Array) => array)
    expect(createDocumentToken({ randomUUID: () => 'uuid-123', getRandomValues })).toBe('uuid-123')
    expect(getRandomValues).not.toHaveBeenCalled()
  })

  it('falls back to getRandomValues when randomUUID is present but not a function', () => {
    const cryptoLike = { randomUUID: undefined, getRandomValues: (array: Uint8Array) => { array.set(bytes()); return array } }
    const token = createDocumentToken(cryptoLike)
    expect(token).toBe(`ui-${Array.from({ length: 16 }, (_, i) => (i + 1).toString(16).padStart(2, '0')).join('')}`)
  })

  it('falls back to getRandomValues when randomUUID throws or returns nothing usable', () => {
    const getRandomValues = (array: Uint8Array) => { array.set(bytes()); return array }
    const throwing = createDocumentToken({ randomUUID: () => { throw new Error('insecure') }, getRandomValues })
    expect(throwing).toMatch(/^ui-[0-9a-f]{32}$/)
    const empty = createDocumentToken({ randomUUID: () => '', getRandomValues })
    expect(empty).toMatch(/^ui-[0-9a-f]{32}$/)
    const notString = createDocumentToken({ randomUUID: () => 42, getRandomValues })
    expect(notString).toMatch(/^ui-[0-9a-f]{32}$/)
  })

  it('falls back to the timestamp/Math.random token when no crypto method answers', () => {
    const hide = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    try {
      const noCrypto = createDocumentToken({ randomUUID: undefined })
      const emptyCrypto = createDocumentToken({})
      const throwingCrypto = createDocumentToken({ getRandomValues: () => { throw new Error('blocked') } })
      for (const token of [noCrypto, emptyCrypto, throwingCrypto]) expect(token).toMatch(/^ui-\d+-[a-z0-9]+$/)
    } finally {
      hide.mockRestore()
    }
  })

  it('reads the global crypto when no source is passed', () => {
    expect(typeof createDocumentToken()).toBe('string')
    expect(createDocumentToken().length).toBeGreaterThan(0)
  })
})
