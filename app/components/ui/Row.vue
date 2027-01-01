<script setup lang="ts">
import UiIcon from './Icon.vue'
// One row in a RowGroup: an optional icon, the label, the value on the right
// (or a placeholder), an optional chevron. 48 px tall, a hairline divider
// inset under the text from the second row on. `as` makes it a button, an `a` (a link
// out of the app: `href`, `target`, `rel` fall through) or, with `to`, an in-app link;
// interactive rows need a data-testid from the caller.
// Slot `lead` (added for Bookretreats) stands in the icon's place (a face, a mark of the app's own).
// `sub` (or the `sub` slot) adds a second line under the label; `disabled` dims
// the row and makes it inert: no hover, no activation (a link stays in place,
// its click prevented and its tab stop removed).
import type { RouteLocationRaw } from 'vue-router'
import type { IconName } from './Icon.vue'

const props = withDefaults(
  defineProps<{
    /** The row's name, on the left. */
    label: string
    /** The value on the right. */
    value?: string
    /** Stands in the value's place while there is none, in the quiet colour. */
    placeholder?: string
    /** A second line under the label, in figures at the meta size; the `sub` slot takes its place when given. Default: none. */
    sub?: string
    /** An icon before the label; the `lead` slot takes its place when given. */
    icon?: IconName
    /** A chevron after the value: this row leads somewhere. */
    chevron?: boolean
    /** The value in tabular figures at the caption size (a number, a code). */
    mono?: boolean
    /** `danger` for a destructive row: the type in the error colour. */
    tone?: 'default' | 'danger'
    /** Dims the row and makes it inert: no hover, no activation. Default: false. */
    disabled?: boolean
    /** An in-app destination: the row becomes a `NuxtLink`. */
    to?: RouteLocationRaw
    /** The element the row is: a `div`, a `button`, or an `a` (a link out of the app). */
    as?: 'div' | 'button' | 'a'
  }>(),
  { value: undefined, placeholder: undefined, sub: undefined, icon: undefined, chevron: false, mono: false, tone: 'default', disabled: false, to: undefined, as: 'div' },
)

defineSlots<{
  /** Stands in the icon's place (a face, a mark of the app's own). */
  lead?: () => unknown
  /** The value's place: anything shown on the right instead of `value` or `placeholder`. */
  default?: () => unknown
  /** The second line under the label, instead of `sub`. */
  sub?: () => unknown
  /** After the value, before the chevron (a star, a badge). */
  trailing?: () => unknown
}>()

const NuxtLink = resolveComponent('NuxtLink')
const tag = computed(() => (props.to ? NuxtLink : props.as))
const slots = useSlots()
/** A second line (`sub` or the `sub` slot) makes the label a full-width block over the title. */
const twoLine = computed(() => props.sub !== undefined || Boolean(slots.sub))

/** A disabled row takes no activation: the click is cancelled (links do not navigate). */
function onClick(event: MouseEvent) {
  if (!props.disabled) return
  event.preventDefault()
  event.stopImmediatePropagation()
}
</script>

<template>
  <component
    :is="tag"
    :to="to"
    :type="as === 'button' && !to ? 'button' : undefined"
    :disabled="disabled && as === 'button' && !to"
    :aria-disabled="disabled || undefined"
    :tabindex="disabled && (as === 'a' || to) ? -1 : undefined"
    class="ui-row relative flex min-h-(--size-row) w-full items-center gap-ms px-inset text-left text-body"
    :class="[
      tone === 'danger' ? 'text-error' : 'text-ink',
      (as === 'button' || as === 'a' || to) && !disabled && 'not-disabled:hover:bg-fill active:bg-fill-strong',
      disabled && 'pointer-events-none opacity-60',
    ]"
    @click.capture="onClick"
  >
    <slot name="lead"><UiIcon v-if="icon" :name="icon" :size="18" :class="tone === 'danger' ? '' : 'text-ink-faint'" /></slot>
    <span v-if="twoLine" class="min-w-0 flex-1">
      <span class="block text-body" :class="value !== undefined || placeholder ? 'text-ink-muted' : ''">{{ label }}</span>
      <span class="mt-xxs block truncate figures text-meta text-ink-faint"><slot name="sub">{{ sub }}</slot></span>
    </span>
    <span v-else class="shrink-0" :class="value !== undefined || placeholder ? 'text-ink-muted' : ''">{{ label }}</span>
    <span class="flex min-w-0 flex-1 items-center justify-end-safe gap-sm truncate text-right" :class="mono && 'figures text-caption'">
      <slot>
        <template v-if="value">{{ value }}</template>
        <span v-else-if="placeholder" class="text-ink-faint">{{ placeholder }}</span>
      </slot>
    </span>
    <slot name="trailing" />
    <UiIcon v-if="chevron" name="chevron" :size="15" bold class="-mr-xs text-ink-ghost" />
  </component>
</template>

<style scoped>
.ui-row + .ui-row::before {
  position: absolute;
  top: 0;
  right: 0;
  left: var(--spacing-inset);
  height: var(--stroke-hairline);
  content: '';
  background: var(--color-hairline-strong);
}
</style>
