import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import { detentGeometry, detentPixels, type DetentGeometry, type SheetDetent } from '../utils/sheetDrag'

/** What `useSheetDetents` resolves against: `UiSheet`'s panel and its opt-in `detents`/`v-model:detent`. */
export interface SheetDetentsOptions {
  /** `detents` prop: heights from the viewport bottom (shares <= 1, px > 1, or CSS lengths); empty = one-height legacy. */
  detents: () => readonly SheetDetent[] | undefined
  /** Current `v-model:detent` value; undefined rests at the tallest detent. */
  modelValue?: () => SheetDetent | undefined
  /** Writes the chosen detent back to `v-model:detent`. */
  onUpdate?: (value: SheetDetent) => void
  /** The sheet panel whose CSS ceiling bounds the detents. */
  panel: () => HTMLElement | null
  /** While active (the sheet is open) the geometry is re-resolved whenever the panel appears. */
  active?: () => boolean
}

/**
 * Resolves opt-in sheet detents to CSS px against the panel's actual CSS ceiling, caches the
 * sorted, deduplicated geometry outside move handlers and re-resolves it on viewport, visual
 * viewport (keyboard), orientation and panel-size changes. Numeric shares use the ceiling; CSS
 * strings are measured by the browser, so `dvh`, `rem` and `env(safe-area-inset-bottom)` all
 * resolve as the browser lays them out. No DOM is read in drag move handlers.
 */
export function useSheetDetents(options: SheetDetentsOptions) {
  const geometry = shallowRef<DetentGeometry | null>(null)
  const resolvedHeights = shallowRef<ReadonlyMap<SheetDetent, number>>(new Map())
  const selectedValue = ref<SheetDetent | undefined>(undefined)
  const activeIndex = ref(0)

  let observer: ResizeObserver | undefined
  let observed: HTMLElement | null = null
  let frame: number | undefined

  function ceilingOf(panel: HTMLElement): number {
    const max = Number.parseFloat(getComputedStyle(panel).maxHeight)
    if (Number.isFinite(max) && max > 0) return max
    const rect = panel.getBoundingClientRect().height
    if (rect > 0) return rect
    const viewport = window.visualViewport?.height ?? window.innerHeight
    const barTop = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-top'))
    return Math.max(0, viewport - (Number.isFinite(barTop) ? barTop : 0))
  }

  function refresh() {
    if (!import.meta.client || typeof document === 'undefined' || !document.body) return
    const list = options.detents()
    const panel = options.panel()
    if (!list?.length || !panel) {
      geometry.value = null
      resolvedHeights.value = new Map()
      return
    }
    const available = ceilingOf(panel)
    if (!(available > 0)) return
    // A zero-width fixed host of the ceiling's height lets `%` resolve against the sheet's room and
    // lets the browser resolve every other CSS length (dvh, rem, env()) exactly once per change.
    const host = document.createElement('div')
    host.style.cssText = `position:fixed;top:0;left:0;width:0;height:${available}px;visibility:hidden;pointer-events:none;overflow:hidden;`
    const probe = document.createElement('div')
    probe.style.cssText = 'position:absolute;top:0;left:0;width:0;visibility:hidden;pointer-events:none;'
    host.appendChild(probe)
    document.body.appendChild(host)
    const resolved: { value: SheetDetent; height: number }[] = []
    const byValue = new Map<SheetDetent, number>()
    try {
      for (const value of list) {
        const numeric = detentPixels(value, available)
        let height: number | null = numeric
        if (height === null && typeof value === 'string' && value.trim()) {
          probe.style.height = value.trim()
          const measured = probe.getBoundingClientRect().height
          height = Number.isFinite(measured) && measured > 0 ? measured : null
        }
        if (height === null) continue
        resolved.push({ value, height })
        if (!byValue.has(value)) byValue.set(value, height)
      }
    } finally {
      host.remove()
    }
    resolvedHeights.value = byValue
    geometry.value = detentGeometry(resolved, available)
  }

  function schedule() {
    if (!import.meta.client || frame !== undefined) return
    frame = requestAnimationFrame(() => {
      frame = undefined
      refresh()
    })
  }

  function observePanel() {
    if (!import.meta.client || typeof ResizeObserver === 'undefined') return
    const el = options.panel()
    if (el === observed) return
    observer?.disconnect()
    observed = el
    if (!el) return
    observer = new ResizeObserver(schedule)
    observer.observe(el)
  }

  function indexFor(value: SheetDetent | undefined): number {
    const current = geometry.value
    if (!current?.points.length) return 0
    if (value === undefined) return 0
    const height = resolvedHeights.value.get(value)
    if (height !== undefined) {
      let index = 0
      let nearest = Number.POSITIVE_INFINITY
      current.points.forEach((point, i) => {
        const distance = Math.abs(point.height - height)
        if (distance < nearest) {
          nearest = distance
          index = i
        }
      })
      return index
    }
    const exact = current.points.findIndex((point) => point.value === value)
    return exact >= 0 ? exact : 0
  }

  function select(index: number) {
    const point = geometry.value?.points[index]
    if (!point) return
    selectedValue.value = point.value
    activeIndex.value = index
    options.onUpdate?.(point.value)
  }

  const restingPosition = computed(() => geometry.value?.points[activeIndex.value]?.position ?? 0)

  watch(
    [() => options.modelValue?.(), geometry],
    () => {
      activeIndex.value = indexFor(options.modelValue?.() ?? selectedValue.value)
    },
    { immediate: true },
  )

  watch(
    () => options.detents()?.slice(),
    () => refresh(),
    { flush: 'post' },
  )

  if (options.active) {
    watch(
      options.active,
      (isActive) => {
        if (isActive) void nextTick(refresh)
      },
      { flush: 'post' },
    )
  }

  watch(
    () => options.panel(),
    (el) => {
      if (!el) return
      observePanel()
      void nextTick(refresh)
    },
  )

  onMounted(() => {
    if (!import.meta.client) return
    observePanel()
    refresh()
    window.addEventListener('resize', schedule)
    window.addEventListener('orientationchange', schedule)
    window.visualViewport?.addEventListener('resize', schedule)
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    observer = undefined
    observed = null
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
    window.removeEventListener('resize', schedule)
    window.removeEventListener('orientationchange', schedule)
    window.visualViewport?.removeEventListener('resize', schedule)
  })

  return {
    geometry: geometry as Readonly<Ref<DetentGeometry | null>>,
    activeIndex: activeIndex as Readonly<Ref<number>>,
    restingPosition,
    refresh,
    select,
  }
}
