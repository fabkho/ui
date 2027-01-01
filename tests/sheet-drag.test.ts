import { readFileSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import { effectScope } from 'vue'
import { AXIS_SLOP, atScrollTop, detentGeometry, detentPixels, dismisses, ELASTIC_LIMIT, lockAxis, PROJECTION, rubberBand, routeMove, scrolls, settle, settleDetent, sheetProgress, velocityOf, visualPosition } from '../app/utils/sheetDrag'
import { useSheetTouch } from '../app/composables/useSheetTouch'
import { useSwipeDown, type SwipeDownOptions } from '../app/composables/useSwipeDown'

/**
 * Which one a finger moves in a bottom sheet, the sheet or its content (UiSheet, the member
 * sheet; composables/useSheetTouch.ts listens, utils/sheetDrag.ts decides): iOS' rule.
 */
describe('routeMove', () => {
  // The finger came down on content that stood at its top (the gesture that may pull the sheet).
  const atTopStart = true

  it('scrolls the content on a downward move while it is scrolled down', () => {
    expect(routeMove(10, false, 0, atTopStart)).toBe('scroll')
    expect(routeMove(10, false, 300, atTopStart)).toBe('scroll')
  })

  it('moves the sheet on a downward move once the content is at its top', () => {
    expect(routeMove(10, true, 0, atTopStart)).toBe('sheet')
    expect(routeMove(10, true, 300, atTopStart)).toBe('sheet')
  })

  it('leaves a gesture that came down on scrolled content to that content (r10)', () => {
    // It scrolled to the top by itself: iOS keeps the gesture the scroll's (its rubber band),
    // so the sheet stands still instead of following the finger down and collapsing to medium.
    expect(routeMove(10, true, 0, false)).toBe('scroll')
    expect(routeMove(10, true, 300, false)).toBe('scroll')
    // An upward move is unaffected: it grows a sheet that stands below its tallest place,
    // however the gesture began (the member sheet's medium detent is not a scroller at all).
    expect(routeMove(-10, true, 300, false)).toBe('sheet')
  })

  it('brings a sheet below its tallest place up before it scrolls (a lower detent grows)', () => {
    expect(routeMove(-10, true, 300, atTopStart)).toBe('sheet')
    expect(routeMove(-10, false, 40, atTopStart)).toBe('sheet')
  })

  it('scrolls on an upward move once the sheet stands at its tallest place', () => {
    expect(routeMove(-10, true, 0, atTopStart)).toBe('scroll')
    expect(routeMove(-10, false, 0, atTopStart)).toBe('scroll')
  })

  it('hands one gesture from the sheet to the content, once the sheet is up', () => {
    // A sheet standing 300 px below its tallest place (a lower detent, or one a finger dragged
    // down): the finger up brings it up first, the moves after that scroll the content.
    let scrollTop = 0
    let position = 300
    for (let i = 0; i < 100; i++) {
      const delta = -5
      if (routeMove(delta, scrollTop <= 1, position, atTopStart) === 'sheet') position = Math.max(0, position + delta)
      else scrollTop -= delta
    }
    expect({ scrollTop, position }).toEqual({ scrollTop: 200, position: 0 })
  })

  it('hands a downward drag that began at the top straight to the sheet', () => {
    // The pull that closes it: the content is at its top and stays there.
    let scrollTop = 0
    let position = 0
    for (let i = 0; i < 4; i++) {
      const delta = 5
      if (routeMove(delta, scrollTop <= 1, position, atTopStart) === 'sheet') position += delta
      else scrollTop = Math.max(0, scrollTop - delta)
    }
    expect({ scrollTop, position }).toEqual({ scrollTop: 0, position: 20 })
  })

  it('leaves a downward drag that found the content scrolled to the content', () => {
    // Scrolled down 30 px, the finger comes down 50: all 50 scroll the content, up to its
    // top, with nothing left for the sheet (r10).
    let scrollTop = 30
    let position = 0
    for (let i = 0; i < 10; i++) {
      const delta = 5
      if (routeMove(delta, scrollTop <= 1, position, false) === 'sheet') position += delta
      else scrollTop = Math.max(0, scrollTop - delta)
    }
    expect({ scrollTop, position }).toEqual({ scrollTop: 0, position: 0 })
  })

  it('leaves a still finger to the content', () => {
    expect(routeMove(0, true, 100, atTopStart)).toBe('scroll')
  })
})

describe('scroll metrics', () => {
  it('reads scrollTop 0 (and a sub-pixel off it) as the top', () => {
    expect(atScrollTop({ scrollTop: 0, scrollHeight: 900, clientHeight: 500 })).toBe(true)
    expect(atScrollTop({ scrollTop: 0.5, scrollHeight: 900, clientHeight: 500 })).toBe(true)
    expect(atScrollTop({ scrollTop: 2, scrollHeight: 900, clientHeight: 500 })).toBe(false)
  })

  it('reads a reversed column the other way round: its top is the most negative scrollTop', () => {
    const column = { scrollHeight: 900, clientHeight: 500, reversed: true }
    expect(atScrollTop({ ...column, scrollTop: 0 })).toBe(false)
    expect(atScrollTop({ ...column, scrollTop: -400 })).toBe(true)
    // A column that fits has nothing above: both ends are the same place.
    expect(atScrollTop({ scrollTop: 0, scrollHeight: 500, clientHeight: 500, reversed: true })).toBe(true)
  })

  it('knows content that does not fill its box does not scroll', () => {
    expect(scrolls({ scrollTop: 0, scrollHeight: 500, clientHeight: 500 })).toBe(false)
    expect(scrolls({ scrollTop: 0, scrollHeight: 501, clientHeight: 500 })).toBe(false)
    expect(scrolls({ scrollTop: 0, scrollHeight: 640, clientHeight: 500 })).toBe(true)
  })
})

describe('lockAxis', () => {
  it('waits until the finger has moved', () => {
    expect(lockAxis(1, 2)).toBeNull()
    expect(lockAxis(AXIS_SLOP - 1, 0)).toBeNull()
  })

  it('reads the first real movement and which way it leans', () => {
    expect(lockAxis(0, AXIS_SLOP)).toBe('vertical')
    expect(lockAxis(2, 12)).toBe('vertical')
    expect(lockAxis(12, 2)).toBe('horizontal')
    expect(lockAxis(-9, 5)).toBe('horizontal')
  })
})

describe('velocityOf', () => {
  it('is px per ms over the last 100 ms, down is positive', () => {
    const samples = [
      { y: 100, time: 0 },
      { y: 130, time: 30 },
      { y: 190, time: 60 },
    ]
    expect(velocityOf(samples, 62)).toBeCloseTo(1.5)
    expect(velocityOf(samples.map((s) => ({ ...s, y: -s.y })), 62)).toBeCloseTo(-1.5)
  })

  it('forgets what lies further back than the window', () => {
    const samples = [
      { y: 0, time: 0 },
      { y: 400, time: 20 },
      { y: 410, time: 150 },
      { y: 420, time: 180 },
    ]
    expect(velocityOf(samples, 185)).toBeCloseTo(10 / 30)
  })

  it('is 0 for a finger that stopped before it let go, and for one sample', () => {
    expect(velocityOf([{ y: 0, time: 0 }, { y: 200, time: 40 }], 300)).toBe(0)
    expect(velocityOf([{ y: 0, time: 0 }], 10)).toBe(0)
    expect(velocityOf([], 10)).toBe(0)
  })
})

describe('dismisses (a sheet with one detent)', () => {
  it('lets go after 80 px, or a quick flick', () => {
    expect(dismisses(81, 0)).toBe(true)
    expect(dismisses(60, 0.2)).toBe(false)
    expect(dismisses(30, 0.8)).toBe(true)
  })

  it('does not count a twitch as a flick', () => {
    expect(dismisses(8, 2)).toBe(false)
  })
})

describe('settle (a sheet with medium and large)', () => {
  // Medium stands 400 px below large and is 300 px high.
  const detents = { mediumPosition: 400, mediumHeight: 300, closeShare: 0.35 }

  it('goes to the nearer detent when let go slowly', () => {
    expect(settle(150, 0, detents)).toBe('large')
    expect(settle(250, 0, detents)).toBe('medium')
    expect(settle(400, 0, detents)).toBe('medium')
    expect(settle(0, 0, detents)).toBe('large')
  })

  it('takes a flick on to the next detent', () => {
    expect(settle(120, 0.6, detents)).toBe('medium')
    expect(settle(280, -0.6, detents)).toBe('large')
  })

  it('closes from past medium, whatever the speed', () => {
    expect(settle(400 + 106, 0, detents)).toBe('close')
    expect(settle(400 + 90, 0, detents)).toBe('medium')
  })

  it('closes on a flick down from medium, as on iOS', () => {
    expect(settle(430, 0.8, detents)).toBe('close')
    // …but a quick pull from large to medium stops at medium.
    expect(settle(380, 0.3, detents)).toBe('medium')
  })
})

describe('detent resolution', () => {
  it('reads a share (<= 1) of the available height, px (> 1) and nothing from strings or non-positive values', () => {
    expect(detentPixels(0.5, 600)).toBe(300)
    expect(detentPixels(1, 600)).toBe(600)
    expect(detentPixels(420, 600)).toBe(420)
    expect(detentPixels('50dvh', 600)).toBeNull()
    expect(detentPixels(0, 600)).toBeNull()
    expect(detentPixels(-2, 600)).toBeNull()
    expect(detentPixels(0.5, 0)).toBeNull()
  })

  it('keeps CSS-string detents like 92dvh as their own values after resolution and deduplicates equal heights', () => {
    const geometry = detentGeometry(
      [
        { value: '420px', height: 420 },
        { value: '92dvh', height: 552 },
        { value: '420px', height: 420 },
        { value: '420px ', height: 420 },
      ],
      600,
    )
    expect(geometry.maxHeight).toBe(552)
    expect(geometry.points).toEqual([
      { value: '92dvh', position: 0, height: 552 },
      { value: '420px', position: 132, height: 420 },
    ])
  })

  it('sorts tallest first, deduplicates, clamps to the room and derives positions from the tallest', () => {
    const geometry = detentGeometry(
      [
        { value: 'half', height: 300 },
        { value: 'full', height: 700 },
        { value: 'duplicate', height: 300.2 },
        { value: 'over', height: 900 },
        { value: 'zero', height: 0 },
      ],
      600,
    )
    expect(geometry.maxHeight).toBe(600)
    expect(geometry.points).toEqual([
      { value: 'full', position: 0, height: 600 },
      { value: 'duplicate', position: 299.8, height: 300.2 },
    ])
  })

  it('keeps only one tallest point when every detent clamps to the room, and handles an unmeasured room', () => {
    expect(detentGeometry([{ value: 'a', height: 900 }, { value: 'b', height: 800 }], 500)).toEqual({
      maxHeight: 500,
      points: [{ value: 'a', position: 0, height: 500 }],
    })
    expect(detentGeometry([{ value: 'a', height: 100 }], 0)).toEqual({ maxHeight: 0, points: [] })
  })
})

describe('settleDetent (optional sorted detents)', () => {
  // Tallest 700 (position 0), medium 300 high (position 400): the same geometry the two-detent settle uses.
  const points = [
    { position: 0, height: 700, value: 'full' },
    { position: 400, height: 300, value: 'half' },
  ]

  it('keeps the two-detent projection, nearest detent and tie direction', () => {
    expect(settleDetent(150, 0, points)).toBe(0)
    expect(settleDetent(200, 0, points)).toBe(1) // tie falls to the lower detent
    expect(settleDetent(250, 0, points)).toBe(1)
    expect(settleDetent(120, 0.6, points)).toBe(1)
    expect(settleDetent(280, -0.6, points)).toBe(0)
    expect(settleDetent(380, 0.3, points)).toBe(1)
    expect(settleDetent(0, 0, points)).toBe(0)
  })

  it('dismisses only past the lowest detent close threshold, with the boundary exact', () => {
    expect(settleDetent(400 + 105, 0, points)).toBe(1)
    expect(settleDetent(400 + 105.1, 0, points)).toBe('close')
    expect(settleDetent(400 + 106, 0, points)).toBe('close')
    // A custom share moves the boundary.
    expect(settleDetent(400 + 59, 0, points, { closeShare: 0.2 })).toBe(1)
    expect(settleDetent(400 + 60, 0, points, { closeShare: 0.2 })).toBe(1)
    expect(settleDetent(400 + 60.1, 0, points, { closeShare: 0.2 })).toBe('close')
  })

  it('dismisses on a qualifying flick down past the lowest detent, boundary exact', () => {
    expect(settleDetent(400 + 12, 0.6, points)).toBe(1)
    expect(settleDetent(400 + 13, 0.5, points)).toBe(1)
    expect(settleDetent(400 + 13, 0.51, points)).toBe('close')
    expect(settleDetent(400 + 13, -0.8, points)).toBe(1)
    expect(settleDetent(400, 0.9, points)).toBe(1)
  })

  it('settles one detent at its only stop and dismisses by its close share', () => {
    const one = [{ position: 0, height: 600, value: 'full' }]
    expect(settleDetent(0, 0, one)).toBe(0)
    expect(settleDetent(120, 0, one)).toBe(0)
    expect(settleDetent(210, 0, one)).toBe(0)
    expect(settleDetent(211, 0, one)).toBe('close')
    expect(settleDetent(30, 0.8, one)).toBe('close')
  })

  it('projects by the 160 ms window', () => {
    expect(PROJECTION).toBe(160)
  })
})

describe('visualPosition and elastic damping', () => {
  it('is the raw pose inside the extremes', () => {
    expect(visualPosition(0, { max: 300 })).toBe(0)
    expect(visualPosition(120, { max: 300 })).toBe(120)
    expect(visualPosition(300, { max: 300 })).toBe(300)
  })

  it('clamps without elastic, keeps legacy one-height linear drag down to dismiss', () => {
    expect(visualPosition(-40, { max: 300 })).toBe(0)
    expect(visualPosition(360, { max: 300 })).toBe(300)
    expect(visualPosition(360)).toBe(360)
  })

  it('damps beyond both extremes when elastic is on, bounded by the asymptote', () => {
    expect(visualPosition(-40, { max: 300, elastic: true })).toBeCloseTo(-rubberBand(40))
    expect(visualPosition(360, { max: 300, elastic: true })).toBeCloseTo(300 + rubberBand(60))
    expect(visualPosition(100000, { max: 300, elastic: true })).toBeLessThan(300 + ELASTIC_LIMIT)
    expect(visualPosition(-100000, { max: 300, elastic: true })).toBeGreaterThan(-ELASTIC_LIMIT)
    expect(rubberBand(0)).toBe(0)
    expect(rubberBand(-4)).toBe(0)
    expect(rubberBand(ELASTIC_LIMIT, ELASTIC_LIMIT)).toBe(ELASTIC_LIMIT / 2)
  })

  it('disables elastic over-drag under Reduce Motion, not direct drag or dismiss math', () => {
    expect(visualPosition(-40, { max: 300, elastic: true, reducedMotion: true })).toBe(0)
    expect(visualPosition(120, { max: 300, elastic: true, reducedMotion: true })).toBe(120)
    expect(visualPosition(360, { max: 300, elastic: true, reducedMotion: true })).toBe(300)
    // Release math reads raw (360 past a 300 lowest detent), not the visual pose.
    // Release math reads raw (past the 140 px close share of the 400 px lowest detent), not the visual pose.
    expect(settleDetent(441, 0, [{ position: 0, height: 700, value: 'full' }, { position: 300, height: 400, value: 'half' }])).toBe('close')
  })
})

describe('sheetProgress', () => {
  it('maps 0 raised to 1, a detent position to its remaining share, and clamps extremes', () => {
    expect(sheetProgress(0, 600)).toBe(1)
    expect(sheetProgress(300, 600)).toBe(0.5)
    expect(sheetProgress(600, 600)).toBe(0)
    expect(sheetProgress(-40, 600)).toBe(1)
    expect(sheetProgress(900, 600)).toBe(0)
    expect(sheetProgress(0, 0)).toBe(1)
    expect(sheetProgress(10, 0)).toBe(0)
  })
})

describe('useSheetTouch fixtures (touch, axis lock, scroll ownership, cancel)', () => {
  const g = globalThis as unknown as Record<string, unknown>
  const saved = { HTMLElement: g.HTMLElement, getComputedStyle: g.getComputedStyle, window: g.window }

  class FakeElement {
    scrollTop = 0
    scrollHeight = 900
    clientHeight = 500
    parentElement: FakeElement | null = null
    ignored = false
    label = false
    reverse = false
    hasAttribute(name: string) {
      return name === 'data-sheet-scroll'
    }
    closest(selector: string) {
      if (this.ignored && selector.includes('[data-no-swipe]')) return this
      return this.label && selector.split(',').map(part => part.trim()).includes('label') ? this : null
    }
  }

  g.HTMLElement = FakeElement
  g.getComputedStyle = (el?: FakeElement) => ({ flexDirection: el?.reverse ? 'column-reverse' : 'column', overflowY: 'auto' })
  g.window = { addEventListener() {}, removeEventListener() {} }

  afterAll(async () => {
    // useSheetTouch schedules a 150 ms click-swallow cleanup on window.
    await new Promise((resolve) => setTimeout(resolve, 180))
    Object.assign(g, saved)
  })

  function touchEvent(
    points: readonly [number, number][],
    time: number,
    target: FakeElement,
    currentTarget: FakeElement = target,
  ) {
    return {
      touches: points.map(([clientX, clientY]) => ({ clientX, clientY })),
      target,
      currentTarget,
      timeStamp: time,
      cancelable: true,
      preventDefault() {},
    } as unknown as TouchEvent
  }

  function fixture(element = new FakeElement(), frame = element) {
    let position = 0
    let claimed = 0
    const moves: number[] = []
    const releases: { position: number; velocity: number }[] = []
    let prevented = 0
    const touch = useSheetTouch({
      position: () => position,
      move: (next) => {
        position = next
        moves.push(next)
      },
      claim: () => claimed++,
      release: (at, velocity) => releases.push({ position: at, velocity }),
      clamp: false,
    })
    const send = (type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel', points: readonly [number, number][], time: number) => {
      const event = touchEvent(points, time, element, frame)
      event.preventDefault = () => prevented++
      touch.handlers[type](event)
    }
    return { send, element, moves, releases, claims: () => claimed, prevented: () => prevented, position: () => position }
  }

  it('claims the sheet on a vertical touch drag, follows raw displacement and reports velocity on release', () => {
    const f = fixture()
    f.send('touchstart', [[100, 300]], 0)
    f.send('touchmove', [[100, 312]], 16)
    f.send('touchmove', [[100, 352]], 32)
    f.send('touchend', [], 40)
    expect(f.claims()).toBe(1)
    expect(f.prevented()).toBe(2)
    expect(f.moves).toEqual([12, 52])
    expect(f.releases).toEqual([{ position: 52, velocity: 1.625 }])
  })

  it('locks horizontal gestures out and leaves data-no-swipe controls alone', () => {
    const horizontal = fixture()
    horizontal.send('touchstart', [[100, 300]], 0)
    horizontal.send('touchmove', [[130, 302]], 16)
    horizontal.send('touchmove', [[100, 360]], 32)
    expect(horizontal.claims()).toBe(0)
    expect(horizontal.moves).toEqual([])

    const ignored = fixture()
    ignored.element.ignored = true
    ignored.send('touchstart', [[100, 300]], 0)
    ignored.send('touchmove', [[100, 360]], 16)
    expect(ignored.claims()).toBe(0)
    expect(ignored.moves).toEqual([])

    const label = fixture()
    label.element.label = true
    label.send('touchstart', [[100, 300]], 0)
    label.send('touchmove', [[100, 360]], 16)
    expect(label.claims()).toBe(0)
    expect(label.moves).toEqual([])
  })

  it('keeps a gesture that began scrolled the content’s, even after it reaches the top', () => {
    const f = fixture()
    f.element.scrollTop = 30
    f.send('touchstart', [[100, 300]], 0)
    f.send('touchmove', [[100, 310]], 16)
    f.element.scrollTop = 0
    f.send('touchmove', [[100, 320]], 32)
    f.send('touchend', [], 40)
    expect(f.claims()).toBe(0)
    expect(f.moves).toEqual([])
    expect(f.releases).toEqual([])
  })

  it('reads nested scrollers and reversed columns for scroll ownership', () => {
    const panel = new FakeElement()
    const inner = new FakeElement()
    inner.parentElement = panel

    // Inner at the top but the outer nested scroller is not: the gesture stays the content's.
    panel.scrollTop = 20
    const nested = fixture(inner, panel)
    nested.send('touchstart', [[100, 300]], 0)
    nested.send('touchmove', [[100, 340]], 16)
    expect(nested.claims()).toBe(0)
    expect(nested.moves).toEqual([])

    // A reversed column is at its top at the most negative scrollTop, so the sheet may be pulled.
    const reversed = new FakeElement()
    reversed.reverse = true
    reversed.scrollTop = -400
    const top = fixture(reversed)
    top.send('touchstart', [[100, 300]], 0)
    top.send('touchmove', [[100, 340]], 16)
    expect(top.claims()).toBe(1)
    expect(top.moves).toEqual([40])
  })

  it('releases on touchcancel with zero velocity from the current pose', () => {
    const f = fixture()
    f.send('touchstart', [[100, 300]], 0)
    f.send('touchmove', [[100, 360]], 16)
    f.send('touchcancel', [], 18)
    expect(f.releases).toEqual([{ position: 60, velocity: 0 }])
  })
})

describe('opt-in sheet drag source contracts', () => {
  const SHEET = readFileSync(new URL('../app/components/ui/Sheet.vue', import.meta.url), 'utf8')
  const SWIPE = readFileSync(new URL('../app/composables/useSwipeDown.ts', import.meta.url), 'utf8')
  const TOUCH = readFileSync(new URL('../app/composables/useSheetTouch.ts', import.meta.url), 'utf8')
  const DETENTS = readFileSync(new URL('../app/composables/useSheetDetents.ts', import.meta.url), 'utf8')

  it('UiSheet accepts optional detents, v-model:detent and elastic without writing history', () => {
    expect(SHEET).toContain('detents?: readonly SheetDetent[]')
    expect(SHEET).toContain('elastic?: boolean')
    expect(SHEET).toContain("defineModel<SheetDetent>('detent')")
    expect(SHEET).toContain("import { useSheetDetents } from '../../composables/useSheetDetents'")
    expect(SHEET).toContain("import { sheetProgress, type SheetDetent } from '../../utils/sheetDrag'")
    expect(SHEET).not.toMatch(/history\.(pushState|replaceState|go|back|forward)\b/)
  })

  it('keeps the U2 layer rank z-index and publishes --sheet-progress without replacing the body scroll sentinel', () => {
    expect(SHEET).toContain('const scrimStyle = computed(() => ({ zIndex: 40 + layerRank.value * 20 }))')
    expect(SHEET).toContain('zIndex: 50 + layerRank.value * 20')
    expect(SHEET).toContain('const progressStyle = computed(() => ({ \'--sheet-progress\': `${progress.value}` }))')
    expect(SHEET).toContain(':style="[scrimStyle, progressStyle]"')
    expect(SHEET).toContain("'--sheet-detent-height': detentsState.geometry.value")
    expect(SHEET).toContain("'--sheet-progress': `${progress.value}`")
    expect(SHEET).toContain('scrolled.value = (body.value?.scrollTop ?? 0) > 0')
    expect(SHEET).toContain(":class=\"[followsKeyboard && 'follows-keyboard', size === 'full' && 'sheet-full', hasDetents && 'has-detents', titleLayout && 'sheet-title-layout']\"")
    expect(SHEET).toContain('data-no-swipe')
  })

  it('leaves a drag-dismissed leave from the released offset and resets drag state on open/afterLeave', () => {
    expect(SHEET).toContain('function startLeaveFromReleased()')
    expect(SHEET).toContain('if (leavePending) fullTransform.value = true')
    expect(SHEET).toContain('keepDismissOffset: true')
    expect(SHEET).toContain('resetDrag()')
    expect(SHEET).toContain('fullTransform.value ? \'translateY(100%)\'')
  })

  it('useSheetDetents resolves once per change, watches viewport/orientation/keyboard and caches geometry', () => {
    expect(DETENTS).toContain('detentGeometry(resolved, available)')
    expect(DETENTS).toContain("window.addEventListener('resize', schedule)")
    expect(DETENTS).toContain("window.addEventListener('orientationchange', schedule)")
    expect(DETENTS).toContain("window.visualViewport?.addEventListener('resize', schedule)")
    expect(DETENTS).toContain('new ResizeObserver(schedule)')
    expect(SHEET).toContain('watch(\n  [lift, room],')
    expect(DETENTS).toContain('getBoundingClientRect().height')
  })

  it('useSwipeDown keeps raw separate, settles detents, rebases on pose and honours Reduce Motion', () => {
    expect(SWIPE).toContain('settleDetent(current, velocity, points)')
    expect(SWIPE).toContain('visualPosition(next')
    expect(SWIPE).toContain('pose?: () => number | null')
    expect(SWIPE).toContain('reducedMotion?: () => boolean')
    expect(SWIPE).toContain('keepDismissOffset?: boolean')
    expect(SWIPE).toContain('clamp: false')
    expect(SWIPE).toContain('reduced = Boolean(options.reducedMotion?.())')
    expect(SHEET).toContain('reducedMotion: prefersReducedMotion')
  })

  it('useSheetTouch passes the raw displacement when clamp is off and reads the claimed pose', () => {
    expect(TOUCH).toContain('clamp?: boolean')
    expect(TOUCH).toContain('const from = options.position()')
    expect(TOUCH).toContain('options.move(from + delta)')
  })
})

describe('useSwipeDown fixtures (mouse/pen pointers, pose rebase, cancel, legacy)', () => {
  const geometry = {
    maxHeight: 800,
    points: [
      { position: 0, height: 800, value: 'full' },
      { position: 400, height: 400, value: 'half' },
    ],
  }

  function mount(options: SwipeDownOptions = {}) {
    const dismissed: number[] = []
    const detents: number[] = []
    const scope = effectScope()
    const api = scope.run(() =>
      useSwipeDown(dismissed.push.bind(dismissed), {
        detents: () => geometry,
        rest: () => 0,
        pose: () => null,
        onDetent: (index) => detents.push(index),
        ...options,
      }),
    )!
    return { ...api, dismissed, detents, stop: () => scope.stop() }
  }

  function pointer(
    type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
    y: number,
    time: number,
    pointerType = 'mouse',
    id = 1,
    target?: { closest: (selector: string) => unknown; parentElement: null; scrollTop: number },
  ) {
    return {
      pointerType,
      target: target ?? { closest: () => null, parentElement: null, scrollTop: 0 },
      currentTarget: { setPointerCapture() {} },
      pointerId: id,
      clientY: y,
      timeStamp: time,
    } as unknown as PointerEvent
  }

  it('settles a slow mouse drag on the projected nearest detent', () => {
    const api = mount()
    api.handlers.pointerdown(pointer('pointerdown', 200, 0))
    api.handlers.pointermove(pointer('pointermove', 420, 100))
    api.handlers.pointerup(pointer('pointerup', 420, 1000))
    expect(api.raw.value).toBe(400)
    expect(api.offset.value).toBe(400)
    expect(api.detents).toEqual([1])
    expect(api.dismissed).toEqual([])
    expect(api.dragging.value).toBe(false)
    api.stop()
  })

  it('keeps elastic raw separate from the visual pose and clamps under Reduce Motion', () => {
    const rest = () => 400
    const elastic = mount({ rest, elastic: () => true })
    elastic.handlers.pointerdown(pointer('pointerdown', 200, 0))
    elastic.handlers.pointermove(pointer('pointermove', 220, 30))
    expect(elastic.raw.value).toBe(420)
    expect(elastic.offset.value).toBeCloseTo(400 + rubberBand(20))
    elastic.handlers.pointermove(pointer('pointermove', 300, 60))
    expect(elastic.raw.value).toBe(500)
    expect(elastic.offset.value).toBeLessThan(500)
    expect(elastic.offset.value).toBeCloseTo(400 + rubberBand(100))
    elastic.handlers.pointerup(pointer('pointerup', 300, 3000))
    expect(elastic.offset.value).toBe(400)
    expect(elastic.detents).toEqual([1])
    elastic.stop()

    const reduced = mount({ rest, elastic: () => true, reducedMotion: () => true })
    reduced.handlers.pointerdown(pointer('pointerdown', 200, 0))
    reduced.handlers.pointermove(pointer('pointermove', 220, 30))
    expect(reduced.raw.value).toBe(420)
    expect(reduced.offset.value).toBe(400)
    reduced.handlers.pointerup(pointer('pointerup', 220, 3000))
    expect(reduced.detents).toEqual([1])
    reduced.stop()
  })

  it('ignores pointerdowns inside labels, form controls and no-swipe rows, still dragging blank areas', () => {
    const targetMatching = (matched: string) => ({
      closest: (selector: string) => (selector.split(',').map(part => part.trim()).includes(matched) ? {} : null),
      parentElement: null as null,
      scrollTop: 0,
    })
    for (const matched of ['label', 'input', 'select', 'button', 'a', '[data-no-swipe]']) {
      const ignored = mount()
      ignored.handlers.pointerdown(pointer('pointerdown', 200, 0, 'mouse', 1, targetMatching(matched)))
      ignored.handlers.pointermove(pointer('pointermove', 360, 100, 'mouse', 1, targetMatching(matched)))
      ignored.handlers.pointerup(pointer('pointerup', 360, 2000, 'mouse', 1, targetMatching(matched)))
      expect(ignored.dragging.value, matched).toBe(false)
      expect(ignored.raw.value, matched).toBe(0)
      expect(ignored.dismissed, matched).toEqual([])
      ignored.stop()
    }

    const blank = mount({ detents: () => null })
    blank.handlers.pointerdown(pointer('pointerdown', 200, 0, 'mouse', 2, targetMatching('span')))
    expect(blank.dragging.value).toBe(true)
    blank.handlers.pointermove(pointer('pointermove', 300, 100, 'mouse', 2, targetMatching('span')))
    blank.handlers.pointerup(pointer('pointerup', 300, 2000, 'mouse', 2, targetMatching('span')))
    expect(blank.dismissed).toEqual([100])
    blank.stop()
  })

  it('rebases a drag on the current rendered pose (interrupted settle) and reverses cleanly', () => {
    const api = mount({ pose: () => 250 })
    api.handlers.pointerdown(pointer('pointerdown', 200, 0))
    expect(api.raw.value).toBe(250)
    expect(api.offset.value).toBe(250)
    api.handlers.pointermove(pointer('pointermove', 250, 50))
    expect(api.raw.value).toBe(300)
    api.handlers.pointerup(pointer('pointerup', 250, 3000))
    expect(api.detents).toEqual([1])
    expect(api.offset.value).toBe(400)
    api.stop()
  })

  it('settles from the current pose on pointercancel (zero velocity) and dismisses only past the threshold', () => {
    const cancelled = mount({ rest: () => 400, keepDismissOffset: true })
    cancelled.handlers.pointerdown(pointer('pointerdown', 200, 0, 'pen', 4))
    cancelled.handlers.pointermove(pointer('pointermove', 250, 16, 'pen', 4))
    cancelled.handlers.pointercancel(pointer('pointercancel', 250, 18, 'pen', 4))
    expect(cancelled.dismissed).toEqual([])
    expect(cancelled.detents).toEqual([1])
    cancelled.stop()

    const tooFar = mount({ rest: () => 400 })
    tooFar.handlers.pointerdown(pointer('pointerdown', 200, 0))
    tooFar.handlers.pointermove(pointer('pointermove', 550, 100))
    tooFar.handlers.pointerup(pointer('pointerup', 550, 2000))
    expect(tooFar.dismissed).toEqual([400])
    expect(tooFar.detents).toEqual([])
    tooFar.stop()
  })

  it('keeps the legacy one-height 80 px threshold and leaves from the released offset only when asked', () => {
    const legacy = mount({ detents: () => null })
    legacy.handlers.pointerdown(pointer('pointerdown', 200, 0))
    legacy.handlers.pointermove(pointer('pointermove', 280, 100))
    legacy.handlers.pointerup(pointer('pointerup', 280, 2000))
    expect(legacy.dismissed).toEqual([])
    expect(legacy.offset.value).toBe(0)
    legacy.stop()

    const kept = mount({ detents: () => null, keepDismissOffset: true })
    kept.handlers.pointerdown(pointer('pointerdown', 200, 0))
    kept.handlers.pointermove(pointer('pointermove', 300, 100))
    expect(kept.raw.value).toBe(100)
    kept.handlers.pointerup(pointer('pointerup', 300, 2000))
    expect(kept.dismissed).toEqual([100])
    expect(kept.offset.value).toBe(100)
    kept.stop()

    const reset = mount({ detents: () => null })
    reset.handlers.pointerdown(pointer('pointerdown', 200, 0))
    reset.handlers.pointermove(pointer('pointermove', 300, 100))
    reset.handlers.pointerup(pointer('pointerup', 300, 2000))
    expect(reset.dismissed).toEqual([100])
    expect(reset.offset.value).toBe(0)
    reset.stop()
  })
})

describe('legacy dismiss boundaries', () => {
  it('keeps the exact 80 px and 12 px / 0.5 px per ms boundaries for a one-height sheet', () => {
    expect(dismisses(80, 0)).toBe(false)
    expect(dismisses(80.1, 0)).toBe(true)
    expect(dismisses(12, 1)).toBe(false)
    expect(dismisses(12.1, 0.5)).toBe(false)
    expect(dismisses(12.1, 0.51)).toBe(true)
  })
})
