import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { ref, watch } from 'vue'
import UiChoiceTiles, { type ChoiceTileOption } from './ChoiceTiles.vue'
import UiIcon, { type IconName } from './Icon.vue'

const FORMATS: ChoiceTileOption<string>[] = [
  { value: 'hardcover', label: 'Hardcover' },
  { value: 'paperback', label: 'Paperback', testid: 'choice-paperback' },
  { value: 'ebook', label: 'Ebook' },
  { value: 'audiobook', label: 'Audiobook' },
]

const LONG_OPTIONS: ChoiceTileOption<string>[] = [
  { value: 'cover', label: 'Hardcover with a cloth-bound spine' },
  { value: 'paper', label: 'Paperback, pocket size for the journey' },
  { value: 'audio', label: 'Audiobook, narrated unabridged' },
]

const ART: Record<string, IconName> = {
  hardcover: 'hardcover',
  paperback: 'paperback',
  ebook: 'tablet',
  audiobook: 'audiobook',
}

/**
 * A radiogroup of option tiles, each a native radio laid over its label. The group is named by the visible
 * element `labelledby` points at (it wins) or by `label`; the caller owns the choice with `v-model`.
 */
const meta = {
  title: 'Base/ChoiceTiles',
  component: UiChoiceTiles,
  parameters: {
    docs: {
      description: {
        component:
          'A choice of one as a grid of tiles: a native radio per tile (Tab, Space, the wrapping arrows, disabled inputs and assistive tech work natively), a caption always shown, optional decorative artwork above it, and a selected accent wash, inset ring and check. None is lit while `modelValue` is null or matches no option.',
      },
    },
  },
  args: { modelValue: 'paperback', options: FORMATS, label: 'Format', testid: 'choice', disabled: false },
  render: args => ({
    components: { UiChoiceTiles },
    setup() {
      const value = ref<string | null>(args.modelValue)
      const updates = ref<string[]>([])
      watch(
        () => args.modelValue,
        (next) => {
          value.value = next
          updates.value = []
        },
      )
      const onUpdate = (next: string) => {
        value.value = next
        updates.value.push(next)
      }
      return { args, value, updates, onUpdate }
    },
    template: `
      <div class="w-(--size-menu)" :data-updates="updates.join(',')">
        <UiChoiceTiles v-bind="args" :model-value="value" @update:model-value="onUpdate" />
      </div>`,
  }),
} satisfies Meta<typeof UiChoiceTiles>
export default meta
type Story = StoryObj<typeof meta>

/**
 * Label-only tiles: the caption is the whole tile and the accessible name. A click chooses it, updates the
 * model and emits `update:modelValue`; `testid` names the group and each input (`<testid>.<value>`, unless
 * the option has its own `testid`).
 */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const group = canvas.getByRole('radiogroup')
    await expect(group).toHaveAccessibleName('Format')
    await expect(group).toHaveAttribute('data-testid', 'choice')

    const radios = canvas.getAllByRole('radio')
    await expect(radios.length).toBe(4)
    await expect(radios[0]).toHaveAccessibleName('Hardcover')
    await expect(radios[1]).toBeChecked()
    await expect(radios[2]).not.toBeChecked()
    await expect(canvas.getByTestId('choice-paperback')).toBe(radios[1])
    await expect(canvas.getByTestId('choice.ebook')).toBe(radios[2])

    await userEvent.click(radios[2])
    await expect(radios[2]).toBeChecked()
    await expect(radios[1]).not.toBeChecked()
    await expect(radios[2]).toHaveFocus()
    await expect(canvasElement.querySelector('[data-updates]')).toHaveAttribute('data-updates', 'ebook')
  },
}

/** A visible label names the group through `labelledby`; the `label` prop is then ignored. */
export const VisibleLabel: Story = {
  args: { labelledby: 'choice-heading', label: 'Wrong name' },
  render: (args) => ({
    components: { UiChoiceTiles },
    setup() {
      const value = ref<string | null>(args.modelValue)
      watch(
        () => args.modelValue,
        (next) => (value.value = next),
      )
      return { args, value }
    },
    template: `
      <div class="w-(--size-menu)">
        <p id="choice-heading" class="eyebrow mb-xs">Format</p>
        <UiChoiceTiles v-bind="args" :model-value="value" @update:model-value="value = $event" />
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('radiogroup')).toHaveAccessibleName('Format')
    await expect(canvas.getByRole('radiogroup')).not.toHaveAccessibleName('Wrong name')
  },
}

/**
 * The `option` slot draws decorative artwork above the always-rendered caption (`{ option, selected }`): the
 * wrapper is `aria-hidden`, so the caption remains the radio's accessible name and the tile still takes a tap.
 */
export const Illustrated: Story = {
  render: (args) => ({
    components: { UiChoiceTiles, UiIcon },
    setup() {
      const value = ref<string | null>(args.modelValue)
      watch(
        () => args.modelValue,
        (next) => (value.value = next),
      )
      return { args, value, ART }
    },
    template: `
      <div class="w-(--size-menu)">
        <UiChoiceTiles v-bind="args" :model-value="value" @update:model-value="value = $event">
          <template #option="{ option, selected }">
            <UiIcon :name="ART[option.value]" :size="28" :class="selected ? 'text-accent-ink' : 'text-ink-muted'" />
          </template>
        </UiChoiceTiles>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('radiogroup')).toHaveAccessibleName('Format')
    const paperback = canvas.getByRole('radio', { name: 'Paperback' })
    await expect(paperback).toBeChecked()
    const label = paperback.closest('label')!
    await expect(label.querySelector('.art')).toHaveAttribute('aria-hidden', 'true')
    await expect(within(label).getByText('Paperback')).toBeVisible()

    const ebook = canvas.getByRole('radio', { name: 'Ebook' })
    await userEvent.click(within(ebook.closest('label')!).getByText('Ebook'))
    await expect(ebook).toBeChecked()
    await expect(paperback).not.toBeChecked()
  },
}

/** `null` lights none of the tiles: a choice not made yet. */
export const NoSelection: Story = {
  args: { modelValue: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const radios = canvas.getAllByRole('radio')
    for (const radio of radios) await expect(radio).not.toBeChecked()
    await expect(canvasElement.querySelectorAll('.tick').length).toBe(0)
  },
}

/** A chosen tile carries the accent wash, the inset accent ring and the check in the accent disc. */
export const Selected: Story = {
  args: { modelValue: 'audiobook' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const radio = canvas.getByRole('radio', { name: 'Audiobook' })
    await expect(radio).toBeChecked()
    const label = radio.closest('label')!
    await expect(label.classList.contains('selected')).toBe(true)
    const ticks = label.querySelectorAll('.tick')
    await expect(ticks.length).toBe(1)
    await expect(ticks[0]).toHaveAttribute('aria-hidden', 'true')

    // One tab stop in the native radio group: the chosen tile.
    await userEvent.tab()
    await expect(radio).toHaveFocus()
  },
}

/** Reduced motion keeps the same choice, with transitions and the press scale off (see the play below). */
export const ReducedMotion: Story = {
  args: { modelValue: 'paperback' },
  globals: { motion: 'reduce' },
  play: async ({ canvasElement }) => {
    const { cdp } = await import('@vitest/browser/context')
    const client = cdp()
    // The toolbar only mocks matchMedia and shortens transitions; emulate the actual media query so the
    // component's no-preference rules are off, as on a device set to Reduce Motion.
    await client.send('Emulation.setEmulatedMedia', { features: [] })
    try {
      const canvas = within(canvasElement)
      const selected = canvas.getByRole('radio', { name: 'Paperback' }).closest('label')!
      await waitFor(() => expect(getComputedStyle(selected).transitionProperty).toContain('box-shadow'))

      await client.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
      })
      await waitFor(() => expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true))
      await waitFor(() => expect(getComputedStyle(selected).transitionProperty).toBe('all'))
      // The layer's global Reduce Motion rule finishes transitions at once (Storybook's toolbar rule is shorter still).
      const seconds = (value: string) =>
        value
          .split(',')
          .map((part) => parseFloat(part) * (part.trim().endsWith('ms') ? 0.001 : 1))
      await waitFor(() => expect(Math.max(...seconds(getComputedStyle(selected).transitionDuration))).toBeLessThan(0.001))
    } finally {
      await client.send('Emulation.setEmulatedMedia', { features: [] })
    }
  },
}

/** Every input is disabled natively and the group says so; the choice it shows stays shown. */
export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('radiogroup')).toHaveAttribute('aria-disabled', 'true')
    for (const radio of canvas.getAllByRole('radio')) await expect(radio).toBeDisabled()
    await expect(canvas.getByRole('radio', { name: 'Paperback' })).toBeChecked()
  },
}

/** Long captions wrap inside their tiles at phone width; nothing runs out of the screen. */
export const LongLabelsAtPhoneWidth: Story = {
  args: { modelValue: 'paper', options: LONG_OPTIONS, label: 'Format' },
  globals: { viewport: { value: 'iphone', isRotated: false } },
  render: (args) => ({
    components: { UiChoiceTiles },
    setup() {
      const value = ref<string | null>(args.modelValue)
      watch(
        () => args.modelValue,
        (next) => (value.value = next),
      )
      return { args, value }
    },
    template: `<div class="w-[min(100vw-2rem,390px)]"><UiChoiceTiles v-bind="args" :model-value="value" @update:model-value="value = $event" /></div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const group = canvas.getByRole('radiogroup')
    await expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth + 1)
    const caption = canvas.getByText('Hardcover with a cloth-bound spine')
    await expect(caption).toBeVisible()
    const right = caption.getBoundingClientRect().right
    await expect(right).toBeLessThanOrEqual(group.getBoundingClientRect().right + 1)
  },
}

/**
 * The native radio keyboard pattern: Tab stops on the first tile while none is chosen, Space chooses it, the
 * arrows move the choice and focus together and wrap both ways.
 */
export const Keyboard: Story = {
  args: { modelValue: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const radios = canvas.getAllByRole('radio')
    await userEvent.tab()
    await expect(radios[0]).toHaveFocus()
    await userEvent.keyboard(' ')
    await expect(radios[0]).toBeChecked()

    await userEvent.keyboard('{ArrowRight}')
    await expect(radios[1]).toHaveFocus()
    await expect(radios[1]).toBeChecked()
    await userEvent.keyboard('{ArrowRight}')
    await expect(radios[2]).toHaveFocus()
    await expect(radios[2]).toBeChecked()
    await userEvent.keyboard('{ArrowRight}')
    await expect(radios[3]).toHaveFocus()
    await expect(radios[3]).toBeChecked()
    await userEvent.keyboard('{ArrowRight}')
    await expect(radios[0]).toHaveFocus()
    await expect(radios[0]).toBeChecked()
    await userEvent.keyboard('{ArrowLeft}')
    await expect(radios[3]).toHaveFocus()
    await expect(radios[3]).toBeChecked()
  },
}

/**
 * Two groups showing the same options at once: each instance has its own input `name` (from `useId()`), so
 * choosing in one never unchecks the other or touches its model.
 */
export const IndependentGroups: Story = {
  render: () => ({
    components: { UiChoiceTiles },
    setup: () => ({ FORMATS, first: ref<string | null>('paperback'), second: ref<string | null>('paperback') }),
    template: `
      <div class="flex w-(--size-menu) flex-col gap-md">
        <div>
          <p id="first-heading" class="eyebrow mb-xs">First format</p>
          <UiChoiceTiles v-model="first" :options="FORMATS" labelledby="first-heading" testid="first" />
        </div>
        <div>
          <p id="second-heading" class="eyebrow mb-xs">Second format</p>
          <UiChoiceTiles v-model="second" :options="FORMATS" labelledby="second-heading" testid="second" />
        </div>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const groups = canvas.getAllByRole('radiogroup')
    await expect(groups[0]).toHaveAccessibleName('First format')
    await expect(groups[1]).toHaveAccessibleName('Second format')

    const first = within(groups[0]!).getAllByRole('radio')
    const second = within(groups[1]!).getAllByRole('radio')
    await expect(first[1]).toBeChecked()
    await expect(second[1]).toBeChecked()
    const firstName = (first[1] as HTMLInputElement).name
    const secondName = (second[1] as HTMLInputElement).name
    await expect(firstName).not.toBe('')
    await expect(firstName).not.toBe(secondName)

    await userEvent.click(first[2]!)
    await expect(first[1]).not.toBeChecked()
    await expect(first[2]).toBeChecked()
    await expect(second[1]).toBeChecked()
    await expect(second[2]).not.toBeChecked()
  },
}

/**
 * An external model change or a reset updates the native checked state in place, without moving focus away
 * from the radio the reader was on.
 */
export const ExternalReset: Story = {
  render: () => ({
    components: { UiChoiceTiles },
    setup() {
      const value = ref<string | null>('ebook')
      return { value, FORMATS }
    },
    template: `
      <div class="flex w-(--size-menu) flex-col gap-sm">
        <UiChoiceTiles v-model="value" :options="FORMATS" label="Format" testid="format" />
        <div class="flex gap-sm">
          <button type="button" data-testid="reset" @click="value = null">Reset</button>
          <button type="button" data-testid="set-audiobook" @click="value = 'audiobook'">Set audiobook</button>
        </div>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const radios = canvas.getAllByRole('radio')
    await expect(radios[2]).toBeChecked()
    await userEvent.tab()
    await expect(radios[2]).toHaveFocus()
    await expect(radios[2]).toBeChecked()

    // Programmatic clicks do not move focus (a real click on the Reset button would, as any button does).
    ;(canvas.getByTestId('reset') as HTMLButtonElement).click()
    await waitFor(() => expect(radios[2]).not.toBeChecked())
    await expect(radios[0]).not.toBeChecked()
    await expect(radios[2]).toHaveFocus()

    ;(canvas.getByTestId('set-audiobook') as HTMLButtonElement).click()
    await waitFor(() => expect(radios[3]).toBeChecked())
    await expect(radios[2]).not.toBeChecked()
    await expect(radios[2]).toHaveFocus()
  },
}

/** The focus ring of a keyboard user, forced on with the pseudo-states addon. */
export const FocusVisible: Story = {
  parameters: { pseudo: { focusVisible: ['.tile-input'] } },
}

/** The dark theme. */
export const Night: Story = {
  args: { modelValue: 'ebook' },
  globals: { theme: 'night' },
}
