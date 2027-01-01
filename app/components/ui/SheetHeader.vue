<script setup lang="ts">
import UiRoundButton from './RoundButton.vue'
import { useUiText } from '../../composables/useUiText'
// The standard sheet header (UiSheet, when its `headerMode` is `fixed` or `overlay`
// and in the base config once an app opts in). Two layouts share one frame, one close
// control and one focus policy:
//
// - `centered` (default, byte-identical to 0.19): the round ✕ button always at the left,
//   an optional centred title, and one action — either the compact primary text button
//   (`action`) or grouped icon buttons in the right-hand pill (`#actions` slot, which
//   wins over `action`; never both, never an empty pill). `back` is a real previous-step
//   button next to ✕, never a substitute for closing.
// - `title` (the Friends style, opt-in): transparent header with no hairline, the
//   title left at 24/27 weight 500 wrapping anywhere, an optional subtitle as a
//   sibling caption under it (`subtitle` / `#subtitle`, referenced by the dialog's
//   `aria-describedby` rather than concatenated into the heading), and the round ✕
//   at the top right: a 32 px solid `fill-strong` face (18 px icon, no glass or
//   shadow) inside its 44 px hit box. Existing trailing controls (`back`, `action` /
//   `#actions`) stay immediately before the ✕, and the title keeps room for them and
//   for the close at 320 px. The title layout's transparent header replaces the
//   centred `tone`/`compact` chrome; `tone` is still reported on `data-tone`.
//
// `#title` and `#actions` customise contents, not the frame, close control or focus
// policy. The heading is always in the DOM so the dialog has a name from first paint:
// `showTitle: false` keeps it screen-reader only, and an empty or still-loading title
// falls back to `ui.text.sheet`. `#subtitle` customises the subtitle's contents. Compact
// is the same header (same focusable nodes) on the opaque surface with a hairline; it
// is never a second copy of the controls. Every header control carries `data-no-swipe`
// so a touch on it is a control, never a sheet drag.
const props = withDefaults(
  defineProps<{
    /** The test ids' base: `<testid>.close`, `<testid>.action` (a real action), `<testid>.back`, `<testid>.sheetTitle` / `<testid>.compactTitle`, `<testid>.subtitle`. */
    testid: string
    /** The title in the middle (`centered`) or at the left (`title`), and the sheet's name for assistive tech; an empty or still-loading one uses `ui.text.sheet`. */
    title: string
    /** The heading element's id, so `UiSheet` can point `aria-labelledby` at it. A generated id when used on its own. */
    headingId?: string
    /** `centered` (default): round ✕ left, centred title. `title`: left 24/27 title with optional subtitle, round ✕ top right, transparent header. */
    headerLayout?: 'centered' | 'title'
    /** Optional subtitle under the title (`title` layout; also rendered in `centered` when given), a sibling caption referenced by the dialog's `aria-describedby`. */
    subtitle?: string
    /** The subtitle element's id (UiSheet passes the dialog's described-by target); generated when used on its own. */
    subtitleId?: string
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
    headerLayout: 'centered',
    subtitle: undefined,
    subtitleId: undefined,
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
  /** The subtitle's contents, under the heading (not inside it). */
  subtitle?: () => unknown
  /** Grouped icon buttons for the right-hand pill, usually `UiRoundButton`s; wins over `action`. */
  actions?: () => unknown
}>()

const slots = useSlots()
const uiText = useUiText()
const root = useTemplateRef<HTMLElement>('root')
const fallbackId = useId()
const fallbackSubtitleId = useId()

const closeText = computed(() => props.closeLabel || uiText.value.close)
const titleText = computed(() => props.title?.trim() ?? '')
const unnamed = computed(() => uiText.value.sheet || 'Sheet')
const titleVisible = computed(() => props.showTitle && Boolean(titleText.value || slots.title))
const subtitleVisible = computed(() => Boolean(props.subtitle?.trim() || slots.subtitle))
const effectiveTone = computed(() => (props.compact ? 'surface' : props.tone))
const titleLayout = computed(() => props.headerLayout === 'title')
const headingId = computed(() => props.headingId ?? fallbackId)
const resolvedSubtitleId = computed(() => props.subtitleId ?? fallbackSubtitleId)
const titleTestid = computed(() => (titleVisible.value && props.compact ? `${props.testid}.compactTitle` : `${props.testid}.sheetTitle`))
const hasActions = computed(() => Boolean(slots.actions || props.action))

defineExpose({ getElement: () => root.value })
</script>

<template>
  <header
    ref="root"
    class="sheet-header pointer-events-none relative shrink-0 touch-none"
    :class="[
      titleLayout ? 'header-title px-ml' : ['px-ml pt-md', effectiveTone === 'glass' ? 'glass' : 'bg-surface-sheet'],
    ]"
    :data-testid="`${testid}.header`"
    :data-tone="effectiveTone"
    :data-layout="headerLayout"
    :data-compact="compact || undefined"
  >
    <template v-if="titleLayout">
      <!-- Friends' measurements: grabber at `bar - rule` (~9 px); title row 28 px from the top. -->
      <span
        class="title-grabber pointer-events-none absolute inset-x-0 mx-auto h-(--size-grabber-height) w-(--size-grabber) rounded-pill bg-ink-ghost"
        aria-hidden="true"
      />
      <div class="title-head relative flex min-h-(--size-touch) items-start gap-sm">
        <div class="min-w-0 flex-1">
          <h2
            :id="headingId"
            :data-testid="titleTestid"
            class="title-text min-w-0 text-title font-medium text-ink wrap-anywhere"
            :class="titleVisible ? '' : 'sr-only'"
          >
            <slot name="title">{{ titleText || unnamed }}</slot>
          </h2>
          <p
            v-if="subtitleVisible"
            :id="resolvedSubtitleId"
            :data-testid="`${testid}.subtitle`"
            class="mt-xs block truncate text-caption text-ink-muted"
          >
            <slot name="subtitle">{{ subtitle }}</slot>
          </p>
        </div>
        <div v-if="back || hasActions" class="flex min-w-0 max-w-[55%] shrink-0 flex-wrap-reverse items-center justify-end gap-xs">
          <!-- A step back is its own control; the round ✕ keeps its top-right place and its job. -->
          <button
            v-if="back"
            type="button"
            class="back pointer-events-auto flex min-h-(--size-touch) min-w-(--size-touch) shrink-0 items-center justify-center px-sm text-subhead font-medium text-ink-muted hover:text-ink"
            :data-testid="`${testid}.back`"
            data-no-swipe
            @click="emit('back')"
          >
            {{ back }}
          </button>
          <div v-if="$slots.actions" class="sheet-actions pointer-events-auto flex max-w-full items-center rounded-pill glass edge" data-no-swipe>
            <slot name="actions" />
          </div>
          <button
            v-else-if="action"
            type="button"
            class="action pointer-events-auto flex min-h-(--size-touch) max-w-full items-center justify-center rounded-pill bg-ink px-md py-xs text-center text-subhead font-medium text-on-ink shadow-button wrap-anywhere disabled:opacity-50"
            :disabled="actionDisabled || actionBusy"
            :aria-busy="actionBusy || undefined"
            :data-testid="`${testid}.action`"
            data-no-swipe
            @click="emit('action')"
          >
            {{ action }}
          </button>
        </div>
        <UiRoundButton
          icon="close"
          :label="closeText"
          class="title-close pointer-events-auto"
          :data-testid="`${testid}.close`"
          data-no-swipe
          @click="emit('close')"
        />
      </div>
    </template>

    <template v-else>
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
            data-no-swipe
            @click="emit('close')"
          />
          <!-- A step back is its own control; the round ✕ keeps its place and its job. -->
          <button
            v-if="back"
            type="button"
            class="back pointer-events-auto flex min-h-(--size-touch) min-w-(--size-touch) items-center justify-center px-sm text-subhead font-medium text-ink-muted hover:text-ink"
            :data-testid="`${testid}.back`"
            data-no-swipe
            @click="emit('back')"
          >
            {{ back }}
          </button>
        </div>
        <div v-if="subtitleVisible" class="min-w-0 flex-1 text-center">
          <h2
            :id="headingId"
            :data-testid="titleTestid"
            class="min-w-0 text-body font-semibold text-ink"
            :class="titleVisible ? 'truncate' : 'sr-only'"
          >
            <slot name="title">{{ titleText || unnamed }}</slot>
          </h2>
          <p :id="resolvedSubtitleId" :data-testid="`${testid}.subtitle`" class="mt-xxs truncate text-caption text-ink-muted">
            <slot name="subtitle">{{ subtitle }}</slot>
          </p>
        </div>
        <h2
          v-else
          :id="headingId"
          :data-testid="titleTestid"
          class="min-w-0 flex-1 text-center text-body font-semibold text-ink"
          :class="titleVisible ? 'truncate' : 'sr-only'"
        >
          <slot name="title">{{ titleText || unnamed }}</slot>
        </h2>
        <div class="flex max-w-[45%] shrink-0 justify-end" :class="!hasActions && 'min-w-(--size-touch)'">
          <div v-if="$slots.actions" class="sheet-actions pointer-events-auto flex max-w-full items-center rounded-pill glass edge" data-no-swipe>
            <slot name="actions" />
          </div>
          <button
            v-else-if="action"
            type="button"
            class="action pointer-events-auto flex min-h-(--size-touch) max-w-full items-center justify-center rounded-pill bg-ink px-md py-xs text-center text-subhead font-medium text-on-ink shadow-button wrap-anywhere disabled:opacity-50"
            :disabled="actionDisabled || actionBusy"
            :aria-busy="actionBusy || undefined"
            :data-testid="`${testid}.action`"
            data-no-swipe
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
    </template>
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

/* Friends title layout (opt-in): transparent header, no rule, title left at 24/27, close top right. */
.header-title {
  background: transparent;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
.title-grabber {
  top: calc(var(--spacing-bar) - var(--stroke-rule));
}
.title-head {
  padding-top: calc(var(--spacing-ml) + var(--spacing-sm));
  padding-bottom: var(--spacing-xxs);
  padding-inline-end: var(--size-touch);
}
.title-text {
  text-align: start;
  white-space: normal;
  overflow-wrap: anywhere;
}
.title-close {
  position: absolute;
  top: var(--spacing-ml);
  right: calc(-1 * var(--spacing-sm));
}
.title-close :deep(.round) {
  width: var(--size-button-sm);
  height: var(--size-button-sm);
  background-color: var(--color-fill-strong);
  box-shadow: none;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
.title-close :deep(svg) {
  width: var(--spacing-sheet-card, 18px);
  height: var(--spacing-sheet-card, 18px);
}
</style>
