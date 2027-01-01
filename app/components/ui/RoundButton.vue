<script setup lang="ts">
import UiIcon from './Icon.vue'
// A round glass button for chrome that floats over content (TopBar, the
// reader's capsule). The icon is the face, or the default slot where a face is
// not an icon (the reader's Aa); `label` is what assistive tech says. A toggle
// (the Collections sort) passes `pressed`: the face fills with the accent and
// the button carries `aria-pressed`; without it this is a plain action button.
import type { IconName } from './Icon.vue'

withDefaults(
  defineProps<{
    /** The icon drawn as the face (an `Icon` name); the default slot takes its place when given. */
    icon?: IconName
    /** What assistive tech says (`aria-label`): the button's only name, since its face is an icon. */
    label: string
    /**
     * Whether the button is a toggle and on (the selected sort, a filter): the face sits on the accent fill
     * and the button says `aria-pressed` (`false` while off). Absent keeps a plain action button with no
     * pressed state. Default: undefined.
     */
    pressed?: boolean
  }>(),
  { pressed: undefined },
)
/** A face that is not an icon (the reader's Aa); it replaces the icon. */
defineSlots<{ default?: () => unknown }>()
</script>

<template>
  <button
    type="button"
    :aria-label="label"
    :aria-pressed="pressed"
    :class="pressed ? 'text-on-ink' : 'text-ink'"
    class="trigger relative flex size-(--size-touch) items-center justify-center rounded-pill focus-visible:outline-(length:--stroke-focus) focus-visible:outline-offset-2 focus-visible:outline-accent-ink disabled:opacity-50"
  >
    <span class="round flex size-(--size-button-md) items-center justify-center rounded-pill edge" :class="{ on: pressed }">
      <slot><UiIcon v-if="icon" :name="icon" :size="20" /></slot>
    </span>
  </button>
</template>

<style scoped>
.trigger {
  transition: color var(--duration-quick) var(--ease-standard);
}
.round {
  /* The owner's Glass setting (ui.css, `.glass`): both variables are optional, and without them this is the plain glass. */
  background-color: color-mix(in srgb, var(--color-surface-sheet) var(--glass-solid, 0%), var(--color-glass));
  -webkit-backdrop-filter: blur(calc(var(--blur-chrome) * var(--glass-scale, 1)));
  backdrop-filter: blur(calc(var(--blur-chrome) * var(--glass-scale, 1)));
  transition: background-color var(--duration-quick) var(--ease-standard);
}
/* The pressed toggle's face: the filled accent, with `aria-pressed` carrying the state to assistive tech. */
.round.on {
  background-color: var(--color-accent);
}
</style>
