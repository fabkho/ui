<script setup lang="ts">
import { useKeyboardViewport } from '../../composables/useKeyboardInset'
import { useModalLayer } from '../../composables/useModalLayer'
import { useScrollable } from '../../composables/useScrollable'
import { useSwipeDown } from '../../composables/useSwipeDown'
import { useSheetDetents } from '../../composables/useSheetDetents'
import { useUiText } from '../../composables/useUiText'
import UiSheetHeader from './SheetHeader.vue'
import { revealDelta, sheetLift } from '../../utils/keyboard'
import { durationToken, prefersReducedMotion } from '../../utils/motion'
import { sheetProgress, type SheetDetent } from '../../utils/sheetDrag'
import { afterRise, browserEnvironment, defersFieldFocus, fieldMayTakeFocus, panelIsRising, RISE_FOCUS_MARGIN } from '../../utils/sheetFocus'
import type { SheetRestore } from '../../utils/sheetRestore'
// A bottom sheet the iOS way: it rises over a scrim and stays above the page,
// closed by the scrim, Escape, swiping down, the system Back (useBackDismiss.ts)
// or any change of page. Three header modes: the legacy row (`ui.sheet.headerMode`
// or `headerMode: 'legacy'`, the default) is a text Cancel at the top left, the
// title and one action (`<testid>.cancel`, `<testid>.action`); `headerMode:
// 'fixed'` or `'overlay'` forces `UiSheetHeader` — in its default `centered` layout
// round ✕ left, optional title and action, in its opt-in `title` layout (the
// Friends style, `headerLayout: 'title'` or `ui.sheet.headerLayout`) a left 24/27
// title with an optional sibling `subtitle`, a top-right 32 px solid ✕ in a 44 px
// hit box, no header chrome and the panel's top inset hairline; `headerMode: 'none'`
// draws only the grabber and a screen-reader-only title. `#title`/`#subtitle`/
// `#actions` slots, `<testid>.close`, `.action` (a real action only), `.back` (a
// separate previous-step button) and `.sheetTitle`/`.compactTitle`/`.subtitle`.
// The header is always outside `[data-sheet-body]` (`fixed` above it, `overlay`
// over it); an optional `#footer` slot sits under the body, outside the scroller,
// and with detents counter-translates by `--sheet-offset` to stay on the viewport
// bottom. `maxHeight` caps the panel under the room ceiling. `size: 'full'` fills
// the near-full height. The panel publishes `data-detent-index`/`data-detent`,
// `data-dragging` and `--sheet-offset`; `lockScrollBelowTallest` locks the body
// scroller at lower detents. `ready` hands over `{ panel, body, header }`,
// `afterLeave` fires once the panel has gone, and optional `enter`/`leave` hooks
// can coordinate motion. The panel keeps its layer, inert, scroll lock and focus
// ownership in every mode.
// While it is open the rest of the app is out of reach (`inert`), the page
// does not scroll under it, and focus is inside it: on the panel at once, and
// then on the field marked `data-autofocus`. Where the field takes focus is
// utils/sheetFocus.ts's: on iOS in the tap that opened the sheet (iOS raises
// the keyboard only for a focus inside the tap), elsewhere once the sheet has
// finished rising (`data-moving` cleared), so the keyboard does not arrive while
// the panel is still on its own curve; `deferFocus` false keeps the tap-time
// focus everywhere. Closing gives focus back to what opened it
// (composables/useModalLayer.ts). A body that scrolls is a focusable, named
// region (tabindex 0, named by the title), so a keyboard user can scroll it
// (`useScrollable`); one that fits is not. With the keyboard up the sheet rides
// on it, the page holds still under it (iOS would pan it to the field; `pin`)
// and the focused field scrolls into view (composables/useKeyboardInset.ts).
//
// A sheet that leads to another page can come back when the member returns from
// it (the app keeps where it was; BetterReads: composables/useSheetRestore.ts),
// and `restore` says so: opened
// with it, the sheet is simply there, as if it had stayed open under that
// page — at its resting place with its scrim, its list scrolled where it was,
// nothing rising or fading in. A fresh open (no `restore`) still rises.

/** The elements a sheet's `ready` event and its coordinated motion hooks are handed. */
interface SheetReadyElements {
  panel: HTMLElement
  body: HTMLElement
  header: HTMLElement
}
/**
 * What an optional coordinated `enter`/`leave` hook receives. `elements` are
 * the panel and its scrim, header and body (the panel is passed in too);
 * `signal` aborts if the transition is cancelled or the sheet unmounts; call
 * `done` when finished and/or await `complete`, which also resolves at the
 * bound if the hook never finishes.
 */
interface SheetMotionContext {
  phase: 'enter' | 'leave'
  elements: { panel: HTMLElement; scrim: HTMLElement | null; header: HTMLElement | null; body: HTMLElement | null }
  signal: AbortSignal
  done: () => void
  complete: Promise<void>
}
type SheetMotionHook = (context: SheetMotionContext) => unknown
const open = defineModel<boolean>('open', { required: true })
const detent = defineModel<SheetDetent>('detent')

const props = withDefaults(
  defineProps<{
    /** The title in the middle of the header row, which is also the sheet's name for assistive tech. */
    title: string
    /** Names the sheet in `data-testid`; Cancel and the action get `<testid>.cancel` and `<testid>.action`. */
    testid: string
    /** The sheet's one action, at the right in the lamp colour; without it, nothing on the right. */
    action?: string
    /** The action is shown but not yet available (the form is not valid). */
    actionDisabled?: boolean
    /** The sheet is put back as it was left, without rising (its list scrolled where it was); `null` for a fresh open. */
    restore?: SheetRestore | null
    /** Added for Bookretreats: `false` leaves Cancel out, for a sheet only read (its action closes it). */
    cancel?: boolean
    /**
     * A step back in a sheet of several steps ("Back"), legacy header: the word stands at the left where Cancel
     * stands (it replaces Cancel) and emits `back` (`<testid>.back`); in the standard header it is a separate
     * button beside the round ✕. The sheet's owner changes the step. Escape, the scrim and a swipe down still
     * close the sheet. Default: none (Cancel, or nothing with `cancel` off).
     */
    back?: string
    /** Added for Libellus: the `data-autofocus` field takes focus once the sheet has finished rising, not in the opening tap (utils/sheetFocus.ts; on iOS it is the tap's by default). `false`: in the tap everywhere. */
    deferFocus?: boolean
    /**
     * Optional internal router path displayed on this layer's history entry while it is open
     * (`/book/K?with=…`, resolved/validated by `useBackDismiss`; never an origin or arbitrary URL). Absent or
     * invalid keeps the legacy same-address entry. A getter is passed to `useModalLayer`, so a reactive prop
     * change reconciles the address while the layer stays open.
     */
    layerHref?: string
    /**
     * Which header the sheet uses. `legacy` (the default, and from `ui.sheet.headerMode`) keeps the text
     * Cancel/Done row; `fixed` or `overlay` forces the standard `UiSheetHeader` — round ✕ always left (or top
     * right in its `title` layout), optional title and action, above the body (`fixed`) or over it (`overlay`);
     * `none` draws no header row at all, only the grabber and a screen-reader-only title wired to
     * `aria-labelledby` (for a sheet that brings its own head). One sheet opts in here; an app flips its
     * default in `app.config.ts`. The close button always closes; `cancel` and the left-word form of `back`
     * are legacy-only.
     */
    headerMode?: 'legacy' | 'fixed' | 'overlay' | 'none'
    /**
     * The standard header's layout: `centered` (the default, also from `ui.sheet.headerLayout`: round ✕ left,
     * centred title) or `title` (the Friends style: transparent header with no hairline, left 24/27 title that
     * wraps anywhere, optional subtitle beneath it, round ✕ top right with a 32 px solid face inside its 44 px
     * hit box, existing `back`/`action`/`#actions` trailing before the ✕). Ignored by the legacy and `none`
     * headers; the panel gains the Friends top inset hairline when `title` is active.
     */
    headerLayout?: 'centered' | 'title'
    /**
     * Optional subtitle under the title in the standard header (`title` layout; also rendered in `centered`
     * when given): a sibling caption, never concatenated into the heading's accessible name. `UiSheet` points
     * the dialog's `aria-describedby` at it; `#subtitle` customises its contents.
     */
    subtitle?: string
    /**
     * The panel's max-height as any CSS height (`'85dvh'`, `'min(90dvh, 720px)'`), always still clamped by the
     * sheet's room (`--sheet-room`, keyboard) and the top bar. Default: none (the room ceiling). Independent of
     * detents: it caps the panel, it does not fake a detent.
     */
    maxHeight?: string
    /**
     * With `detents`: keep the body scroller locked while the sheet rests at a lower detent (`data-detent-index`
     * above 0), so a map or head stays put until the tallest detent; the drag still reaches the tallest one.
     * Default: false.
     */
    lockScrollBelowTallest?: boolean
    /** The panel's height: the content's own (`content`) or near-full `dvh` (`full`). Default: `content`. */
    size?: 'content' | 'full'
    /** Standard header compact chrome (opaque surface and hairline, same controls); forwarded to `UiSheetHeader`. */
    compact?: boolean
    /** Draw the title in the standard header; `false` keeps it for the dialog's name only. Default: `true`. */
    showTitle?: boolean
    /** Standard header tone: `surface`, or `glass` over artwork (default `glass` for `overlay`, `surface` for `fixed`). */
    tone?: 'surface' | 'glass'
    /** The standard close button's name for assistive tech. Default: `ui.text.close`. */
    closeLabel?: string
    /** The standard header's action is running: disabled and `aria-busy`. */
    actionBusy?: boolean
    /**
     * Optional resting heights from the viewport bottom, sorted tallest first and deduplicated after
     * resolution: a number up to 1 is a share of the sheet's room, a number above 1 is CSS px, a string
     * is any CSS height (`50dvh`, `calc(50dvh + env(safe-area-inset-bottom))`) resolved in the browser
     * on viewport/keyboard/rotation changes. `v-model:detent` picks the resting one (default tallest);
     * release settles on the nearest projected detent and dismisses only past the lowest detent's
     * close threshold or a qualifying flick. Omitted or empty keeps the legacy one-height sheet.
     */
    detents?: readonly SheetDetent[]
    /** Bounded damped over-drag past the extremes of the detents; off by default, disabled by Reduce Motion. */
    elastic?: boolean
    /** Optional coordinated transition controlling the panel and scrim, instead of the default CSS; see `SheetMotionContext`. */
    enter?: SheetMotionHook
    /** Optional coordinated leave; must call `done`/resolve `complete` (bounded), including cancel/unmount. */
    leave?: SheetMotionHook
  }>(),
  {
    action: undefined,
    actionDisabled: false,
    restore: null,
    cancel: true,
    back: undefined,
    deferFocus: true,
    layerHref: undefined,
    headerMode: undefined,
    headerLayout: undefined,
    subtitle: undefined,
    maxHeight: undefined,
    lockScrollBelowTallest: false,
    size: 'content',
    compact: false,
    showTitle: true,
    tone: undefined,
    closeLabel: undefined,
    actionBusy: false,
    detents: undefined,
    elastic: false,
    enter: undefined,
    leave: undefined,
  },
)
const emit = defineEmits<{
  /** The action at the right was pressed; the sheet's owner decides what it does (usually closes the sheet). */
  action: []
  /** The left word (`back`) was pressed: the owner goes one step back. */
  back: []
  /** The standard header is in place and these elements are mounted (again on each open). */
  ready: [elements: SheetReadyElements]
  /** The panel and scrim have finished leaving (also when the sheet unmounts mid-leave). */
  afterLeave: []
}>()
defineSlots<{
  /** The sheet's content, in the body under the header (a body that scrolls, if what is in it is long). */
  default?: () => unknown
  /** Standard header: the title's contents, not its frame. */
  title?: () => unknown
  /** Standard header: grouped actions in the right-hand pill; wins over `action`. */
  /** Standard header: the subtitle's contents, under the heading (not inside it). */
  subtitle?: () => unknown
  /** Standard header: grouped actions in the right-hand pill; wins over `action`. */
  actions?: () => unknown
  /** Pinned under the body, outside the scrolling region (`data-sheet-footer`); with detents it stays at the viewport bottom via `--sheet-offset`. */
  footer?: () => unknown
}>()

const uiText = useUiText()
const appConfig = useAppConfig()
/** Which header this sheet uses: its own `headerMode`, else the app's `ui.sheet.headerMode`, else legacy. */
const resolvedHeaderMode = computed<'legacy' | 'fixed' | 'overlay' | 'none'>(() => props.headerMode ?? (appConfig.ui as { sheet?: { headerMode?: 'legacy' | 'fixed' | 'overlay' | 'none' } }).sheet?.headerMode ?? 'legacy')
const standard = computed(() => resolvedHeaderMode.value === 'fixed' || resolvedHeaderMode.value === 'overlay')
const headerless = computed(() => resolvedHeaderMode.value === 'none')
/** The standard header's layout: its own prop, else the app's `ui.sheet.headerLayout`, else centred. */
const resolvedHeaderLayout = computed<'centered' | 'title'>(() => props.headerLayout ?? (appConfig.ui as { sheet?: { headerLayout?: 'centered' | 'title' } }).sheet?.headerLayout ?? 'centered')
const titleLayout = computed(() => standard.value && resolvedHeaderLayout.value === 'title')
const headerTone = computed(() => props.tone ?? (resolvedHeaderMode.value === 'overlay' ? 'glass' : 'surface'))
const titleText = computed(() => props.title?.trim() ?? '')
const unnamed = computed(() => uiText.value.sheet || 'Sheet')
const slots = useSlots()
/** Only the header slots the caller actually gave: no slot, no empty forwarded slot or pill. */
const forwardedSlots = computed(() => {
  const forwarded: Record<string, () => unknown> = {}
  if (slots.title) forwarded.title = slots.title
  if (slots.subtitle) forwarded.subtitle = slots.subtitle
  if (slots.actions) forwarded.actions = slots.actions
  return forwarded
})

function close() {
  open.value = false
}

const scrim = useTemplateRef<HTMLElement>('scrim')
const panel = useTemplateRef<HTMLElement>('panel')
const body = useTemplateRef<HTMLElement>('body')
const legacyHeader = useTemplateRef<HTMLElement>('legacyHeader')
const headerComponent = useTemplateRef<{ getElement: () => HTMLElement | null }>('headerComponent')
const bareHeader = useTemplateRef<HTMLElement>('bareHeader')

const detentsState = useSheetDetents({
  detents: () => props.detents,
  modelValue: () => detent.value,
  onUpdate: (value) => (detent.value = value),
  panel: () => panel.value,
  active: () => open.value,
})
const dragOptIn = computed(() => Boolean(props.detents?.length || props.elastic))
const hasDetents = computed(() => Boolean(detentsState.geometry.value?.points.length))
/** The current detent's index (0 = tallest) and its original value, published as `data-detent-index`/`data-detent`. */
const detentIndex = computed(() => (hasDetents.value ? detentsState.activeIndex.value : undefined))
const detentValue = computed(() => (hasDetents.value ? detentsState.geometry.value?.points[detentsState.activeIndex.value]?.value : undefined))
/** `lockScrollBelowTallest`: the body stops scrolling while the sheet rests below its tallest detent. */
const scrollLocked = computed(() => props.lockScrollBelowTallest && hasDetents.value && detentsState.activeIndex.value > 0)

/** The panel's rendered translateY (px) while a CSS settle is in flight: read on a drag claim only, never per move. */
function currentPose(): number | null {
  const el = panel.value
  if (!el) return null
  const transform = getComputedStyle(el).transform
  if (!transform || transform === 'none') return null
  const match = /^matrix(3d)?\((.+)\)$/.exec(transform)
  if (!match) return null
  const values = match[2]!.split(',').map(Number)
  const y = match[1] ? values[13] : values[5]
  return typeof y === 'number' && Number.isFinite(y) ? y + lift.value : null
}

const { handlers, offset, dragging, reset: resetDrag } = useSwipeDown(close, {
  detents: () => detentsState.geometry.value,
  rest: () => detentsState.restingPosition.value,
  elastic: () => props.elastic,
  reducedMotion: prefersReducedMotion,
  pose: () => (dragOptIn.value ? currentPose() : null),
  onDetent: detentsState.select,
  keepDismissOffset: true,
})
/** The header element whichever mode is on: the standard `UiSheetHeader` or the legacy row. */
/** The header element whichever mode is on: the standard `UiSheetHeader`, the bare grabber row (`none`) or the legacy row. */
function headerElement(): HTMLElement | null {
  if (standard.value) return headerComponent.value?.getElement() ?? null
  if (headerless.value) return bareHeader.value
  return legacyHeader.value
}
const headerExposed = computed(() => headerElement())
/** Announces the mounted panel, body and header once they exist for an open. */
function announceReady() {
  void nextTick(() => {
    if (!open.value || !panel.value || !body.value) return
    const header = headerElement()
    if (!header) return
    emit('ready', { panel: panel.value, body: body.value, header })
  })
}
/** The body scrolls (a long list): then the keyboard has to reach it (WCAG 2.1.1), and it is a named region. */
const scrollable = useScrollable(body)

/** The field that wants the keyboard, if the sheet has one. */
function autofocusField() {
  return panel.value?.querySelector<HTMLElement>('[data-autofocus]') ?? null
}

/**
 * Armed while the field waits for the rise: it takes focus when `moving`
 * clears, or after the fallback, whichever is first. Null when the field takes
 * focus at once (see `waitsForRise`) and once it has been settled.
 */
let riseFocus: ReturnType<typeof afterRise> | null = null

/** Stage 2: the sheet is in place; the field takes focus unless the member has put it somewhere else. */
function focusField() {
  riseFocus = null
  const field = autofocusField()
  if (!open.value || !panel.value || !field || !fieldMayTakeFocus(document.activeElement, panel.value)) return
  field.focus({ preventScroll: true })
}

/**
 * Whether the field waits for the rise. Not for a sheet that is put back
 * (`restore`: no enter transition, nothing to wait for), under Reduce Motion
 * (nothing moves, so focus at once), where `deferFocus` is off, or where the
 * switch in utils/sheetFocus.ts says the device takes it in the tap (iOS).
 */
function waitsForRise() {
  return props.deferFocus && !props.restore && !prefersReducedMotion() && defersFieldFocus(browserEnvironment())
}

function stopWaitingForRise() {
  riseFocus?.cancel()
  riseFocus = null
}

const { afterLeave, level, isTop } = useModalLayer(open, {
  elements: () => [scrim.value, panel.value],
  // Stage 1: the panel while the field waits (focus trap, VoiceOver), else the field at once.
  initialFocus: () => (riseFocus ? panel.value : (autofocusField() ?? panel.value)),
  close,
  layerHref: () => props.layerHref,
})

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return
  if (!isTop()) return
  event.stopImmediatePropagation()
  close()
}
watch(open, (isOpen) => {
  if (!import.meta.client) return
  if (isOpen) {
    cancelLeaveFrame()
    fullTransform.value = false
    resetDrag()
    // Coming back (`restore`): the hairline is where the scroll left it, drawn with the sheet.
    scrolled.value = (props.restore?.scroll ?? 0) > 0
    resting.value = Boolean(props.restore)
    stopWaitingForRise()
    // The signal is `moving` clearing; the fallback is for when it comes late or never, and it ends the
    // rise itself, so a late signal cannot leave `data-moving` on a sheet standing still.
    if (waitsForRise()) riseFocus = afterRise(endRise, durationToken('sheet') + RISE_FOCUS_MARGIN, { stillRising: () => panelIsRising(panel.value) })
    window.addEventListener('keydown', onKeydown)
    if (props.restore) void putBack(props.restore.scroll)
    announceReady()
    void nextTick(measurePanelHeight)
  } else {
    stopWaitingForRise()
    followsKeyboard.value = false
    window.removeEventListener('keydown', onKeydown)
  }
})
onMounted(() => {
  if (open.value) announceReady()
})
onUnmounted(() => {
  if (!import.meta.client) return
  stopWaitingForRise()
  cancelMotion()
  cancelLeaveFrame()
  panelObserver?.disconnect()
  if (leavePending) {
    leavePending = false
    emit('afterLeave')
  }
  window.removeEventListener('keydown', onKeydown)
})

// ------------------------------------------------------------- the keyboard

const { inset: keyboard, room } = useKeyboardViewport(() => open.value, { pin: true })
/** How far the sheet sits up to clear the keyboard (its home-indicator padding may go behind it). */
const lift = computed(() => {
  if (!keyboard.value || !panel.value) return 0
  return sheetLift(keyboard.value, Number.parseFloat(getComputedStyle(panel.value).paddingBottom) || 0)
})
/** Which curve the panel's own movement is on: the keyboard's while it follows it, the sheet's after a drag. */
const followsKeyboard = ref(false)
watch(lift, () => (followsKeyboard.value = open.value))
watch(dragging, (now) => now && (followsKeyboard.value = false))

/** The panel's own height for legacy `--sheet-progress` (detents use the resolved tallest detent). */
const panelHeight = ref(0)
let panelObserver: ResizeObserver | undefined
function measurePanelHeight() {
  if (panel.value) panelHeight.value = panel.value.offsetHeight
}
onMounted(() => {
  if (!import.meta.client) return
  measurePanelHeight()
  if (panel.value && typeof ResizeObserver !== 'undefined') {
    panelObserver = new ResizeObserver(measurePanelHeight)
    panelObserver.observe(panel.value)
  }
})
// Keyboard lift/room changes (and rotation via the composable's listeners) re-resolve detents.
watch(
  [lift, room],
  () => {
    detentsState.refresh()
    measurePanelHeight()
  },
  { flush: 'post' },
)
/** Scrolls the sheet's body (and only it) so the focused field shows whole above the keyboard. */
function revealFocused() {
  const scroller = body.value
  const field = document.activeElement
  if (!scroller || !(field instanceof HTMLElement) || !scroller.contains(field)) return
  const margin = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--spacing-md')) || 0
  const delta = revealDelta(scroller.getBoundingClientRect(), field.getBoundingClientRect(), margin)
  if (delta) scroller.scrollTop += delta
}
watch(lift, async () => {
  await nextTick()
  revealFocused()
})
function onFocusin() {
  if (lift.value) revealFocused()
}

/** Stack slot of the live layer: scrim/panel z rise by 20 so a child scrim sits above its parent's panel. */
const layerRank = computed(() => Math.max(0, level.value))
const scrimStyle = computed(() => ({ zIndex: 40 + layerRank.value * 20 }))
/** Published on panel and scrim: 0 closed, 1 fully raised (visual pose; body scroll stays its own sentinel). */
const progress = computed(() => sheetProgress(offset.value, detentsState.geometry.value?.maxHeight ?? panelHeight.value))
const progressStyle = computed(() => ({ '--sheet-progress': `${progress.value}` }))
/**
 * While true the panel's inline transform is translateY(100%) off-screen: an open at a lower resting
 * detent starts there and rises to it, and a leave travels from its current/released offset to there
 * instead of the resting inline transform overriding the leave classes. Set one frame in so the CSS
 * transition has the target from/to it needs; coordinated enter/leave hooks keep owning their motion.
 */
const fullTransform = ref(false)
const panelStyle = computed(() => {
  const y = offset.value - lift.value
  const transform = fullTransform.value ? 'translateY(100%)' : y ? `translateY(${y}px)` : undefined
  return {
    transform,
    transition: dragging.value ? 'none' : undefined,
    zIndex: 50 + layerRank.value * 20,
    '--sheet-lift': `${lift.value}px`,
    '--sheet-room': room.value === null ? undefined : `${room.value}px`,
    '--sheet-detent-height': detentsState.geometry.value ? `${detentsState.geometry.value.maxHeight}px` : undefined,
    '--sheet-progress': `${progress.value}`,
    '--sheet-offset': `${offset.value}px`,
  }
})
/** `maxHeight` prop: the panel's max-height, always clamped by the room ceiling (keyboard included). */
const maxHeightStyle = computed(() =>
  props.maxHeight
    ? { maxHeight: `min(${props.maxHeight}, calc(100dvh - var(--bar-top) - var(--spacing-sm) - var(--sheet-lift, 0px)), calc(var(--sheet-room, 100dvh) - var(--bar-top) - var(--spacing-sm)))` }
    : undefined,
)

// --------------------------------------------------------- scrolled content

/** The body is scrolled: a hairline under the header keeps the rows from running into it. */
const scrolled = ref(false)
function onScroll() {
  scrolled.value = (body.value?.scrollTop ?? 0) > 0
}

const titleId = useId()
/** The subtitle's id: the dialog's `aria-describedby` target when a subtitle is present in the standard header. */
const subtitleId = computed(() => `${titleId}-subtitle`)
const subtitleVisible = computed(() => Boolean(props.subtitle?.trim() || slots.subtitle))

// ------------------------------------------------------------------ motion

/**
 * The panel is still rising (or sliding away): it carries `data-moving` until
 * its transition has ended, so whatever has to wait for the sheet to be in
 * place (the Playwright flows tapping a star) can wait for that rather than
 * guess from where it happens to be.
 */
const moving = ref(false)
/**
 * The end of the rise, for the fallback (utils/sheetFocus.ts): it only comes this far once
 * the panel says it is not on its way any more, so `data-moving` coming off here is the truth
 * about a sheet standing still, and the watcher below moves focus on the render after it.
 * The panel's own end-of-enter is the usual way there.
 */
function endRise() {
  moving.value = false
}

// The rise is over: the field waiting for it takes focus.
// After the render, so `data-moving` is already off the panel when the field takes focus.
watch(
  moving,
  (now) => {
    if (now || !riseFocus) return
    riseFocus.settled()
    focusField()
  },
  { flush: 'post' },
)
/**
 * The sheet is being put back (`restore`): its enter transitions are off, for
 * this opening only. Set as it opens, before it is drawn, and cleared once it
 * is, so the way out is the usual one.
 */
const resting = ref(false)

/** Scrolls the body to where it was, once the content is in (before the first frame is painted). */
async function putBack(scroll: number) {
  await nextTick()
  if (body.value) body.value.scrollTop = scroll
  resting.value = false
}

/**
 * The panel and what is in it stay mounted until the sheet has slid away, and
 * are only hidden (`v-show`) for the leave: with `v-if`, Vue unmounts the
 * content at once and keeps just the element for the transition, so a
 * component with a life of its own (the shelf's 3D row, which frees its canvas
 * when it unmounts) went blank while the sheet was still on its way down.
 */
const rendered = ref(open.value)
watch(open, (isOpen) => isOpen && (rendered.value = true))

/** Optional coordinated motion: the hook controls the transition instead of the default CSS. */
const customMotion = computed(() => Boolean(props.enter || props.leave))
/** Only handed to the Transition in coordinated mode; in CSS mode Vue must own the hooks. */
const enterHook = computed(() => (customMotion.value ? onEnter : undefined))
const leaveHook = computed(() => (customMotion.value ? onLeave : undefined))
/** A hook that never finishes is released anyway (ms): the bound the plan asks for. */
const MOTION_BOUND = 2000
type ActiveMotion = { controller: AbortController; finish: () => void; cancel: () => void }
let activeMotion: ActiveMotion | null = null

function cancelMotion() {
  const motion = activeMotion
  if (!motion) return
  activeMotion = null
  motion.cancel()
}

/**
 * Runs one coordinated hook: hands it the elements, an abort signal and both
 * completion forms (a `done` callback and a `complete` promise). Whichever of
 * done/promise/timeout comes first finishes the transition once; cancel/unmount
 * aborts the signal and resolves `complete` once without letting Vue finish a
 * transition the browser cancelled.
 */
function runMotion(phase: 'enter' | 'leave', el: HTMLElement, done: () => void) {
  const hook = phase === 'enter' ? props.enter : props.leave
  if (!hook || (phase === 'enter' && resting.value)) {
    done()
    return
  }
  cancelMotion()
  const controller = new AbortController()
  let finished = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let resolveComplete!: () => void
  const complete = new Promise<void>((resolve) => (resolveComplete = resolve))
  function cancel() {
    if (finished) return
    finished = true
    clearTimeout(timer)
    controller.abort()
    resolveComplete()
  }
  function finish() {
    if (finished) return
    finished = true
    clearTimeout(timer)
    if (activeMotion && activeMotion.finish === finish) activeMotion = null
    resolveComplete()
    done()
  }
  const motion: ActiveMotion = { controller, finish, cancel }
  timer = setTimeout(finish, MOTION_BOUND)
  activeMotion = motion
  const context: SheetMotionContext = {
    phase,
    elements: { panel: el, scrim: scrim.value, header: headerElement(), body: body.value },
    signal: controller.signal,
    done: finish,
    complete,
  }
  try {
    const result = hook(context)
    if (result && typeof (result as PromiseLike<unknown>).then === 'function') Promise.resolve(result).then(finish, finish)
  } catch {
    finish()
  }
}

function onBeforeEnter() {
  if (resting.value) {
    moving.value = false
    fullTransform.value = false
    return
  }
  moving.value = true
  startEnterFromBottom()
}
function onEnter(el: Element, done: () => void) {
  runMotion('enter', el as HTMLElement, done)
}
function onAfterEnter() {
  moving.value = false
  fullTransform.value = false
  cancelLeaveFrame()
}
function onEnterCancelled() {
  moving.value = false
  fullTransform.value = false
  cancelLeaveFrame()
  cancelMotion()
}
let leaveFrame: number | undefined
function cancelLeaveFrame() {
  if (leaveFrame !== undefined) cancelAnimationFrame(leaveFrame)
  leaveFrame = undefined
}
/** A fresh open of a lower resting detent still rises from off-screen: start at 100%, then show the detent. */
function startEnterFromBottom() {
  cancelLeaveFrame()
  fullTransform.value = false
  if (!import.meta.client || customMotion.value || offset.value === 0) return
  fullTransform.value = true
  leaveFrame = requestAnimationFrame(() => {
    leaveFrame = requestAnimationFrame(() => {
      leaveFrame = undefined
      if (open.value) fullTransform.value = false
    })
  })
}
/** Rebase the leave from a released drag offset: after leave-active is in place, travel to 100%. */
function startLeaveFromReleased() {
  cancelLeaveFrame()
  fullTransform.value = false
  if (!import.meta.client || customMotion.value || offset.value === 0) return
  leaveFrame = requestAnimationFrame(() => {
    leaveFrame = requestAnimationFrame(() => {
      leaveFrame = undefined
      if (leavePending) fullTransform.value = true
    })
  })
}
let leavePending = false
function onBeforeLeave() {
  moving.value = true
  leavePending = true
  startLeaveFromReleased()
}
function onLeave(el: Element, done: () => void) {
  runMotion('leave', el as HTMLElement, done)
}
function onLeaveCancelled() {
  moving.value = false
  leavePending = false
  fullTransform.value = false
  cancelLeaveFrame()
  resetDrag()
  cancelMotion()
}
function onAfterLeave() {
  moving.value = false
  leavePending = false
  fullTransform.value = false
  cancelLeaveFrame()
  resetDrag()
  if (!open.value) rendered.value = false
  afterLeave()
  emit('afterLeave')
}

defineExpose({ panel, body, scrim, header: headerExposed })
</script>

<template>
  <Teleport to="body">
    <Transition name="scrim" :css="!resting && !customMotion">
      <div v-if="open || (customMotion && rendered)" ref="scrim" class="pointer-events-auto fixed inset-0 touch-none bg-scrim" :style="[scrimStyle, progressStyle]" aria-hidden="true" :data-testid="`${testid}.scrim`" @click="close" />
    </Transition>
    <Transition
      v-if="rendered"
      name="sheet"
      :css="!resting && !customMotion"
      appear
      @before-enter="onBeforeEnter"
      @enter="enterHook"
      @after-enter="onAfterEnter"
      @enter-cancelled="onEnterCancelled"
      @before-leave="onBeforeLeave"
      @leave="leaveHook"
      @after-leave="onAfterLeave"
      @leave-cancelled="onLeaveCancelled"
    >
      <section
        v-show="open"
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        :aria-describedby="standard && subtitleVisible ? subtitleId : undefined"
        tabindex="-1"
        class="sheet safe-bottom screen-bottom pointer-events-auto fixed inset-x-0 mx-auto flex w-full max-w-(--size-max-content) flex-col rounded-t-sheet bg-surface-sheet shadow-sheet outline-none"
        :class="[followsKeyboard && 'follows-keyboard', size === 'full' && 'sheet-full', hasDetents && 'has-detents', titleLayout && 'sheet-title-layout']"
        :style="[panelStyle, maxHeightStyle]"
        :data-testid="testid"
        :data-moving="moving || undefined"
        :data-keyboard="keyboard > 0 || undefined"
        :data-header-mode="resolvedHeaderMode !== 'legacy' ? resolvedHeaderMode : undefined"
        :data-detent-index="detentIndex"
        :data-detent="detentValue"
        :data-dragging="dragging || undefined"
        :data-compact="(standard && compact) || undefined"
        :data-detents="hasDetents || undefined"
        v-on="handlers"
        @focusin="onFocusin"
      >
        <!-- iOS 26's geometry, measured: the grabber 36 × 5 pt, 5 pt below the
             top edge; the title row 44 pt high, 16 pt below the top edge (so
             the title sits 38 pt down), ending 60 pt down. Both sides are as
             wide as the wider of Cancel and the action (each holds an invisible
             copy of the other), so the title stays centred and a long one wraps
             (more lines at large text, WCAG 1.4.4) instead of pushing Cancel aside. -->
        <template v-if="standard">
          <div class="pointer-events-none" :class="resolvedHeaderMode === 'overlay' ? 'absolute inset-x-0 top-0 z-10' : 'relative shrink-0'">
            <UiSheetHeader
              ref="headerComponent"
              :testid="testid"
              :title="title"
              :heading-id="titleId"
              :header-layout="resolvedHeaderLayout"
              :subtitle="subtitle"
              :subtitle-id="subtitleId"
              :show-title="showTitle"
              :compact="compact"
              :tone="headerTone"
              :close-label="closeLabel"
              :action="action"
              :action-disabled="actionDisabled"
              :action-busy="actionBusy"
              :back="back"
              @close="close"
              @action="emit('action')"
              @back="emit('back')"
              data-no-swipe
            >
              <template v-for="(_, name) in forwardedSlots" :key="name" #[name]>
                <slot :name="name" />
              </template>
            </UiSheetHeader>
          </div>
        </template>
        <template v-else-if="headerless">
          <div ref="bareHeader" class="sheet-bare-header relative shrink-0 touch-none pt-md" :data-testid="`${testid}.header`">
            <span
              class="pointer-events-none absolute inset-x-0 top-(--spacing-grabber) mx-auto h-(--size-grabber-height) w-(--size-grabber) rounded-pill bg-ink-ghost"
              aria-hidden="true"
            />
            <h2 :id="titleId" :data-testid="`${testid}.sheetTitle`" class="sr-only">{{ titleText || unnamed }}</h2>
          </div>
        </template>
        <header v-else ref="legacyHeader"
          class="relative box-content grid min-h-(--size-touch) shrink-0 touch-none grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-sm px-ml pt-md"
        >
          <span
            class="pointer-events-none absolute inset-x-0 top-(--spacing-grabber) mx-auto h-(--size-grabber-height) w-(--size-grabber) rounded-pill bg-ink-ghost"
            aria-hidden="true"
          />
          <div class="grid justify-items-start">
            <button
              v-if="back"
              type="button"
              class="col-start-1 row-start-1 -ml-sm min-h-(--size-touch) px-sm text-body text-ink-muted hover:text-ink"
              :data-testid="`${testid}.back`"
              @click="emit('back')"
              data-no-swipe
            >
              {{ back }}
            </button>
            <button
              v-else-if="cancel"
              type="button"
              class="col-start-1 row-start-1 -ml-sm min-h-(--size-touch) px-sm text-body text-ink-muted hover:text-ink"
              :data-testid="`${testid}.cancel`"
              @click="close"
              data-no-swipe
            >
              {{ uiText.cancel }}
            </button>
            <span v-if="action" class="invisible col-start-1 row-start-1 -ml-sm px-sm text-body font-semibold" aria-hidden="true">{{ action }}</span>
          </div>
          <h2 :id="titleId" class="min-w-0 py-xs text-center text-body font-semibold wrap-anywhere" :data-testid="`${testid}.sheetTitle`">{{ title }}</h2>
          <div class="grid justify-items-end">
            <button
              v-if="action"
              type="button"
              :disabled="actionDisabled"
              class="col-start-1 row-start-1 -mr-sm min-h-(--size-touch) px-sm text-body font-semibold text-accent-ink disabled:text-ink-ghost"
              :data-testid="`${testid}.action`"
              @click="emit('action')"
              data-no-swipe
            >
              {{ action }}
            </button>
            <span class="invisible col-start-1 row-start-1 -mr-sm px-sm text-body" aria-hidden="true">{{ back || uiText.cancel }}</span>
          </div>
          <span class="rule pointer-events-none absolute inset-x-0 bottom-0 h-(--stroke-hairline) bg-hairline-strong" :class="scrolled && 'on'" aria-hidden="true" />
        </header>
        <!-- `md` between the title row and the content, and `md` under it above
             the home indicator / Android's navigation (Material's least). -->
        <div
          ref="body"
          data-sheet-body
          class="body min-h-0 flex-1 overflow-y-auto overscroll-contain px-ml pb-md"
          :class="[standard && resolvedHeaderMode === 'overlay' ? 'pt-0' : 'pt-md', scrollLocked && 'overflow-y-hidden']"
          :role="scrollable ? 'region' : undefined"
          :aria-labelledby="scrollable ? titleId : undefined"
          :tabindex="scrollable ? 0 : undefined"
          @scroll.passive="onScroll"
        >
          <slot />
        </div>
        <div
          v-if="$slots.footer"
          class="sheet-footer shrink-0"
          :class="hasDetents && 'sheet-footer-pinned'"
          :style="hasDetents && dragging ? { transition: 'none' } : undefined"
          data-sheet-footer
        >
          <slot name="footer" />
        </div>
      </section>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sheet {
  /* At its tallest it stops `sm` under the status bar (or under `barTop` in a
     browser tab), as iOS 26's large detent stops just under it; with the
     keyboard up, never above the screen's top either: no taller than what the
     keyboard leaves in view (`--sheet-room`), even where Safari has panned down
     to the focused field and the lift reads 0. */
  max-height: min(
    calc(100dvh - var(--bar-top) - var(--spacing-sm) - var(--sheet-lift, 0px)),
    calc(var(--sheet-room, 100dvh) - var(--bar-top) - var(--spacing-sm))
  );
  transition: transform var(--duration-sheet) var(--ease-sheet);
}

/* Friends title layout: the panel's top edge keeps the inset hairline (the transparent header draws no rule). */
.sheet-title-layout {
  box-shadow: var(--shadow-sheet), inset 0 var(--stroke-rule) var(--color-hairline-strong);
}

/* With detents the panel is translated down by `--sheet-offset`; the footer counter-translates so it stays on the
   viewport's bottom edge at every resting detent (an app may clamp it with its own offset). */
.sheet-footer-pinned {
  transform: translateY(calc(-1 * var(--sheet-offset, 0px)));
  transition: transform var(--duration-sheet) var(--ease-sheet);
}

/* Near-full height (`size: 'full'`): the same ceiling as max-height, filled. */
.sheet-full {
  height: min(
    calc(100dvh - var(--bar-top) - var(--spacing-sm) - var(--sheet-lift, 0px)),
    calc(var(--sheet-room, 100dvh) - var(--bar-top) - var(--spacing-sm))
  );
}

/* Opt-in detents: the tallest detent is the panel's height, so translating by a detent's position
   leaves its height visible from the viewport bottom. `--sheet-detent-height` is the resolved px. */
.sheet.has-detents {
  height: var(--sheet-detent-height);
}

/* iOS 26's form accessory bar (‹ › ✓, a pill over the keyboard) is outside the visual viewport and
   draws a snapshot of the page lying under it, which no CSS reaches: only content shows there. The
   body ends at the viewport's bottom (the keyboard's edge); under it the sheet's own plain surface
   goes on for three touch targets, so the pill shows calm sheet colour and not a list row behind. */
.sheet[data-keyboard]::after {
  position: absolute;
  top: 100%;
  right: 0;
  left: 0;
  height: calc(var(--size-touch) * 3);
  background-color: var(--color-surface-sheet);
  content: '';
  pointer-events: none;
}

/* Riding up and down with the iOS keyboard, on its curve (as the search palette does). */
.sheet.follows-keyboard {
  transition: transform var(--duration-keyboard) var(--ease-keyboard);
}

.sheet-enter-active {
  transition: transform var(--duration-sheet) var(--ease-sheet);
}
.sheet.sheet-leave-active {
  transition: transform var(--duration-sheet-exit) var(--ease-exit);
}
.sheet-enter-from,
.sheet-leave-to {
  transform: translateY(100%);
}

/* A body that scrolls takes the focus for the arrow keys and Page Up/Down: its ring sits inside, the panel clips. */
.body:focus-visible {
  outline: var(--stroke-focus) solid var(--color-accent);
  outline-offset: calc(-1 * var(--stroke-focus));
}

/* The header's hairline shows once the body has scrolled under it. */
.rule {
  opacity: 0;
  transition: opacity var(--duration-quick) var(--ease-standard);
}
.rule.on {
  opacity: 1;
}

.scrim-enter-active {
  transition: opacity var(--duration-sheet) var(--ease-standard);
}
.scrim-leave-active {
  transition: opacity var(--duration-sheet-exit) var(--ease-exit);
}
.scrim-enter-from,
.scrim-leave-to {
  opacity: 0;
}
</style>
