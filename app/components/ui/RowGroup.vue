<script setup lang="ts">
// Inset grouped rows, iOS style: a quiet fill with a hairline edge; the rows
// inside draw their own inset dividers (Row.vue). Forms in sheets, the avatar
// menu, settings-like lists. `as` (added for Bookretreats): `ul` for a list of
// rows that are list items.
// Optional section parts (from Trappist's Orga group): `label` above as an
// eyebrow, `count` at its right, `note` as a caption under the group, `bare` to
// drop the fill/edge for content bringing its own container; `head` and `note`
// slots replace the count and the note. `labelId` names the section from the
// label. Without any of these the group is the bare inset group, unchanged.
const props = withDefaults(
  defineProps<{
    /** The element around the rows: `ul` when its rows are list items. */
    as?: 'div' | 'ul'
    /** An eyebrow label above the group. Default: none. */
    label?: string
    /** A count at the right of the label row (0 included), shown when there is a label row. Default: none. */
    count?: number | string
    /** A caption under the group. Default: none. */
    note?: string
    /** Drops the fill/edge wrapper and renders the default slot directly (for content bringing its own container). Default: false. */
    bare?: boolean
    /** The id of the label; with `label` the section is named by it (`aria-labelledby`). Default: none. */
    labelId?: string
  }>(),
  { as: 'div', label: undefined, count: undefined, note: undefined, bare: false, labelId: undefined },
)
/** Only the head and note slots the caller gave: they switch the group to its section rendering. */
const slots = useSlots()
defineSlots<{
  /** The rows (`Row`s), which draw their own dividers. */
  default?: () => unknown
  /** Replaces `count` at the end of the label row. */
  head?: () => unknown
  /** Replaces the `note` caption under the group. */
  note?: () => unknown
}>()
/** Whether any added section part is in use; without them the original bare group renders unchanged. */
const sectioned = computed(() => Boolean(props.label || props.count !== undefined || props.note || props.bare || slots.head || slots.note))
</script>

<template>
  <component :is="as" v-if="!sectioned" class="overflow-hidden rounded-md bg-fill edge-faint">
    <slot />
  </component>
  <section v-else class="flex flex-col" :aria-labelledby="label && labelId ? labelId : undefined">
    <div v-if="label || $slots.head" class="mb-sm flex items-center gap-sm">
      <p :id="labelId" class="eyebrow min-w-0 flex-1">{{ label }}</p>
      <slot name="head">
        <span v-if="count !== undefined" class="eyebrow shrink-0 tabular-nums">{{ count }}</span>
      </slot>
    </div>
    <slot v-if="bare" />
    <component :is="as" v-else class="overflow-hidden rounded-md bg-fill edge-faint">
      <slot />
    </component>
    <p v-if="note || $slots.note" class="mt-sm text-caption text-ink-muted">
      <slot name="note">{{ note }}</slot>
    </p>
  </section>
</template>
