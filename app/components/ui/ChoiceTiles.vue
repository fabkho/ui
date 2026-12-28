<script lang="ts">
/** One choice of a tile group. */
export interface ChoiceTileOption<V extends string = string> {
  /** What the choice is, handed back to the host. */
  value: V
  /** The always-visible caption, and the radio's accessible name. */
  label: string
  /** The input's own `data-testid`, instead of `<testid>.<value>`. */
  testid?: string
}
</script>

<script setup lang="ts" generic="T extends string">
import UiIcon from './Icon.vue'

// A group of tiles to choose one from (a format, a reading mode, a material): each tile is a
// native `<input type="radio">` laid over its label, so Tab, Space, the wrapping arrows, disabled
// inputs and assistive tech work as native radios, and external model changes update the checked
// state without moving focus. None is lit while `modelValue` is null or matches no option.
//
// The group is a `role="radiogroup"` named by the visible element `labelledby` points at (it wins)
// or by `label`. `testid` names the group; each input is `<testid>.<value>` unless the option has
// its own `testid`. The optional `option` slot draws decorative, noninteractive artwork above the
// always-rendered caption; both the artwork and the selected check are hidden from assistive tech.
const props = defineProps<{
  /** The chosen option, or null while none is chosen. */
  modelValue: T | null
  /** The choices, in order; their values are unique. */
  options: readonly ChoiceTileOption<T>[]
  /** The id of the element that names the group (a visible label); wins over `label`. */
  labelledby?: string
  /** The group's name for assistive tech, when there is no visible label to point at. */
  label?: string
  /** The group's `data-testid`; each input is `<testid>.<value>` unless it has its own. */
  testid?: string
  /** Every input is disabled and the group says so. Default: false. */
  disabled?: boolean
}>()
const emit = defineEmits<{
  /** A tile was chosen: the host makes it the value. */
  'update:modelValue': [value: T]
}>()
defineSlots<{
  /** Decorative artwork above the caption (`{ option, selected }`); it is `aria-hidden`. */
  option?: (props: { option: ChoiceTileOption<T>; selected: boolean }) => unknown
}>()

const uid = useId()
</script>

<template>
  <div
    role="radiogroup"
    class="tiles grid gap-sm"
    :class="disabled && 'opacity-50'"
    :aria-labelledby="labelledby"
    :aria-label="labelledby ? undefined : label"
    :aria-disabled="disabled || undefined"
    :data-testid="testid"
  >
    <label
      v-for="option in options"
      :key="option.value"
      class="tile relative flex min-w-0 flex-col items-center justify-center rounded-md text-center text-caption font-medium"
      :class="[
        option.value === props.modelValue ? 'selected bg-accent-soft text-accent-ink' : 'bg-surface-raised text-ink-muted edge-faint',
        props.disabled && 'disabled',
      ]"
    >
      <input
        type="radio"
        class="tile-input peer absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none opacity-0"
        :name="uid"
        :checked="option.value === props.modelValue"
        :value="option.value"
        :disabled="props.disabled"
        :data-testid="option.testid ?? (props.testid ? `${props.testid}.${option.value}` : undefined)"
        @change="emit('update:modelValue', option.value)"
      />
      <span v-if="$slots.option" class="art pointer-events-none flex items-center justify-center" aria-hidden="true">
        <slot name="option" :option="option" :selected="option.value === props.modelValue" />
      </span>
      <span class="min-w-0 max-w-full wrap-anywhere">{{ option.label }}</span>
      <span
        v-if="option.value === props.modelValue"
        class="tick absolute grid size-md place-items-center rounded-pill bg-accent text-on-ink"
        aria-hidden="true"
      >
        <UiIcon name="check" :size="13" bold />
      </span>
    </label>
  </div>
</template>

<style scoped>
/* Tile grid: the same footprint as the customization option tiles. */
.tiles {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 6rem), 1fr));
}
.tile {
  min-height: calc(var(--size-touch) + var(--spacing-lg));
  gap: calc(var(--spacing-sm) - var(--spacing-xxs));
  padding: var(--spacing-sm) var(--spacing-lg);
  /* Keep the same ring order so the hairline becomes the accent ring without morphing. */
  box-shadow:
    0 0 0 transparent,
    0 0 0 transparent,
    inset 0 0 0 var(--stroke-hairline) var(--color-hairline);
}
.tile.selected {
  box-shadow:
    0 0 0 transparent,
    0 0 0 transparent,
    inset 0 0 0 var(--stroke-icon) var(--color-accent);
}
@media (prefers-reduced-motion: no-preference) {
  /* Ease the accent wash and inset ring in; outgoing clears immediately. */
  .tile {
    transition: transform var(--duration-instant) var(--ease-standard);
  }
  .tile.selected {
    transition:
      transform var(--duration-instant) var(--ease-standard),
      background-color var(--duration-quick) var(--ease-standard),
      box-shadow var(--duration-quick) var(--ease-standard);
  }
  .tile:not(.disabled):active {
    transform: scale(0.97);
  }
}
@media (hover: hover) {
  .tile:not(.selected):not(.disabled):hover {
    background-image: linear-gradient(var(--color-fill), var(--color-fill));
  }
}
.tile:has(:focus-visible) {
  outline: var(--stroke-focus) solid var(--color-accent-ink);
  outline-offset: var(--spacing-xxs);
}
.tick {
  top: var(--spacing-sm);
  right: var(--spacing-sm);
}
</style>
