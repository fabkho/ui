<script setup lang="ts">
import UiIcon from './Icon.vue'
import { useModalLayer } from '../../composables/useModalLayer'
import { usePaletteKeyboard } from '../../composables/usePaletteKeyboard'
import { useSwipeDown } from '../../composables/useSwipeDown'
import { useUiText } from '../../composables/useUiText'
// A search palette (added for Bookretreats; Libellus' search palette, `components/shell/SearchOverlay.vue`,
// without its morph out of the tab bar): over the page, which stays put behind it, blurred and veiled, a raised
// card right above the keyboard. The query row is at its bottom (the search glyph in the lamp colour, the field,
// clear, and the divider and row's end — the `action` slot, Cancel by default); the answers, the default
// slot, stand above it, the nearest at the bottom. Closed by Cancel, a tap on the page behind, a swipe down,
// Escape or the system Back. A modal layer (useModalLayer): the rest of the app is inert, and focus goes back to
// what opened it.
//
// The query is the app's: `v-model:query`, and everything else given to the component goes to the `<input>`
// (`maxlength`, `name`, `autocapitalize`, the combobox's `aria-expanded` / `aria-controls` /
// `aria-activedescendant`, `@input`, `@keydown`). `cleared` follows a tap on clear.
//
// Opening, as Libellus does it: the palette is laid out and the query focused while the palette is fully there,
// and only then does it rise and fade in (Web Animations). On iOS a field that takes the keyboard inside a
// layer that is transparent at that moment leaves that layer's scrolling list dead under the finger: the pan
// goes to the page behind (r10, measured in the iOS Simulator; a Vue `<Transition>` puts its `enter-from`
// opacity on before the focus could come). Interruptible both ways: a close mid-opening plays back from where
// the opening had got to, and the other way round.
//
// `inline` (added for Einkauf's add field, `polish`: the input at rest *is* the palette): the card is not a
// layer but a panel standing in the page — the same card, chrome and query row, drawn where the app put it,
// with the answers in its own room above the field. Nothing of a mode change: no teleport, no veil, no
// `inert` on the rest of the app, no rise or fade, and no focus taken (the app's field is focused by the
// finger that tapped it). `open` still means „the answers are out"; the card stands either way, at rest as
// its query row alone. Escape and a swipe down still close it — closed, the app's field is blurred.
import { durationToken, easingToken, prefersReducedMotion, timeAt } from '../../utils/motion'

defineOptions({ inheritAttrs: false })

/** Whether the palette is open (`v-model:open`); closing it is the caller's to see here. */
const open = defineModel<boolean>('open', { required: true })
/** The query (`v-model:query`): the field's text, and the app filters its answers by it. */
const query = defineModel<string>('query', { required: true })
const props = withDefaults(
  defineProps<{
    /** The dialog's name, also the field's. */
    label: string
    /** The field's placeholder, in the app's words. */
    placeholder: string
    /** The clear button's name. */
    clear: string
    /** Cancel's word, where the `action` slot is not given; the layer's own (`ui.text.cancel`) by default. */
    cancel?: string
    /** What the polite live region says (how many answers came). */
    status?: string
    /** `data-testid` prefix: `Palette`, `Backdrop`, `Query`, `Clear`, `Cancel`, `Status`. */
    testid: string
    /**
     * A panel in the page, not a modal layer over it (see the top of this file): the card stands at rest,
     * and `open` only says whether the answers are out. Default `false`, the layer it has always been.
     */
    inline?: boolean
    /**
     * A close the app wraps in a transaction of its own — Einkauf's `morph` (`~/utils/viewTransition`): awaited
     * before the palette closes itself, on every way out (Cancel, the `action` slot's own, a tap on the veil, a
     * swipe down, Escape, the system Back). The palette writes `open` itself, *after* it resolves, so the state
     * change lands inside the app's transition instead of after it; a consumer that writes the model in there as
     * well makes the palette's own write a no-op. Omitted, the palette closes as it always has.
     */
    beforeClose?: () => void | Promise<void>
  }>(),
  { cancel: undefined, status: '', inline: false, beforeClose: undefined },
)
const emit = defineEmits<{
  /** A tap on clear emptied the query (the app clears its answers). */
  cleared: []
}>()
/**
 * The answers, drawn above the query row, the nearest at the bottom (`default`), and what stands at
 * the row's end after the divider (`action`): the app's action, or Cancel by default.
 */
defineSlots<{ default?: () => unknown; action?: () => unknown }>()

const uiText = useUiText()
const cancelWord = computed(() => props.cancel ?? uiText.value.cancel)
const id = useId()

/**
 * The answers' room in the document, and what the combobox's `aria-controls` names: the card's own id, so two
 * palettes on one page never point at each other's list. The room stands whenever the card does — hidden, in a
 * panel at rest — because a required `aria-controls` has to name something that is there.
 */
const answersId = `${id}-answers`

const veil = useTemplateRef<HTMLElement>('veil')
const palette = useTemplateRef<HTMLElement>('palette')
const input = useTemplateRef<HTMLInputElement>('input')

/** On screen: open, or still on its way out — and in a panel, always (it is the app's input at rest). */
const rendered = ref(false)
/** The card in the document: the layer's while it is open or leaving, the panel's from the start. */
const standing = computed(() => props.inline || rendered.value)
/** On its way out: no taps any more. */
const closing = ref(false)

/**
 * The palette's one way out — Cancel, the action slot's own, the veil, a swipe down, Escape, the system Back.
 *
 * With a `beforeClose` the app's transaction runs first and the model is written after it, so a close the app
 * wraps in a View Transition is *inside* that transition (Einkauf's morph from the finish circle). The write
 * happens whatever the app's function did: a transition that throws, or asks the browser for one it refuses,
 * must never leave the palette standing over a member who asked it to go. Without one it is the plain write
 * it has always been.
 */
async function close() {
  try {
    await props.beforeClose?.()
  } finally {
    open.value = false
  }
}

function clearQuery() {
  query.value = ''
  emit('cleared')
}

function onWindowKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') void close()
}

// Not a layer as a panel: nothing of the app goes inert, focus stays where the finger put it, and the system
// Back keeps its meaning (it leaves the page; Escape is what closes the panel).
const layerOpen = computed(() => !props.inline && open.value)
const { afterLeave } = useModalLayer(layerOpen, {
  elements: () => [veil.value, palette.value],
  initialFocus: () => input.value,
  close,
})

// ------------------------------------------------------------- motion

type Direction = 'open' | 'close'
let animations: Animation[] = []
let running: Direction | null = null

/** Where the running animations have got to, as a share of the opening; null with none running. */
function shown(): number | null {
  const first = animations[0]
  if (!first || !running) return null
  const progress = first.effect?.getComputedTiming().progress ?? 0
  return running === 'open' ? progress : 1 - progress
}

/** Keyframes are written for the opening; the close plays them back to front. */
function oriented(frames: Keyframe[], direction: Direction): Keyframe[] {
  if (direction === 'open') return frames
  return frames.map((frame) => ({ ...frame, offset: 1 - (frame.offset ?? 0) })).reverse()
}

/** docs/MOTION.md, Search palette: it rises `lg` and fades in with its veil; Reduce Motion, a cross-fade in place. */
function frames(reduced: boolean): [HTMLElement | null, Keyframe[]][] {
  const fade: Keyframe[] = [
    { opacity: 0, offset: 0 },
    { opacity: 1, offset: 1 },
  ]
  const rise = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--spacing-lg')) || 0
  const card: Keyframe[] = reduced
    ? fade
    : [
        { opacity: 0, translate: `0 ${rise}px`, offset: 0 },
        { opacity: 1, translate: '0 0', offset: 1 },
      ]
  return [
    [veil.value, fade],
    [palette.value, card],
  ]
}

/**
 * Plays the opening or the close from wherever the screen is now (the other one's point, if it was running).
 * A panel does not play: its answers are out or they are not, and the card is the app's input either way.
 */
function play(direction: Direction) {
  if (props.inline) return settle(direction)
  const reduced = prefersReducedMotion()
  const at = shown() ?? (direction === 'open' ? 0 : 1)
  for (const animation of animations) animation.cancel()
  running = direction
  const duration = reduced ? durationToken('standard') : durationToken(direction === 'open' ? 'sheet' : 'sheet-exit')
  const easing = reduced ? easingToken('standard') : easingToken(direction === 'open' ? 'sheet' : 'exit')
  const elapsed = duration * timeAt(easing, direction === 'open' ? at : 1 - at)
  const started: Animation[] = []
  for (const [element, keyframes] of frames(reduced)) {
    if (!element) continue
    const animation = element.animate(oriented(keyframes, direction), { duration, easing, fill: 'both' })
    animation.currentTime = elapsed
    started.push(animation)
  }
  animations = started
  const first = started[0]
  if (!first) return settle(direction)
  first.onfinish = () => {
    if (animations === started) settle(direction)
  }
}

/** The motion is over: let go of the animations (the palette stands as its style says), or of the palette. */
// ------------------------------------------------- a tap on a moving palette is no tap
//
// The card rides the keyboard (and springs back from a swipe) on a `transform` transition. While that transition
// runs, the control under the finger is not the one the eye picked a moment ago (Einkauf's add palette report,
// 2026-12-30: the confirm slipped into the plus's place and added the item with the old count). So while a
// transform transition runs on the card, every tap aimed inside it is swallowed — before it reaches the control —
// and `pointerdown`'s default is prevented too, so a field that already has the keyboard keeps it. A tap after the
// card stands works exactly as before; keyboard input is never touched.
let movingTransitions = 0

/** The transform transitions in flight on the card (a count so an interrupted transition cannot clear early). */
function onTransitionRun(event: TransitionEvent) {
  if (event.target !== palette.value || event.propertyName !== 'transform') return
  movingTransitions += 1
  palette.value?.setAttribute('data-moving', '')
}

/** One transform transition ended or was cancelled: only a card with nothing in flight is still again. */
function onTransitionStop(event: TransitionEvent) {
  if (event.target !== palette.value || event.propertyName !== 'transform') return
  movingTransitions = Math.max(0, movingTransitions - 1)
  if (movingTransitions === 0) palette.value?.removeAttribute('data-moving')
}

/** A pointer landing on a card that is still moving is nobody's tap (preventDefault keeps the field's keyboard). */
function swallowWhileMoving(event: Event) {
  if (!palette.value?.hasAttribute('data-moving')) return
  event.preventDefault()
  event.stopPropagation()
}

/** The card is back at rest (closed, or opening again): the next open starts still. */
function resetMoving() {
  movingTransitions = 0
  palette.value?.removeAttribute('data-moving')
}

function settle(direction: Direction) {
  if (direction === 'close') resetMoving()
  for (const animation of animations) animation.cancel()
  animations = []
  running = null
  if (direction === 'close') {
    rendered.value = false
    closing.value = false
    afterLeave()
  }
}

watch(
  open,
  async (isOpen) => {
    if (!import.meta.client) return
    resetMoving()
    if (isOpen) {
      window.addEventListener('keydown', onWindowKeydown)
      closing.value = false
      // A panel was already there, and the finger that tapped the field is what focused it: nothing to
      // bring in, nothing to focus, nothing to play. Only its answers come out.
      if (props.inline) return
      rendered.value = true
      await nextTick()
      if (!open.value) return
      // Opened from a tap: focus in the same task, so the keyboard comes up with the palette — and before
      // anything of it is transparent (see the top of this file). Then the opening plays, before the next frame.
      input.value?.focus({ preventScroll: true })
      play('open')
    } else {
      window.removeEventListener('keydown', onWindowKeydown)
      // Closed, a panel gives the keyboard back: the app's field is blurred, and its own answers are gone.
      if (props.inline) {
        input.value?.blur()
        return
      }
      if (!rendered.value) return
      closing.value = true
      input.value?.blur()
      play('close')
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (!import.meta.client) return
  resetMoving()
  window.removeEventListener('keydown', onWindowKeydown)
  for (const animation of animations) animation.cancel()
})

// ------------------------------------------------------------- keyboard and drag

// While the query has the keyboard the palette sits `sm` above it and the page holds still behind it, on the one
// keyboard reading UiSheet stands on (usePaletteKeyboard).
const { handlers, offset, dragging } = useSwipeDown(close)
const { style: paletteStyle } = usePaletteKeyboard(() => open.value, palette, { offset, dragging })
</script>

<template>
  <!-- As a panel the card stays in the app's own tree (nothing teleported) and the page behind keeps taking taps. -->
  <Teleport to="body" :disabled="inline">
    <button
      v-if="rendered && !inline"
      ref="veil"
      type="button"
      tabindex="-1"
      :aria-label="cancelWord"
      class="palette-veil fixed inset-0 z-40 bg-veil"
      :class="closing && 'pointer-events-none'"
      :data-testid="`${testid}Backdrop`"
      @click="close"
    />
    <section
      v-if="standing"
      ref="palette"
      :role="inline ? undefined : 'dialog'"
      :aria-modal="inline ? undefined : 'true'"
      :aria-label="label"
      class="palette float-bottom fixed inset-x-ms z-50 mx-auto flex max-w-(--size-max-content) flex-col overflow-hidden rounded-xl bg-surface-raised shadow-palette edge"
      :class="closing && 'pointer-events-none'"
      :style="paletteStyle"
      :data-testid="`${testid}Palette`"
      v-on="handlers"
      @transitionrun="onTransitionRun"
      @transitionend="onTransitionStop"
      @transitioncancel="onTransitionStop"
      @pointerdown.capture="swallowWhileMoving"
      @touchstart.capture="swallowWhileMoving"
      @mousedown.capture="swallowWhileMoving"
      @click.capture="swallowWhileMoving"
    >
      <!--
        The answers, nearest the query at the bottom; the app's list scrolls in here. A panel shows them only
        while it is open, and they do not lift the card: the field at rest is the same field, where it stands.

        This is also the room the combobox's `aria-controls` names (`answersId`), so it stands with the card —
        `v-show`, not `v-if`: axe requires a `role="combobox"` to carry both `aria-expanded` and `aria-controls`
        at all times, and an `aria-controls` that names nothing is a value it refuses. A panel at rest hides it,
        so the card is still the app's input and nothing else; the layer keeps it, as it always did.
      -->
      <div
        v-show="!inline || open"
        :id="answersId"
        class="flex min-h-0 flex-1 flex-col justify-end"
        data-no-swipe
      >
        <slot />
        <div class="h-(--stroke-hairline) shrink-0 bg-hairline" aria-hidden="true" />
      </div>

      <!-- The query row: glyph, field, clear, Cancel. -->
      <div class="flex h-(--size-query) shrink-0 items-center gap-sm pr-inset pl-md">
        <span class="flex shrink-0 text-accent" aria-hidden="true"><UiIcon name="search" :size="19" /></span>
        <!--
          The popup the combobox owns: `aria-expanded` says whether its answers are out, `aria-controls` names the
          room they are drawn in. Both are required of `role="combobox"` and both have a default here, so a palette
          with nothing but the slot is a valid combobox; the app's own pair arrives through `$attrs` and wins, being
          bound last — an app that knows better (a panel whose answers wait for a query) hands it down that way.
        -->
        <input
          :id="`${id}-search`"
          ref="input"
          v-model="query"
          type="search"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="open ? 'true' : 'false'"
          :aria-controls="answersId"
          :aria-label="label"
          :placeholder="placeholder"
          inputmode="search"
          enterkeyhint="search"
          autocomplete="off"
          autocorrect="off"
          spellcheck="false"
          class="min-w-0 flex-1 self-stretch bg-transparent text-callout text-ink caret-accent outline-none placeholder:text-ink-faint [&::-webkit-search-cancel-button]:hidden"
          :data-testid="`${testid}Query`"
          v-bind="$attrs"
        />
        <button
          v-if="query"
          type="button"
          :aria-label="clear"
          class="relative flex size-ml shrink-0 items-center justify-center rounded-pill bg-fill-strong text-ink-muted after:absolute after:-inset-ms after:content-['']"
          :data-testid="`${testid}Clear`"
          @pointerdown.prevent
          @click="clearQuery"
        >
          <UiIcon name="close" :size="13" bold />
        </button>
        <!--
          The row's end, after its divider: the app's own action where the palette carries a flow („Add"),
          and Cancel — the palette's way out — where it is a search. The slot is the app's, divider and all
          (v0.10.9: it moved in here), so it decides its own weight, its own size and whether anything stands
          there at all — an add flow whose confirm only belongs to the typing can leave the row bare.
        -->
        <slot name="action">
          <span class="ml-xs h-ml w-(--stroke-hairline) shrink-0 bg-hairline-strong" aria-hidden="true" />
          <button
            type="button"
            class="min-h-(--size-touch) shrink-0 pl-xs text-body text-ink-muted"
            :data-testid="`${testid}Cancel`"
            @pointerdown.prevent
            @click="close"
          >
            {{ cancelWord }}
          </button>
        </slot>
      </div>
      <p class="sr-only" role="status" aria-live="polite" :data-testid="`${testid}Status`">{{ status }}</p>
    </section>
  </Teleport>
</template>

<style scoped>
/* The page stays put behind the palette, blurred and veiled (Libellus' veil). */
.palette-veil {
  -webkit-backdrop-filter: blur(var(--blur-veil));
  backdrop-filter: blur(var(--blur-veil));
}

/* Rides up and down with the keyboard on its curve; follows a drag 1:1 (the style turns it off). */
.palette {
  transition: transform var(--duration-keyboard) var(--ease-keyboard);
}

/* The drag that moves the palette belongs to everything but the answers. */
.palette > :not([data-no-swipe]) {
  touch-action: none;
}
</style>
