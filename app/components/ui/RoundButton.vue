<script setup lang="ts">
import UiIcon from './Icon.vue'
// A round glass button for chrome that floats over content (TopBar, the
// reader's capsule). The icon is the face, or the default slot where a face is
// not an icon (the reader's Aa); `label` is what assistive tech says.
import type { IconName } from './Icon.vue'

defineProps<{
  /** The icon drawn as the face (an `Icon` name); the default slot takes its place when given. */
  icon?: IconName
  /** What assistive tech says (`aria-label`): the button's only name, since its face is an icon. */
  label: string
}>()
/** A face that is not an icon (the reader's Aa); it replaces the icon. */
defineSlots<{ default?: () => unknown }>()
</script>

<template>
  <button
    type="button"
    :aria-label="label"
    class="relative flex size-(--size-touch) items-center justify-center rounded-pill text-ink focus-visible:outline-(length:--stroke-focus) focus-visible:outline-offset-2 focus-visible:outline-accent-ink disabled:opacity-50"
  >
    <span class="round flex size-(--size-button-md) items-center justify-center rounded-pill edge">
      <slot><UiIcon v-if="icon" :name="icon" :size="20" /></slot>
    </span>
  </button>
</template>

<style scoped>
.round {
  /* The owner's Glass setting (ui.css, `.glass`): both variables are optional, and without them this is the plain glass. */
  background-color: color-mix(in srgb, var(--color-surface-sheet) var(--glass-solid, 0%), var(--color-glass));
  -webkit-backdrop-filter: blur(calc(var(--blur-chrome) * var(--glass-scale, 1)));
  backdrop-filter: blur(calc(var(--blur-chrome) * var(--glass-scale, 1)));
}
</style>
