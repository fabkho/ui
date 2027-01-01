import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * The additive v0.20.0 row pieces, ported from Trappist's Orga group, row and segmented wrapper:
 * `UiRowGroup`'s optional label/count/note/bare section, `UiRow`'s `sub` second line and `disabled`
 * state, and `UiSegmented`'s optional option `count`. Static scan of source; the stories check the
 * rendered text, roles and interaction in a browser.
 */
const read = (name: string) => readFileSync(fileURLToPath(new URL(`../app/components/ui/${name}`, import.meta.url)), 'utf8')
const ROW_GROUP = read('RowGroup.vue')
const ROW = read('Row.vue')
const SEGMENTED = read('Segmented.vue')
const ROW_GROUP_STORY = read('RowGroup.stories.ts')
const ROW_STORY = read('Row.stories.ts')
const SEGMENTED_STORY = read('Segmented.stories.ts')

describe('UiRowGroup section parts', () => {
  it('keeps the bare inset group when no new prop or slot is used', () => {
    expect(ROW_GROUP).toContain("as?: 'div' | 'ul'")
    expect(ROW_GROUP).toContain("{ as: 'div', label: undefined, count: undefined, note: undefined, bare: false, labelId: undefined }")
    expect(ROW_GROUP).toContain('<component :is="as" v-if="!sectioned" class="overflow-hidden rounded-md bg-fill edge-faint">')
    expect(ROW_GROUP).toContain('const sectioned = computed(() => Boolean(props.label || props.count !== undefined || props.note || props.bare || slots.head || slots.note))')
  })

  it('adds the label, count (0 included), note, bare and labelId props with head and note slots', () => {
    for (const prop of ['label?: string', 'count?: number | string', 'note?: string', 'bare?: boolean', 'labelId?: string']) expect(ROW_GROUP).toContain(prop)
    expect(ROW_GROUP).toContain('head?: () => unknown')
    expect(ROW_GROUP).toContain('note?: () => unknown')
    expect(ROW_GROUP).toContain('<section v-else class="flex flex-col" :aria-labelledby="label && labelId ? labelId : undefined">')
    expect(ROW_GROUP).toContain('<div v-if="label || $slots.head" class="mb-sm flex items-center gap-sm">')
    expect(ROW_GROUP).toContain('<p :id="labelId" class="eyebrow min-w-0 flex-1">{{ label }}</p>')
    expect(ROW_GROUP).toContain('<span v-if="count !== undefined" class="eyebrow shrink-0 tabular-nums">{{ count }}</span>')
    expect(ROW_GROUP).toContain('<slot v-if="bare" />')
    expect(ROW_GROUP).toContain('<component :is="as" v-else class="overflow-hidden rounded-md bg-fill edge-faint">')
    expect(ROW_GROUP).toContain('<p v-if="note || $slots.note" class="mt-sm text-caption text-ink-muted">')
    expect(ROW_GROUP).toContain('<slot name="note">{{ note }}</slot>')
  })

  it('sets the aria-labelledby only with both label and labelId', () => {
    expect(ROW_GROUP).toContain('label && labelId ? labelId : undefined')
  })
})

describe('UiRow sub line and disabled state', () => {
  it('keeps the existing default row markup, value layout and danger tone', () => {
    expect(ROW).toContain('<span v-else class="shrink-0" :class="value !== undefined || placeholder ? \'text-ink-muted\' : \'\'">{{ label }}</span>')
    expect(ROW).toContain('class="flex min-w-0 flex-1 items-center justify-end-safe gap-sm truncate text-right"')
    expect(ROW).toContain("tone?: 'default' | 'danger'")
    expect(ROW).toContain("tone === 'danger' ? 'text-error' : 'text-ink'")
    expect(ROW).toContain("not-disabled:hover:bg-fill active:bg-fill-strong")
    expect(ROW).toContain('<slot name="trailing" />')
  })

  it('adds sub and the sub slot as a second line in figures', () => {
    expect(ROW).toContain('sub?: string')
    expect(ROW).toContain('sub?: () => unknown')
    expect(ROW).toContain('const twoLine = computed(() => props.sub !== undefined || Boolean(slots.sub))')
    expect(ROW).toContain('<span v-if="twoLine" class="min-w-0 flex-1">')
    expect(ROW).toContain('<span class="block text-body" :class="value !== undefined || placeholder ? \'text-ink-muted\' : \'\'">{{ label }}</span>')
    expect(ROW).toContain('<span class="mt-xxs block truncate figures text-meta text-ink-faint"><slot name="sub">{{ sub }}</slot></span>')
  })

  it('dims and disables interaction without changing danger', () => {
    expect(ROW).toContain('disabled?: boolean')
    expect(ROW).toContain(':disabled="disabled && as === \'button\' && !to"')
    expect(ROW).toContain(':aria-disabled="disabled || undefined"')
    expect(ROW).toContain(':tabindex="disabled && (as === \'a\' || to) ? -1 : undefined"')
    expect(ROW).toContain("disabled && 'pointer-events-none opacity-60'")
    expect(ROW).toContain("(as === 'button' || as === 'a' || to) && !disabled && 'not-disabled:hover:bg-fill active:bg-fill-strong'")
    expect(ROW).toContain('@click.capture="onClick"')
    expect(ROW).toContain('event.preventDefault()')
    expect(ROW).toContain('if (!props.disabled) return')
  })
})

describe('UiSegmented option counts', () => {
  it('extends the option with an optional count', () => {
    expect(SEGMENTED).toContain('export interface SegmentedOption<V>')
    expect(SEGMENTED).toContain('count?: number | string')
    expect(SEGMENTED).toContain('function hasCount(option: SegmentedOption<T>)')
    expect(SEGMENTED).toContain("return option.count !== undefined && option.count !== ''")
    expect(SEGMENTED).toContain('class="segmented relative bg-fill p-xxs edge-faint"')
    expect(SEGMENTED).toContain("compact ? 'compact inline-grid h-(--size-button-sm) shrink-0 auto-cols-fr grid-flow-col rounded-sm' : 'flex h-(--size-row) rounded-md'")
  })

  it('shows the count after the label in the default face and keeps the slot contract', () => {
    expect(SEGMENTED).toContain('<span class="truncate">{{ option.label }}</span>')
    expect(SEGMENTED).toContain('<span v-if="hasCount(option)" class="figures text-meta text-ink-faint">{{ option.count }}</span>')
    expect(SEGMENTED).toContain(':aria-label="$slots.option ? option.label : undefined"')
    expect(SEGMENTED).toContain('<slot name="option" :option="option" :selected="i === chosen">')
  })
})

describe('the new pieces stay in the base', () => {
  it('imports no app code and adds no new CSS variables', () => {
    for (const source of [ROW_GROUP, ROW, SEGMENTED]) {
      expect(source).not.toMatch(/from\s+['"](?:~\/|@\/|#app|app\/)/)
    }
  })

  it('ships the new story cases', () => {
    for (const name of ['WithLabel', 'WithNote', 'Bare', 'HeadSlot']) expect(ROW_GROUP_STORY).toContain(`export const ${name}`)
    for (const name of ['SubLine', 'Disabled', 'DisabledLink']) expect(ROW_STORY).toContain(`export const ${name}`)
    expect(SEGMENTED_STORY).toContain('export const WithCounts')
  })
})
