import { computed, ref, watch, type Ref } from 'vue'
import { dismisses, settleDetent, visualPosition, type DetentGeometry } from '../utils/sheetDrag'
import { useSheetTouch } from './useSheetTouch'

/** Opt-in detent/elastic drag for `base/ui/Sheet.vue`; no options keeps the one-height swipe-down. */
export interface SwipeDownOptions {
  /** Detent geometry: release settles on the nearest projected detent or dismisses past the lowest's close threshold. */
  detents?: () => DetentGeometry | null
  /** Resting position below the tallest place (px). Default 0; a reactive change moves the panel when not dragging. */
  rest?: () => number
  /** Bounded damped over-drag beyond the extremes (default off). */
  elastic?: () => boolean
  /** Reduce Motion: disables elastic damping (direct drag and instant dismissal stay). */
  reducedMotion?: () => boolean
  /** Current rendered pose (px) so a new drag can settle from an interrupted one; read on claim, never per move. */
  pose?: () => number | null
  /** The released sheet settled on detent `index`. */
  onDetent?: (index: number) => void
  /** On dismiss keep the released pose as the offset, so the caller's leave starts from there (default: reset to rest). */
  keepDismissOffset?: boolean
}

/**
 * Swipe down to dismiss, for anything that rises from the bottom (UiSheet, the search palette).
 * Follows the finger while dragging (`offset`, px, only downwards) and calls `dismiss` when the
 * drag went far or fast enough; otherwise the element springs back. Bind `handlers` on the
 * element that starts the drag.
 *
 * A finger (touch events, `useSheetTouch`) does it the iOS way: a drag that starts in scrolling
 * content scrolls it while it is not at the top, and moves the element once it is — the same
 * gesture can pass from one to the other. `dismiss` gets how far it was pulled (px), for a leave
 * that starts from there. A mouse or a pen (pointer events) drags from anywhere that is not
 * scrolled down. Drags that start in a field are left alone, so typing still works; a mouse's on a
 * button too.
 *
 * With `options.detents`, release projects the raw displacement (`PROJECTION`) to the nearest
 * detent and reports it via `onDetent`; only a pull past the lowest detent's close share or a
 * qualifying flick dismisses. `raw` is the finger displacement and `offset` the visual pose
 * (`visualPosition`): elastic over-drag is bounded and damped visually, never fed to the release
 * math. `pose` rebases a claimed drag onto a CSS settle in flight so it continues from there.
 */
/** Control and label targets whose own clicks/taps belong to the control, not to a sheet drag. */
const IGNORED_POINTER_TARGETS = 'input, textarea, select, button, a, label, [contenteditable]:not([contenteditable="false"]), [data-no-swipe]'

export function useSwipeDown(dismiss: (distance: number) => void, options: SwipeDownOptions = {}) {
  const offset = ref(options.rest?.() ?? 0)
  const raw = ref(offset.value)
  const dragging = ref(false)
  let start: { y: number; time: number; id: number; startPosition: number } | null = null
  /** Reduce Motion captured when the gesture began, so move handlers never query matchMedia. */
  let reduced = false

  const restPosition = () => options.rest?.() ?? 0
  const geometry = () => options.detents?.() ?? null
  const maxPosition = () => {
    const points = geometry()?.points
    return points?.length ? points[points.length - 1]!.position : Number.POSITIVE_INFINITY
  }

  function applyRaw(next: number) {
    raw.value = next
    offset.value = visualPosition(next, { max: maxPosition(), elastic: Boolean(options.elastic?.()), reducedMotion: reduced })
  }

  /** Captures the current rendered pose (if the caller supplied one) and freezes it under the finger. */
  function beginDrag() {
    reduced = Boolean(options.reducedMotion?.())
    const posed = options.pose?.()
    const current = posed !== null && posed !== undefined && Number.isFinite(posed) ? posed : restPosition()
    raw.value = current
    offset.value = current
    dragging.value = true
  }

  function settleRelease(velocity: number, keepOffset: boolean) {
    const released = offset.value
    const current = raw.value
    dragging.value = false
    const points = geometry()?.points
    if (points?.length) {
      const result = settleDetent(current, velocity, points)
      if (result === 'close') {
        if (!keepOffset) {
          raw.value = restPosition()
          offset.value = restPosition()
        }
        dismiss(released)
        return
      }
      const target = points[result]!.position
      raw.value = target
      offset.value = target
      options.onDetent?.(result)
      return
    }
    const dismissNow = dismisses(released, velocity)
    if (dismissNow) {
      if (!keepOffset) {
        raw.value = restPosition()
        offset.value = restPosition()
      }
      dismiss(released)
    } else {
      raw.value = restPosition()
      offset.value = restPosition()
    }
  }

  /** Puts the drag state back at rest (on open/afterLeave); leaves an in-flight leave untouched. */
  function reset() {
    start = null
    dragging.value = false
    reduced = false
    raw.value = restPosition()
    offset.value = restPosition()
  }

  // A parent's `v-model:detent` change moves the resting panel; never while a finger owns it.
  watch(restPosition, (next) => {
    if (dragging.value || start) return
    raw.value = next
    offset.value = next
  })

  function onPointerdown(event: PointerEvent) {
    // A finger is `useSheetTouch`'s: the browser would cancel its pointer as soon as it pans.
    if (event.pointerType === 'touch') return
    const target = event.target as HTMLElement | null
    if (target?.closest(IGNORED_POINTER_TARGETS)) return
    // Content scrolled down inside the element (a tall sheet): a downward drag
    // scrolls it back first, as on iOS, and never dismisses mid-scroll.
    for (let el = target; el && el !== event.currentTarget; el = el.parentElement) {
      if (el.scrollTop > 0) return
    }
    beginDrag()
    start = { y: event.clientY, time: event.timeStamp, id: event.pointerId, startPosition: raw.value }
    try {
      ;(event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId)
    } catch {
      // Synthetic pointers (and a browser that has already lost the pointer) have no capture to take.
    }
  }

  function onPointermove(event: PointerEvent) {
    if (!start || event.pointerId !== start.id) return
    applyRaw(start.startPosition + (event.clientY - start.y))
  }

  function end(event: PointerEvent, cancelled = false) {
    if (!start || event.pointerId !== start.id) return
    const elapsed = Math.max(1, event.timeStamp - start.time)
    const velocity = cancelled ? 0 : (raw.value - start.startPosition) / elapsed
    start = null
    settleRelease(velocity, Boolean(options.keepDismissOffset))
  }

  // The finger: the offset is the position, and a release is the same decision as the mouse's.
  const touch = useSheetTouch({
    position: () => raw.value,
    move: (position) => applyRaw(position),
    claim: () => beginDrag(),
    release: (_position, velocity) => settleRelease(velocity, Boolean(options.keepDismissOffset)),
    clamp: false,
  })

  const handlers = {
    pointerdown: onPointerdown,
    pointermove: onPointermove,
    pointerup: (event: PointerEvent) => end(event),
    pointercancel: (event: PointerEvent) => end(event, true),
    ...touch.handlers,
  }

  /** Inline style for the dragged element: follows the finger, no transition while dragging. */
  const dragStyle = computed(() =>
    offset.value ? { transform: `translateY(${offset.value}px)`, transition: dragging.value ? 'none' : undefined } : {},
  )

  return {
    offset: offset as Readonly<Ref<number>>,
    raw: raw as Readonly<Ref<number>>,
    dragging: dragging as Readonly<Ref<boolean>>,
    handlers,
    dragStyle,
    reset,
  }
}
