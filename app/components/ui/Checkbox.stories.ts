import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { ref } from 'vue'
import UiCheckbox from './Checkbox.vue'

const meta = {
  title: 'Base/Checkbox',
  component: UiCheckbox,
  args: { modelValue: false },
  parameters: {
    docs: {
      description: {
        component:
          'A consent or a choice that is ticked, with the Vue Bits SpringCheck motion (fill swell from the box centre, tick draw, optional strike rule with a lag, press feedback, Reduce Motion jump). It keeps the native checkbox under the drawn box for assistive tech, tests and attributes (`data-testid`, `required`, …); Space ticks, Enter ticks too, and the default slot is the label (it may hold a link). Colours default to the theme tokens and can be overridden; the geometry and motion defaults are Vue Bits SpringCheck’s, with `doneOpacity` at 1 so checked copy stays at AA contrast.',
      },
    },
  },
  render: (args) => ({
    components: { UiCheckbox },
    setup() {
      const checked = ref(args.modelValue)
      return { args, checked }
    },
    template: '<UiCheckbox v-bind="args" v-model="checked">I agree to the terms of stay.</UiCheckbox>',
  }),
} satisfies Meta<typeof UiCheckbox>
export default meta
type Story = StoryObj<typeof meta>

/** Unchecked: a hairline box and the label. */
export const Unchecked: Story = {}

/** Checked: the box fills with the accent, the tick draws and the strike rule runs through the words. */
export const Checked: Story = { args: { modelValue: true } }

/** A click toggles it: the native checkbox follows the model both ways. */
export const Toggle: Story = {
  render: () => ({
    components: { UiCheckbox },
    setup: () => ({ checked: ref(false) }),
    template: '<UiCheckbox v-model="checked">Send me the monthly letter.</UiCheckbox>',
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const box = canvas.getByRole('checkbox', { name: /monthly letter/i })
    await expect(box).not.toBeChecked()
    await userEvent.click(box)
    await expect(box).toBeChecked()
    await userEvent.click(box)
    await expect(box).not.toBeChecked()
  },
}

/** The words are the slot and may hold a link; the whole row (at least 44 high) is the label. */
export const WithLink: Story = {
  render: () => ({
    components: { UiCheckbox },
    setup: () => ({ checked: ref(false) }),
    template: `
      <UiCheckbox v-model="checked">
        I have read the <a href="#terms" class="text-accent-ink underline">house rules</a> and the <a href="#privacy" class="text-accent-ink underline">privacy policy</a>.
      </UiCheckbox>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('checkbox', { name: /house rules.*privacy policy/i })).toBeEnabled()
    await expect(canvas.getByText('house rules')).toBeVisible()
    await expect(canvas.getByRole('link', { name: 'house rules' })).toHaveAttribute('href', '#terms')
    await userEvent.click(canvas.getByRole('checkbox', { name: /house rules/i }))
    await expect(canvas.getByRole('checkbox', { name: /house rules/i })).toBeChecked()
  },
}

/** Long copy wraps beside the box; the box stays aligned with the first line. */
export const LongText: Story = {
  parameters: { layout: 'padded' },
  render: () => ({
    components: { UiCheckbox },
    setup: () => ({ checked: ref(true) }),
    template: `
      <div class="max-w-(--size-menu)">
        <UiCheckbox v-model="checked">
          Yes, please send me occasional emails about new retreats, early-bird prices and changes to the programme I have booked. I can unsubscribe at any time with one click.
        </UiCheckbox>
      </div>`,
  }),
}

/** Attributes such as `disabled` go to the native input; a disabled row does not toggle. */
export const Disabled: Story = {
  render: () => ({
    components: { UiCheckbox },
    setup: () => ({ on: ref(true), off: ref(false) }),
    template: `
      <div class="flex flex-col gap-sm">
        <UiCheckbox v-model="off" disabled>Disabled, unchecked</UiCheckbox>
        <UiCheckbox v-model="on" disabled>Disabled, checked</UiCheckbox>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const off = canvas.getByRole('checkbox', { name: 'Disabled, unchecked' })
    const on = canvas.getByRole('checkbox', { name: 'Disabled, checked' })
    await expect(off).toBeDisabled()
    await expect(on).toBeDisabled()
    await expect(on).toBeChecked()
    await userEvent.click(off)
    await expect(off).not.toBeChecked()
  },
}

/** Controlled by the parent: a click emits `update:modelValue`, and an outside change drives the tick too. */
export const Controlled: Story = {
  render: () => ({
    components: { UiCheckbox },
    setup: () => {
      const checked = ref(false)
      return { checked }
    },
    template: `
      <div class="flex flex-col items-start gap-sm">
        <UiCheckbox v-model="checked">Remember this choice</UiCheckbox>
        <button type="button" data-testid="flip" @click="checked = !checked">Flip from outside</button>
        <span data-testid="state">{{ checked }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const box = canvas.getByRole('checkbox', { name: /remember this choice/i })
    const state = canvas.getByTestId('state')
    await expect(box).not.toBeChecked()
    await expect(state).toHaveTextContent('false')
    await userEvent.click(box)
    await expect(box).toBeChecked()
    await expect(state).toHaveTextContent('true')
    await userEvent.click(canvas.getByTestId('flip'))
    await expect(box).not.toBeChecked()
    await expect(state).toHaveTextContent('false')
  },
}

/**
 * A parent re-render must not reset a ticked row back to the unchecked drawing: ticking a sibling
 * or typing in another field re-patches the slot, and the current tick stays visible.
 */
export const ParentRerender: Story = {
  globals: { motion: 'reduce' },
  render: () => ({
    components: { UiCheckbox },
    setup: () => ({ first: ref(false), second: ref(false), query: ref('') }),
    template: `
      <div class="flex flex-col items-start gap-sm">
        <UiCheckbox v-model="first">First choice <span data-testid="first-note">{{ second ? 'second on' : 'second off' }} {{ query }}</span></UiCheckbox>
        <UiCheckbox v-model="second">Second choice</UiCheckbox>
        <input v-model="query" type="search" aria-label="Filter" autocomplete="off" class="border-b bg-transparent text-input text-ink" />
        <span data-testid="typed">{{ query.length }} typed</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const first = canvas.getByRole('checkbox', { name: /First choice/ })
    const second = canvas.getByRole('checkbox', { name: 'Second choice' })
    const rowOf = (box: HTMLElement) => box.closest('.ui-check') as HTMLElement
    const fillOf = (box: HTMLElement) => rowOf(box).querySelector('.fill') as HTMLElement
    const tickOf = (box: HTMLElement) => rowOf(box).querySelector('.tick path') as SVGPathElement
    const ruleOf = (box: HTMLElement) => rowOf(box).querySelector('.rule') as HTMLElement
    const boxOf = (box: HTMLElement) => rowOf(box).querySelector('.box') as HTMLElement

    await userEvent.click(first)
    await waitFor(() => expect(fillOf(first).style.transform).toBe('scale(1)'))
    await userEvent.click(second)
    await expect(first).toBeChecked()
    await expect(second).toBeChecked()
    await waitFor(() => {
      expect(fillOf(first).style.transform).toBe('scale(1)')
      expect(boxOf(first).style.transform).toBe('scale(1)')
      expect(Number.parseFloat(tickOf(first).style.strokeDashoffset)).toBe(0)
      expect(ruleOf(first).style.transform).toBe('scaleX(1)')
    })

    await userEvent.type(canvas.getByRole('searchbox', { name: 'Filter' }), 'a')
    await waitFor(() => {
      expect(fillOf(first).style.transform).toBe('scale(1)')
      expect(fillOf(second).style.transform).toBe('scale(1)')
    })
  },
}

/** The re-render regression in the night theme. */
export const NightParentRerender: Story = { ...ParentRerender, globals: { theme: 'night', motion: 'reduce' } }

/** Keyboard: Tab reaches the checkbox, Space ticks it and Enter ticks it back. */
export const Keyboard: Story = {
  render: () => ({
    components: { UiCheckbox },
    setup: () => ({ checked: ref(false) }),
    template: '<div class="p-ms"><UiCheckbox v-model="checked">Accept the delivery</UiCheckbox></div>',
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const box = canvas.getByRole('checkbox', { name: /accept the delivery/i })
    await userEvent.tab()
    await expect(box).toHaveFocus()
    await userEvent.keyboard(' ')
    await expect(box).toBeChecked()
    await userEvent.keyboard('{Enter}')
    await expect(box).not.toBeChecked()
  },
}

/** The look is configurable per instance: box size, radius, font size, strike side and colours. */
export const CustomLook: Story = {
  args: {
    modelValue: true,
    boxSize: 34,
    boxRadius: 12,
    fontSize: 16,
    strike: 'center',
    doneOpacity: 0.75,
    color: 'var(--color-ink)',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const box = canvas.getByRole('checkbox', { name: /terms of stay/i })
    await expect(box).toBeChecked()
    await waitFor(() => expect(canvasElement.querySelector('.rule')).toBeTruthy())
  },
}

/** Reduce Motion: a pointer click jumps straight to the new state, with no spring in between. */
export const ReducedMotion: Story = {
  globals: { motion: 'reduce' },
  render: () => ({
    components: { UiCheckbox },
    setup: () => ({ checked: ref(false) }),
    template: '<UiCheckbox v-model="checked">Tick in one step</UiCheckbox>',
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const box = canvas.getByRole('checkbox', { name: /tick in one step/i })
    await userEvent.click(box)
    await expect(box).toBeChecked()
    await waitFor(() => expect(canvasElement.querySelector('.fill')!.style.transform).toBe('scale(1)'))
    await waitFor(() => expect(canvasElement.querySelector('.rule')!.style.transform).toBe('scaleX(1)'))
  },
}

export const Night: Story = { args: { modelValue: true }, globals: { theme: 'night' } }
