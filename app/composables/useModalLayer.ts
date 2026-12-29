import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import { computed, nextTick, onUnmounted, ref, toValue, watch } from 'vue'
import { wrapTab } from '../utils/focusWrap'
import { useBackDismiss } from './useBackDismiss'

/**
 * What a sheet or a dialog does to the rest of the app while it is open, as on
 * iOS: everything else stops taking part (the page, the search palette, a
 * sheet under a dialog — `inert`, so neither a tap nor Tab nor VoiceOver
 * reaches it), the page stops scrolling under it, focus moves into it (once
 * the rest is inert, so a focus trap underneath never sees it move) and goes
 * back to whatever opened it once it closes (once the layers below are
 * reachable again).
 *
 * Tab stays in the top-most layer (WAI-ARIA dialog): past its last control it
 * comes round to its first, Shift+Tab the other way (`utils/focusWrap.ts`), where
 * a native modal dialog hands it on to the browser's own controls.
 *
 * Layers stack: a dialog over a sheet makes the sheet inert too, and closing
 * the dialog gives the sheet back. Every layer is teleported to `<body>`, so
 * "everything else" is every other child of `<body>` (`#__nuxt` included).
 *
 * The system Back closes the top-most layer instead of leaving the page, and
 * a change of page closes them all (`close`, useBackDismiss.ts). An optional
 * `layerHref` (a router-resolved internal path) displays the layer's own
 * address on its history entry while keeping the page below; absent/invalid
 * keeps the legacy same-address entry. The logical history entry follows
 * `open` (removed as soon as it turns false), while the DOM, inert, scroll
 * lock and focus belong to the layer until its visual `afterLeave`.
 *
 * `useModalShown` tells the screens whether any layer is still on screen
 * (open, or on its way out), so they can hold a list change back until the
 * sheet that caused it has gone (`useSettled`). `useModalDepth` says how many:
 * for what stacks with every layer (a scrim over the status bar) rather than
 * once for all of them. `level` is this layer's 0-based stack slot while it is
 * in the stack (for ordered stacking contexts); `isTop()` is the top-owner
 * token for Escape and other top-only handlers (false while leaving).
 */
type Layer = {
  /** The layer's own elements (its scrim and panel), direct children of `<body>`. */
  elements: () => (HTMLElement | null | undefined)[]
  /** What takes focus when the layer opens again or has no live trigger. */
  initialFocus: () => HTMLElement | null | undefined
  /** What had focus when it opened: it gets it back on close. */
  trigger: HTMLElement | null
  /** Its own elements at enter/after nextTick, kept for trigger containment once removed from the DOM. */
  shells: HTMLElement[]
  /** `open` turned false: the logical entry is gone, the shell is leaving until afterLeave/unmount. */
  closing: boolean
  /** Enter finished its nextTick (the DOM exists or never will). */
  entered: boolean
}
const stack: Layer[] = []
/** Bumped on stack changes so `level` computeds in components update. */
const stackRevision = ref(0)
/** How many layers are on screen: open, or still leaving. */
const shownLayers = ref(0)
/** The elements this module made inert (it never undoes an `inert` it did not set). */
const madeInert = new Set<HTMLElement>()
/** The root's own `overflow` before the first layer locked it; null while unlocked. */
let lockedOverflow: string | null = null

let listening = false

/** Tab in the top-most layer comes round; a Tab with focus elsewhere (a viewer over the layer) is not ours. */
function onKeydown(event: KeyboardEvent) {
  const top = stack.at(-1)
  if (!top) return
  const active = document.activeElement
  if (active && active !== document.body && !contains(top, active)) return
  wrapTab(event, top.elements().filter((el): el is HTMLElement => Boolean(el)))
}

/** The one Tab listener, there while any layer is. */
function listen(on: boolean) {
  if (on === listening) return
  listening = on
  document[on ? 'addEventListener' : 'removeEventListener']('keydown', onKeydown)
}

/** Brings `inert` and the scroll lock in line with the stack. */
function apply() {
  const top = stack.at(-1)
  listen(Boolean(top))
  const keep = (top?.elements() ?? []).filter((el): el is HTMLElement => Boolean(el))
  for (const child of Array.from(document.body.children)) {
    if (!(child instanceof HTMLElement) || child instanceof HTMLScriptElement) continue
    const covered = Boolean(top) && !keep.some((el) => el === child || child.contains(el))
    if (covered && !child.inert) {
      child.inert = true
      madeInert.add(child)
    } else if (!covered && madeInert.has(child)) {
      child.inert = false
      madeInert.delete(child)
    }
  }
  for (const el of madeInert) if (!el.isConnected) madeInert.delete(el)

  const root = document.documentElement
  if (top && lockedOverflow === null) {
    lockedOverflow = root.style.overflow
    root.style.overflow = 'hidden'
  } else if (!top && lockedOverflow !== null) {
    root.style.overflow = lockedOverflow
    lockedOverflow = null
  }
}

function contains(layer: Layer, node: Node | null) {
  if (!node) return false
  return (
    layer.shells.some((el) => el.contains(node)) ||
    layer.elements().some((el) => Boolean(el) && el!.contains(node))
  )
}

function shellsOf(layer: Layer) {
  return layer.elements().filter((el): el is HTMLElement => Boolean(el))
}

/** Options of `useModalLayer`; `layerHref` is forwarded to `useBackDismiss` as a getter-safe address. */
export type ModalLayerOptions = {
  elements: () => (HTMLElement | null | undefined)[]
  initialFocus: () => HTMLElement | null | undefined
  close: () => void
  /** Optional internal router path displayed while the layer is open (legacy same-address without it). */
  layerHref?: MaybeRefOrGetter<string | undefined>
}

/**
 * Makes the component a modal layer while `open` is true. `elements` are its
 * scrim and panel (both teleported to `<body>`); `initialFocus` picks what
 * gets focus once it is open (the panel itself, or a field that should have the
 * keyboard in the opening tap; a sheet whose field waits for its rise names the
 * panel and moves focus itself later). `close` is how the layer closes itself: the system Back
 * and a change of page call it. Bind `afterLeave` to the panel's
 * `<Transition>`, so the layer counts as shown (and keeps its inert, scroll lock
 * and focus trap) until it has left; `afterLeave` also releases the layer on an
 * unmount mid-leave. `layerHref` is forwarded to `useBackDismiss` (a getter is
 * safe for reactive edition/replacement changes).
 */
export function useModalLayer(
  open: MaybeRefOrGetter<boolean>,
  {
    elements,
    initialFocus,
    close,
    layerHref,
  }: ModalLayerOptions,
): { afterLeave: () => void; level: ComputedRef<number>; isTop: () => boolean } {
  useBackDismiss(open, close, { layerHref })
  let layer: Layer | null = null
  let shown = false

  function markShown(value: boolean) {
    if (value === shown) return
    shown = value
    shownLayers.value += value ? 1 : -1
  }

  async function enter() {
    if (layer) return
    const active = document.activeElement
    const next: Layer = {
      elements,
      initialFocus,
      trigger: active instanceof HTMLElement && active !== document.body ? active : null,
      shells: [],
      closing: false,
      entered: false,
    }
    layer = next
    stack.push(next)
    stackRevision.value++
    next.shells = shellsOf(next)
    markShown(true)
    await nextTick()
    if (layer !== next) return
    next.entered = true
    if (!next.shells.length || !next.shells.some((el) => el.isConnected)) next.shells = shellsOf(next)
    if (next.closing && !next.shells.length) {
      release(false)
      return
    }
    apply()
    if (next.closing) return
    // Shut the rest first, then move focus. A focus trap the base does not own
    // (an app's vaul sheet, Reka UI's `FocusScope`) pulls focus back on a
    // `focusin` outside it; once the layers below are `inert` its pull finds
    // nothing to focus, so it cannot take the focus off the new layer (before,
    // it pulled it to its own element, which then went inert, and focus ended
    // on `<body>`: WebKit). The trigger is remembered already.
    // A field that already has focus keeps it (the keyboard comes up with the
    // sheet). UiSheet's `initialFocus` names the panel while its field waits for
    // the rise (stage 1: focus is inside at once for the trap and VoiceOver;
    // stage 2, in UiSheet, moves it to the field once the sheet is in place,
    // utils/sheetFocus.ts).
    const target = initialFocus()
    if (!contains(next, document.activeElement)) target?.focus({ preventScroll: true })
  }

  /** Logical reopen while the shell is still mounted (leave cancelled). */
  function reopen() {
    if (!layer) {
      void enter()
      return
    }
    if (!layer.closing) return
    layer.closing = false
    if (!layer.entered) return
    if (!layer.shells.length || !layer.shells.some((el) => el.isConnected)) layer.shells = shellsOf(layer)
    apply()
    if (contains(layer, document.activeElement)) return
    const target = initialFocus()
    if (target && target !== document.body) target.focus({ preventScroll: true })
  }

  /** `open` became false: history ownership leaves at once (useBackDismiss), the shell stays until afterLeave. */
  function markClosing() {
    if (!layer) return
    layer.closing = true
    if (layer.entered && !layer.shells.length) release(false)
  }

  /**
   * Visual release: removes the layer from the stack, lifts its inert/scroll
   * lock (leaving the next top covered) and restores focus only to a connected
   * trigger once the active layer below is exposed. Idempotent; also releases
   * on unmount and leave-cancel.
   */
  function release(force: boolean) {
    const closing = layer
    if (!closing) {
      markShown(false)
      return
    }
    if (!force && !closing.closing && toValue(open)) return
    const active = typeof document === 'undefined' ? null : document.activeElement
    const focusInside = !active || active === document.body || contains(closing, active)
    const wasTop = stack.at(-1) === closing
    const closingElements = containsShells(closing)
    layer = null
    const index = stack.indexOf(closing)
    if (index !== -1) stack.splice(index, 1)
    stackRevision.value++
    // A layer opened from this one (Progress → Finish) gives focus back to
    // where this one came from, since its own trigger is leaving with it.
    for (const other of stack) {
      if (other.trigger && closingElements.some((el) => el.contains(other.trigger!))) other.trigger = closing.trigger
    }
    apply()
    if (focusInside && typeof document !== 'undefined') {
      const newTop = stack.at(-1)
      if (wasTop) {
        // Wait until the layer below is active (not itself leaving) before moving focus into it.
        if (!newTop || !newTop.closing) {
          const fallback = newTop && !newTop.closing ? newTop.initialFocus() : null
          const target =
            closing.trigger?.isConnected
              ? closing.trigger
              : fallback && fallback.isConnected
                ? fallback
                : null
          if (target && target !== document.body && target !== document.activeElement) target.focus({ preventScroll: true })
        }
      } else if (newTop && !newTop.closing) {
        // The closing layer was under an active one and somehow held focus: hand it back to the top.
        const target = newTop.initialFocus()
        if (target && target !== document.body && target !== document.activeElement) target.focus({ preventScroll: true })
      }
    }
    markShown(false)
  }

  function containsShells(closing: Layer) {
    const live = shellsOf(closing)
    const seen = new Set<HTMLElement>()
    const all: HTMLElement[] = []
    for (const el of [...closing.shells, ...live]) {
      if (seen.has(el)) continue
      seen.add(el)
      all.push(el)
    }
    return all
  }

  watch(
    () => toValue(open),
    (isOpen) => {
      if (!import.meta.client) return
      if (isOpen) reopen()
      else markClosing()
    },
  )

  onUnmounted(() => {
    if (!import.meta.client) return
    release(true)
    markShown(false)
  })

  const level = computed(() => {
    stackRevision.value
    return layer ? stack.indexOf(layer) : -1
  })

  /** Whether this is the top-most live layer (not leaving): Escape and other top-only handlers check it. */
  function isTop() {
    return Boolean(layer) && layer === stack.at(-1) && !layer!.closing
  }

  return { afterLeave: () => release(false), level, isTop }
}

/** Whether a sheet or dialog is on screen: open, or still on its way out. */
export function useModalShown(): Readonly<Ref<boolean>> {
  return computed(() => shownLayers.value > 0)
}

/**
 * How many sheets and dialogs are on screen: open, or still on its way out
 * (a confirm over a sheet is 2). `useModalShown` is this above 0; the count is
 * for what an app draws once per layer, or once for all of them (the installed
 * app's status bar under the scrim: dim it when the count leaves 0, not at
 * every step).
 */
export function useModalDepth(): Readonly<Ref<number>> {
  return computed(() => shownLayers.value)
}
