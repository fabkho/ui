import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const SHEET = readFileSync(new URL('../app/components/ui/Sheet.vue', import.meta.url), 'utf8')
const MODAL = readFileSync(new URL('../app/composables/useModalLayer.ts', import.meta.url), 'utf8')
const CONFIRM = readFileSync(new URL('../app/components/ui/Confirm.vue', import.meta.url), 'utf8')
const BACK = readFileSync(new URL('../app/composables/useBackDismiss.ts', import.meta.url), 'utf8')

/**
 * Source contracts for the U2 layer lifecycle: threading `layerHref` without Sheet writing history,
 * the logical-close vs visual-release split in useModalLayer, top-only Escape/stack levels, and the
 * legacy path (no `layerHref` keeps useBackDismiss's same-address behavior).
 */
describe('sheet layerHref threading', () => {
  it('UiSheet offers an optional layerHref prop and forwards it as a getter without history writes', () => {
    expect(SHEET).toContain('layerHref?: string')
    expect(SHEET).toContain('layerHref: undefined')
    expect(SHEET).toContain('layerHref: () => props.layerHref')
    expect(SHEET).not.toMatch(/history\.(pushState|replaceState|go|back|forward)\b/)
    expect(SHEET).toContain("import { useModalLayer } from '../../composables/useModalLayer'")
  })

  it('useModalLayer accepts MaybeRefOrGetter layerHref and passes it to useBackDismiss', () => {
    expect(MODAL).toContain('layerHref?: MaybeRefOrGetter<string | undefined>')
    expect(MODAL).toContain('useBackDismiss(open, close, { layerHref })')
    expect(MODAL).toContain("import { useBackDismiss } from './useBackDismiss'")
    // The H1 owner keeps the option optional for legacy callers.
    expect(BACK).toContain('layerHref?: MaybeRefOrGetter<string | undefined>')
    expect(BACK).toContain('{ keepOnRouteChange = false, layerHref }: BackDismissOptions = {}')
  })

  it('keeps U1 header events and refs intact alongside the layer props', () => {
    expect(SHEET).toContain('headerMode?:')
    expect(SHEET).toContain('afterLeave: []')
    expect(SHEET).toContain('ready: [elements: SheetReadyElements]')
    expect(SHEET).toContain('defineExpose({ panel, body, scrim, header: headerExposed })')
    expect(SHEET).toContain('@after-leave="onAfterLeave"')
  })
})

describe('logical close vs visual release', () => {
  it('marks the layer closing on open=false and does not remove the stack until afterLeave or unmount', () => {
    expect(MODAL).toContain('function markClosing()')
    expect(MODAL).toContain('layer.closing = true')
    expect(MODAL).toContain('afterLeave: () => release(false)')
    expect(MODAL).toContain('function release(force: boolean)')
    expect(MODAL).toContain('if (!force && !closing.closing && toValue(open)) return')
    expect(MODAL).toContain('release(true)')
    // Logical reopen cancels the leave and keeps one stack slot.
    expect(MODAL).toContain('function reopen()')
    expect(MODAL).toContain('const level = computed(')
    expect(MODAL).toContain('stack.indexOf(layer)')
  })

  it('keeps inert, scroll lock and focus trap in the stack until the layer is released', () => {
    // `apply()` is driven by the stack top (which still includes a closing layer).
    expect(MODAL).toContain('const top = stack.at(-1)')
    expect(MODAL).toContain('if (top && lockedOverflow === null)')
    expect(MODAL).toContain('lockedOverflow = null')
    // Focus restores only once the layer below is active or the stack is empty.
    expect(MODAL).toContain('if (!newTop || !newTop.closing)')
    expect(MODAL).toContain('closing.trigger?.isConnected')
    expect(MODAL).toContain('newTop.initialFocus()')
    expect(MODAL).toContain('preventScroll: true')
  })

  it('transfers a child trigger when its parent layer releases and handles unmount idempotently', () => {
    expect(MODAL).toContain('closing.trigger')
    expect(MODAL).toContain('for (const other of stack)')
    expect(MODAL).toContain('closingElements.some((el) => el.contains(other.trigger!))')
    expect(MODAL).toContain('onUnmounted(() => {')
    expect(MODAL).toContain('markShown(false)')
    expect(SHEET).toContain('cancelMotion()')
    expect(SHEET).toContain("emit('afterLeave')")
  })
})

describe('stack levels and top-only Escape', () => {
  it('orders scrolling contexts by stack slot in Sheet and Confirm', () => {
    expect(MODAL).toContain('isTop: () => boolean')
    expect(MODAL).toContain('layer === stack.at(-1) && !layer!.closing')
    expect(SHEET).toContain('const scrimStyle = computed(() => ({ zIndex: 40 + layerRank.value * 20 }))')
    expect(SHEET).toContain('zIndex: 50 + layerRank.value * 20')
    expect(SHEET).not.toContain('z-40 touch-none bg-scrim')
    expect(SHEET).not.toContain('fixed inset-x-0 z-50')
    expect(CONFIRM).toContain('const scrimStyle = computed(() => ({ zIndex: 60 + layerRank.value * 20 }))')
    expect(CONFIRM).toContain('zIndex: 70 + layerRank.value * 20')
    expect(CONFIRM).not.toContain('z-60 touch-none bg-scrim')
    expect(CONFIRM).not.toContain('fixed inset-x-0 z-70')
  })

  it('Sheet and Confirm only close on Escape when they are the top live layer, ignoring composition', () => {
    expect(SHEET).toContain("const { afterLeave, level, isTop } = useModalLayer(open")
    expect(SHEET).toContain("if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return")
    expect(SHEET).toContain('if (!isTop()) return')
    expect(SHEET).toContain('event.stopImmediatePropagation()')
    expect(CONFIRM).toContain('const { afterLeave, level, isTop } = useModalLayer(open')
    expect(CONFIRM).toContain('if (!isTop()) return')
    expect(CONFIRM).toContain("if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return")
  })
})

describe('rejected/busy close keeps the history entry', () => {
  it('Confirm still refuses close while busy so useBackDismiss reconciles the live marker', () => {
    expect(CONFIRM).toContain('if (!props.busy) open.value = false')
    expect(BACK).toContain('function reconcile()')
    expect(BACK).toContain('if (want > depth)')
    expect(BACK).toContain('history.go(by)')
  })
})

describe('legacy callers without layerHref', () => {
  it('legacy useModalLayer callers stay valid and keep the same-address marker', () => {
    expect(MODAL).toContain('layerHref,')
    expect(MODAL).toContain('useBackDismiss(open, close, { layerHref })')
    // No eager string capture: the getter stays reactive for edition/replacement.
    expect(MODAL).not.toContain('toValue(layerHref)')
    expect(BACK).toContain('if (href) {')
    expect(BACK).toContain('// Legacy same-address copy (no token, no address).')
    expect(BACK).toContain('history.pushState(markerState(base?.state, level), \'\', \'\')')
  })
})
