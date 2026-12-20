<script setup lang="ts">
import UiComposerChip from './ComposerChip.vue'
import UiIcon from './Icon.vue'
import { useUiText } from '../../composables/useUiText'

// The composer rail: one fixed 34 px row above the composer capsule. The app's reference or label chips
// lead (`lead` slot, each with a stable identity/key), the standard tool chips follow (Photo, GIF,
// Spoiler) and any app chips after them (`tools` slot). One horizontal flex row, never wrapped, never
// taller: on overflow it scrolls sideways with a trailing fade, and `tabindex="0"` keeps the row
// keyboard-scrollable while its buttons keep their own tab stops.
//
// Motion: one `<TransitionGroup>` over the row's children gives enter over `standard`, leave over the
// shorter `exit` (out of the flow at once, so siblings move while it fades) and a real FLIP move on
// every sibling a chip's coming or going shifts. Every chip needs a stable `key`; the rail's own
// height never animates. Reduce Motion resolves every transition at once through the shared rule.
//
// Photo is icon-only (the picture glyph of BetterReads' rail, its `photoLabel` the accessible name);
// `photoText` stays accepted for API compatibility and is no longer rendered.
//
// Words: `ui.text.composerRail` defaults, overridden per prop (`label`, `photoLabel`,
// `gifText`, `gifLabel`, `spoilerText`, `spoilerLabel`). `testid` defaults to `chat`, giving
// `<testid>.rail`, `.rail.photo`, `.rail.gif`, `.rail.spoiler` and `.rail.status`.
const props = withDefaults(
  defineProps<{
    /** Whether the GIF palette is open: the GIF chip reads `aria-expanded` and shows its chevron. */
    gifOpen?: boolean
    /** Show the standard Photo chip. Default: `true`. */
    showPhoto?: boolean
    /** Show the standard GIF chip. Default: `true`. */
    showGif?: boolean
    /** Show the standard Spoiler chip. Default: `true`. */
    showSpoiler?: boolean
    /** Disable the Photo chip. Default: `false`. */
    photoDisabled?: boolean
    /** Disable the GIF chip. Default: `false`. */
    gifDisabled?: boolean
    /** Disable the Spoiler chip. Default: `false`. */
    spoilerDisabled?: boolean
    /** Kept for compatibility; the Photo chip is icon-only and no longer renders visible words. Default: `undefined`. */
    photoText?: string
    /** The Photo chip's accessible name. Default: `ui.text.composerRail.photoLabel`. */
    photoLabel?: string
    /** The GIF chip's visible words. Default: `ui.text.composerRail.gif`. */
    gifText?: string
    /** The GIF chip's accessible name. Default: `ui.text.composerRail.gifLabel`. */
    gifLabel?: string
    /** The Spoiler chip's visible words. Default: `ui.text.composerRail.spoiler`. */
    spoilerText?: string
    /** The Spoiler chip's accessible name. Default: `ui.text.composerRail.spoilerLabel`. */
    spoilerLabel?: string
    /** The row's accessible name (its `role="group"`). Default: `ui.text.composerRail.label`. */
    label?: string
    /** What the polite status region says; the `announce` slot can carry richer content instead. */
    announcement?: string
    /** Prefix of its test ids. Default: `chat`. */
    testid?: string
  }>(),
  {
    gifOpen: false,
    showPhoto: true,
    showGif: true,
    showSpoiler: true,
    photoDisabled: false,
    gifDisabled: false,
    spoilerDisabled: false,
    photoText: undefined,
    photoLabel: undefined,
    gifText: undefined,
    gifLabel: undefined,
    spoilerText: undefined,
    spoilerLabel: undefined,
    label: undefined,
    announcement: undefined,
    testid: 'chat',
  },
)
/** The per-draft Spoiler flag: the chip toggles it (`aria-pressed`); the app sends and resets it. */
const spoiler = defineModel<boolean>('spoiler', { default: false })
const emit = defineEmits<{
  /** The Photo chip: the app opens its own photo picker. */
  photo: []
  /** The GIF chip: the app opens the GIF palette. */
  gif: []
}>()
defineSlots<{
  /** Reference or label chips leading the row; each needs a stable `key` for the enter/leave/move transitions. */
  lead?: () => unknown
  /** App tool chips after Spoiler; each needs a stable `key`. */
  tools?: () => unknown
  /** The always-present polite status region's content (a screen reader announcement). */
  announce?: () => unknown
}>()

const uiText = useUiText()
const words = computed(() => uiText.value.composerRail)
const text = computed(() => ({
  label: props.label ?? words.value.label,
  photoLabel: props.photoLabel ?? words.value.photoLabel,
  gif: props.gifText ?? words.value.gif,
  gifLabel: props.gifLabel ?? words.value.gifLabel,
  spoiler: props.spoilerText ?? words.value.spoiler,
  spoilerLabel: props.spoilerLabel ?? words.value.spoilerLabel,
}))

// WebKit does not focus a tapped button. Give the modal a trigger to restore even there.
function showGifs(event: MouseEvent) {
  ;(event.currentTarget as HTMLElement).focus({ preventScroll: true })
  emit('gif')
}

// ------------------------------------------------------------------ overflow and the trailing fade

const scroller = useTemplateRef<HTMLElement>('scroller')
/** The row is wider than the rail: it scrolls, and the trailing edge fades. */
const overflowing = ref(false)

function measure() {
  const el = scroller.value
  overflowing.value = !!el && el.scrollWidth > el.clientWidth + 1
}

let resize: ResizeObserver | undefined
function observe() {
  resize?.disconnect()
  const el = scroller.value
  if (!el) return
  resize?.observe(el)
  // The row keeps `width: max-content` (min 100%), so every chip entering or leaving resizes it.
  const row = el.firstElementChild
  if (row) resize?.observe(row)
  measure()
}

onMounted(() => {
  if (typeof ResizeObserver === 'undefined') {
    measure()
    return
  }
  resize = new ResizeObserver(measure)
  observe()
})
onBeforeUnmount(() => resize?.disconnect())
watch([() => props.gifOpen, () => props.showPhoto, () => props.showGif, () => props.showSpoiler], measure, { flush: 'post' })
</script>

<template>
  <div class="rail-frame">
    <!-- What the rail says for a screen reader: always in the page, polite; the app decides the words (slot or prop). -->
    <p class="sr-only" role="status" aria-live="polite" :data-testid="`${testid}.rail.status`">
      <slot name="announce">{{ announcement }}</slot>
    </p>
    <!-- One row, 34 px, forever: references lead, tools follow, everything scrolls sideways when it must. -->
    <div
      ref="scroller"
      class="rail scrollbar-none"
      :class="overflowing && 'is-overflowing'"
      tabindex="0"
      role="group"
      :aria-label="text.label"
      :data-testid="`${testid}.rail`"
    >
      <TransitionGroup tag="div" name="rail-chip" class="rail-row composer-rail-row" :appear="false">
        <slot name="lead" />
        <UiComposerChip
          v-if="showPhoto"
          key="tool-photo"
          class="tool photo"
          :label="text.photoLabel"
          :disabled="photoDisabled"
          :data-testid="`${testid}.rail.photo`"
          @click="emit('photo')"
        >
          <!-- Icon-only: BetterReads' rail picture glyph, the same one its NotesComposerRail draws. -->
          <template #icon>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <circle cx="9" cy="9" r="2" />
              <path d="m4 20 9-9a2 2 0 0 1 3 0l5 5" />
            </svg>
          </template>
        </UiComposerChip>
        <UiComposerChip
          v-if="showGif"
          key="tool-gif"
          class="tool"
          mono
          :label="text.gifLabel"
          aria-haspopup="dialog"
          :aria-expanded="gifOpen"
          :disabled="gifDisabled"
          :data-testid="`${testid}.rail.gif`"
          @click="showGifs"
        >
          <span class="gif inline-flex items-center gap-xs">{{ text.gif }}<UiIcon v-if="gifOpen" name="down" :size="14" /></span>
        </UiComposerChip>
        <UiComposerChip
          v-if="showSpoiler"
          key="tool-spoiler"
          class="tool"
          icon="eyeOff"
          :label="text.spoilerLabel"
          :aria-pressed="spoiler"
          :disabled="spoilerDisabled"
          :data-testid="`${testid}.rail.spoiler`"
          @click="spoiler = !spoiler"
        >
          {{ text.spoiler }}
        </UiComposerChip>
        <slot name="tools" />
      </TransitionGroup>
    </div>
  </div>
</template>

<style scoped>
/* The rail: exactly one 34 px row above the capsule, margins its own. Nothing here animates the row's
   height; the capsule beneath never moves, whatever the chips do. */
.rail-frame {
  height: 34px;
  margin: 0 var(--spacing-xxs) var(--spacing-sm);
}
/* The scrollport must not clip the base chip's extended hit area. */
.rail {
  position: relative;
  top: calc((34px - var(--size-touch)) / 2);
  display: flex;
  align-items: center;
  height: var(--size-touch);
  overflow-x: auto;
  overflow-y: hidden;
  white-space: nowrap;
}
.rail-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  min-width: 100%;
  width: max-content;
}
/* The trailing fade while the chips exceed the row; hidden past the edge, reachable by scrolling. */
.rail.is-overflowing {
  mask-image: linear-gradient(90deg, #000 0 calc(100% - 26px), transparent);
}
/* `:deep` reaches `.tool` chips passed in from the parent through the `lead`/`tools` slots: their nodes
   carry the app's scope id, not this component's, so a plain scoped `.rail-row .tool` misses them. */
.rail-row :deep(.tool) {
  flex: none;
  min-width: var(--size-touch);
  justify-content: center;
  background-color: var(--color-fill);
  box-shadow: inset 0 0 0 var(--stroke-hairline) var(--color-hairline);
  font-weight: var(--font-weight-medium);
  transition:
    background-color var(--duration-quick) var(--ease-standard),
    transform var(--duration-instant) var(--ease-standard);
}
.rail-row .photo {
  gap: 0;
}
.gif {
  vertical-align: middle;
  letter-spacing: 0.04em;
}
.rail-row :deep(.tool[aria-expanded='true']),
.rail-row :deep(.tool[aria-pressed='true']) {
  color: var(--color-accent-ink);
  background-color: var(--color-accent-soft);
  box-shadow: inset 0 0 0 var(--stroke-hairline) var(--color-accent);
}
.rail-row :deep(.tool[aria-expanded='true']) {
  box-shadow: inset 0 0 0 var(--stroke-hairline) color-mix(in srgb, var(--color-accent) 46%, transparent);
}
</style>

