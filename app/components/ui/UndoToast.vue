<script setup lang="ts">
import UiIcon from './Icon.vue'
import { useUiText } from '../../composables/useUiText'
import { createToastTimer, type ToastTimer } from '../../utils/toastTimer'
// A floating toast for what just happened: one sentence, an optional action
// (Undo, Restore) and a round dismiss button, in the base's raised pill above
// the tab bar. It is a polite status (`role="status"`) that never takes focus.
// `v-model:open` owns visibility: the default is open, so mounting without a
// model shows it and lets the component own its lifetime; closing runs the
// leave transition (`--duration-exit`/`--ease-exit`, unless Reduce Motion).
//
// The component owns a countdown (`duration`, default 5000 ms; `0` stays until
// dismissed). It starts on open and restarts on a `text`, `action`,
// `contentKey` or `duration` change — a new toast replaces the old. `paused`
// (and `actionBusy`) freezes it with the remaining time kept; `pause()`,
// `resume()`, `reset()`, `clear()` and `dismiss()` are exposed for a parent
// that needs finer control. Expiry emits `expire` and closes the toast; the
// user's ✕ or `dismiss()` emits `dismiss` and closes it; `action` is only
// reported — the parent decides what it does and whether the toast closes.
// Reduce Motion shortens the leave animation only, never the wait.
// `#lead` puts an icon or face before the words, the default slot replaces
// `text`, and the `#action` slot replaces the action label (props
// `{ disabled, busy }`); `#action` wins over `action`. The dismiss button's
// name defaults to `ui.text.dismiss`.
const props = withDefaults(
  defineProps<{
    /** The message text; the default slot wins over it when given. */
    text?: string
    /** The action's label (e.g. "Undo", "Restore"); without it (or the `#action` slot) no action is drawn. */
    action?: string
    /** The action is drawn but not available. Default: `false`. */
    actionDisabled?: boolean
    /** The action is running: disabled and `aria-busy="true"`, and the lifetime holds still under the finger. Default: `false`. */
    actionBusy?: boolean
    /** Show the round ✕ dismiss button (a 44 × 44 target) at the end. Default: `true`. */
    dismissible?: boolean
    /** The dismiss button's accessible name. Default: `ui.text.dismiss`. */
    dismissLabel?: string
    /** Auto-dismiss lifetime in milliseconds; `0` disables the timer. Default: `5000`. */
    duration?: number
    /** External pause hook for the timer; the remaining time is kept. Default: `false`. */
    paused?: boolean
    /** Changes when the slot content is replaced, so the timer restarts like a `text` or `action` change. */
    contentKey?: string | number
    /** The test ids' base: the pill is `<testid>`, content `<testid>.text`, action `<testid>.action`, dismiss `<testid>.dismiss`. Default: `undoToast`. */
    testid?: string
  }>(),
  {
    text: undefined,
    action: undefined,
    actionDisabled: false,
    actionBusy: false,
    dismissible: true,
    dismissLabel: undefined,
    duration: 5000,
    paused: false,
    contentKey: undefined,
    testid: 'undoToast',
  },
)

const open = defineModel<boolean>('open', { default: true })

const emit = defineEmits<{
  /** The action button was pressed; the parent decides what happens (the toast does not close by itself). */
  action: []
  /** The user dismissed the toast (the ✕ button or the exposed `dismiss()`). */
  dismiss: []
  /** The lifetime ran out; the toast also closes (`open` becomes `false`). */
  expire: []
}>()

defineSlots<{
  /** The content; wins over `text` when given. */
  default?: () => unknown
  /** Optional face before the content, e.g. an icon. */
  lead?: () => unknown
  /** Optional action face; wins over `action`. Receives the button's `{ disabled, busy }` state. */
  action?: (props: { disabled: boolean; busy: boolean }) => unknown
}>()

const slots = useSlots()
const uiText = useUiText()
const manualPaused = ref(false)
let timer: ToastTimer | undefined

const hasAction = computed(() => Boolean(props.action || slots.action))
const actionOff = computed(() => props.actionDisabled || props.actionBusy)
const dismissText = computed(() => props.dismissLabel || uiText.value.dismiss || 'Dismiss')
const isPaused = computed(() => props.paused || props.actionBusy || manualPaused.value)

/** Arms a fresh timer for the current duration, paused at full if the toast is held paused. */
function startTimer() {
  if (!import.meta.client) return
  timer?.clear()
  timer = createToastTimer({
    duration: props.duration,
    onExpire: () => {
      emit('expire')
      open.value = false
    },
  })
  timer.start()
  if (isPaused.value) timer.pause()
}

watch(open, (isOpen) => {
  if (isOpen) startTimer()
  else timer?.clear()
})

watch(
  [() => props.text, () => props.action, () => props.contentKey, () => props.duration],
  () => {
    if (open.value) startTimer()
  },
)

watch(isPaused, (nowPaused) => {
  if (!open.value) return
  if (nowPaused) timer?.pause()
  else timer?.resume()
})

onMounted(() => {
  if (open.value) startTimer()
})

onBeforeUnmount(() => {
  timer?.clear()
  timer = undefined
})

/** Freezes the countdown, keeping the remaining time. */
function pause() {
  manualPaused.value = true
  timer?.pause()
}

/** Resumes a paused countdown from the remaining time (unless held by `paused`/`actionBusy`). */
function resume() {
  manualPaused.value = false
  if (props.paused || props.actionBusy) return
  timer?.resume()
}

/** Restarts the countdown from the full duration. */
function reset() {
  if (!open.value) {
    timer?.clear()
    return
  }
  startTimer()
}

/** Stops the countdown without closing or emitting. */
function clear() {
  timer?.clear()
}

/** The user's dismissal: closes the toast and emits `dismiss`; the same as the ✕ button. */
function dismiss() {
  timer?.clear()
  open.value = false
  emit('dismiss')
}

defineExpose({ pause, resume, reset, clear, dismiss })
</script>

<template>
  <div
    class="undo-toast-place pointer-events-none fixed inset-x-ms z-30 mx-auto flex max-w-(--size-max-content) justify-center"
    role="status"
  >
    <Transition name="undo-toast">
      <div
        v-if="open"
        class="pointer-events-auto flex w-auto max-w-full min-h-(--size-touch) items-center gap-sm rounded-pill bg-surface-raised py-xs pr-xs pl-md text-subhead text-ink shadow-raised edge"
        :data-testid="testid"
      >
        <slot name="lead" />
        <div class="min-w-0 flex-1 wrap-anywhere" :data-testid="`${testid}.text`">
          <slot>{{ text }}</slot>
        </div>
        <button
          v-if="hasAction"
          type="button"
          class="flex min-h-(--size-touch) min-w-(--size-touch) shrink-0 items-center justify-center rounded-pill px-sm text-subhead font-medium text-ink underline underline-offset-2 disabled:opacity-50 focus-visible:outline-(length:--stroke-focus) focus-visible:outline-offset-2 focus-visible:outline-accent-ink"
          :disabled="actionDisabled || actionBusy"
          :aria-busy="actionBusy || undefined"
          :data-testid="`${testid}.action`"
          @click="emit('action')"
        >
          <slot name="action" :disabled="actionOff" :busy="actionBusy">{{ action }}</slot>
        </button>
        <button
          v-if="dismissible"
          type="button"
          class="flex size-(--size-touch) shrink-0 items-center justify-center rounded-pill text-ink-faint focus-visible:outline-(length:--stroke-focus) focus-visible:outline-offset-2 focus-visible:outline-accent-ink"
          :aria-label="dismissText"
          :title="dismissText"
          :data-testid="`${testid}.dismiss`"
          @click="dismiss"
        >
          <UiIcon name="close" :size="16" aria-hidden="true" />
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
/* Above the floating tab bar, where it floats (the same place as Libellus' LinkNote, or would). */
.undo-toast-place {
  bottom: calc(var(--float-bottom) + var(--size-tab-bar) + var(--spacing-sm) - var(--viewport-pan, 0px));
}

.undo-toast-enter-active {
  transition:
    opacity var(--duration-standard) var(--ease-standard),
    translate var(--duration-standard) var(--ease-standard);
}
.undo-toast-leave-active {
  transition: opacity var(--duration-exit) var(--ease-exit);
}
.undo-toast-enter-from {
  opacity: 0;
  translate: 0 var(--spacing-sm);
}
.undo-toast-leave-to {
  opacity: 0;
}

/* Reduce Motion takes the transition and the slide away; the wait is the same. */
@media (prefers-reduced-motion: reduce) {
  .undo-toast-enter-active,
  .undo-toast-leave-active {
    transition: none;
  }
  .undo-toast-enter-from {
    translate: none;
  }
}
</style>
