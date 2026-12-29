<script setup lang="ts">
import UiRoundButton from './RoundButton.vue'
import { useUiText } from '../../composables/useUiText'
// The standard sheet header (UiSheet, when its `headerMode` is `fixed` or `overlay`
// and in the base config once an app opts in): the round ✕ button always at the
// left, an optional centred title, and one action — either the compact primary
// text button (`action`) or grouped icon buttons in the right-hand pill (`#actions`
// slot, which wins over `action`; never both, never an empty pill). `back` is a
// real previous-step button next to ✕, never a substitute for closing.
// `#title` and `#actions` customise contents, not the frame, close control or
// focus policy. The heading is always in the DOM so the dialog has a name from
// first paint: `showTitle: false` keeps it screen-reader only, and an empty or
// still-loading title falls back to `ui.text.sheet`. Compact is the same header
// (same focusable nodes) on the opaque surface with a hairline; it is never a
// second copy of the controls.
const props = withDefaults(
  defineProps<{
    /** The test ids' base: `<testid>.close`, `<testid>.action` (a real action), `<testid>.back`, `<testid>.sheetTitle` / `<testid>.compactTitle`. */
    testid: string
    /** The title in the middle, and the sheet's name for assistive tech; an empty or still-loading one uses `ui.text.sheet`. */
    title: string
    /** The heading element's id, so `UiSheet` can point `aria-labelledby` at it. A generated id when used on its own. */
    headingId?: string
    /** Draw the title in the bar; `false` keeps it in the DOM for the dialog's name, screen-reader only. Default: `true`. */
    showTitle?: boolean
    /** Compact chrome: the opaque standard surface with a hairline under it, title truncated to the bar; same controls. Default: `false`. */
    compact?: boolean
    /** `surface` (room surface) or `glass` (over artwork, as Book does at rest). Compact always draws the surface. Default: `surface`. */
    tone?: 'surface' | 'glass'
    /** The close button's name for assistive tech. Default: `ui.text.close`. */
    closeLabel?: string
    /** One compact primary text action ("Save", "Add"); use the `#actions` slot for grouped icon buttons instead. */
    action?: string
    /** The action is shown but not yet available (the form is not valid). */
    actionDisabled?: boolean
    /** The action is running: disabled and `aria-busy` for assistive tech. */
    actionBusy?: boolean
    /** A label for a real previous-step button ("Back"), beside ✕ and never in its place; emits `back`. */
    back?: string
  }>(),
  {
    headingId: undefined,
    showTitle: true,
    compact: false,
    tone: 'surface',
    closeLabel: undefined,
    action: undefined,
    actionDisabled: false,
    actionBusy: false,
    back: undefined,
  },
)
const emit = defineEmits<{
  /** The round close button was pressed. */
  close: []
  /** The action was pressed. */
  action: []
  /** The separate previous-step button was pressed. */
  back: []
}>()
defineSlots<{
  /** The title's contents (a Book title with a badge, say), not its frame; one heading only. */
  title?: () => unknown
  /** Grouped icon buttons for the right-hand pill, usually `UiRoundButton`s; wins over `action`. */
  actions?: () => unknown
}>()

const slots = useSlots()
const uiText = useUiText()
const root = useTemplateRef<HTMLElement>('root')
const fallbackId = useId()

const closeText = computed(() => props.closeLabel || uiText.value.close)
const titleText = computed(() => props.title?.trim() ?? '')
const unnamed = computed(() => uiText.value.sheet || 'Sheet')
const titleVisible = computed(() => props.showTitle && Boolean(titleText.value || slots.title))
const effectiveTone = computed(() => (props.compact ? 'surface' : props.tone))
const headingId = computed(() => props.headingId ?? fallbackId)
const titleTestid = computed(() => (titleVisible.value && props.compact ? `${props.testid}.compactTitle` : `${props.testid}.sheetTitle`))
const hasActions = computed(() => Boolean(slots.actions || props.action))

defineExpose({ getElement: () => root.value })
</script>

<template>
  <header
    ref="root"
    class="sheet-header pointer-events-none relative shrink-0 touch-none px-ml pt-md"
    :class="effectiveTone === 'glass' ? 'glass' : 'bg-surface-sheet'"
    :data-testid="`${testid}.header`"
    :data-tone="effectiveTone"
    :data-compact="compact || undefined"
  >
    <!-- iOS 26's grabber, measured: 36 × 5 pt, 5 pt below the top edge; the controls row is 44 pt high. -->
    <span
      class="pointer-events-none absolute inset-x-0 top-(--spacing-grabber) mx-auto h-(--size-grabber-height) w-(--size-grabber) rounded-pill bg-ink-ghost"
      aria-hidden="true"
    />
    <div class="relative flex min-h-(--size-touch) items-center gap-sm">
      <div class="flex shrink-0 items-center gap-xs">
        <UiRoundButton
          icon="close"
          :label="closeText"
          class="pointer-events-auto"
          :data-testid="`${testid}.close`"
          @click="emit('close')"
        />
        <!-- A step back is its own control; the round ✕ keeps its place and its job. -->
        <button
          v-if="back"
          type="button"
          class="back pointer-events-auto flex min-h-(--size-touch) min-w-(--size-touch) items-center justify-center px-sm text-subhead font-medium text-ink-muted hover:text-ink"
          :data-testid="`${testid}.back`"
          @click="emit('back')"
        >
          {{ back }}
        </button>
      </div>
      <h2
        :id="headingId"
        :data-testid="titleTestid"
        class="min-w-0 flex-1 text-center text-body font-semibold text-ink"
        :class="titleVisible ? 'truncate' : 'sr-only'"
      >
        <slot name="title">{{ titleText || unnamed }}</slot>
      </h2>
      <div class="flex max-w-[45%] shrink-0 justify-end" :class="!hasActions && 'min-w-(--size-touch)'">
        <div v-if="$slots.actions" class="sheet-actions pointer-events-auto flex max-w-full items-center rounded-pill glass edge">
          <slot name="actions" />
        </div>
        <button
          v-else-if="action"
          type="button"
          class="action pointer-events-auto flex min-h-(--size-touch) max-w-full items-center justify-center rounded-pill bg-ink px-md py-xs text-center text-subhead font-medium text-on-ink shadow-button wrap-anywhere disabled:opacity-50"
          :disabled="actionDisabled || actionBusy"
          :aria-busy="actionBusy || undefined"
          :data-testid="`${testid}.action`"
          @click="emit('action')"
        >
          {{ action }}
        </button>
      </div>
    </div>
    <!-- A hairline under the header once it is opaque (surface or compact), not over glass at rest. -->
    <span
      class="rule pointer-events-none absolute inset-x-0 bottom-0 h-(--stroke-hairline) bg-hairline-strong"
      :class="(effectiveTone === 'surface' || compact) && 'on'"
      aria-hidden="true"
    />
  </header>
</template>

<style scoped>

.sheet-actions {
  /* The grouped icon buttons share one glass pill: their round faces become plain
     faces inside it, each keeping its own 44 px target. */
}
.sheet-actions:empty {
  display: none;
}
.sheet-actions :deep(.round) {
  background-color: transparent;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  box-shadow: none;
}
.sheet-actions :deep(> * + *) {
  position: relative;
}
.sheet-actions :deep(> * + *)::before {
  position: absolute;
  top: 25%;
  bottom: 25%;
  left: 0;
  width: var(--stroke-hairline);
  background-color: var(--color-hairline-strong);
  content: '';
  transform: translateX(-50%);
}

/* The header's hairline shows once the header is opaque (surface or compact). */
.rule {
  opacity: 0;
}
.rule.on {
  opacity: 1;
}
</style>
