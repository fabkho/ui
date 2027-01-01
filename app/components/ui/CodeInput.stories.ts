import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { ref } from 'vue'
import UiCodeInput from './CodeInput.vue'
import { fitsTheScreen, largeText } from '../../../.storybook/large-text'

const meta = {
  title: 'Base/CodeInput',
  component: UiCodeInput,
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'A one-time code field: one real, transparent input over drawn cells so the keyboard’s code suggestion fills it, with the next empty cell marked while it has focus.',
      },
    },
  },
  args: {
    id: 'code',
    length: 6,
    invalid: false,
    modelValue: '',
    'aria-label': 'Confirmation code',
    'data-testid': 'codeInput',
  } as object,
  render: args => ({
    components: { UiCodeInput },
    setup: () => ({ args, code: ref(String((args as { modelValue?: string }).modelValue ?? '')) }),
    template: '<div class="w-[320px] max-w-full"><UiCodeInput v-bind="args" v-model="code" /></div>',
  }),
} satisfies Meta<typeof UiCodeInput>
export default meta
type Story = StoryObj<typeof meta>

const cellsOf = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('[aria-hidden="true"] > span'))

/** Empty code: six drawn cells (hidden from assistive tech) behind one named textbox. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole('textbox', { name: 'Confirmation code' })
    await expect(input).toHaveValue('')
    await expect(input).toHaveAttribute('id', 'code')
    await expect(input).toHaveAttribute('data-testid', 'codeInput')
    await expect(input).toHaveAttribute('inputmode', 'numeric')
    await expect(input).toHaveAttribute('autocomplete', 'one-time-code')
    const cells = cellsOf(canvasElement)
    await expect(cells).toHaveLength(6)
    await expect(canvasElement.querySelector('[aria-hidden="true"]')).not.toBeNull()
  },
}

/** Three digits filled, the rest waiting. */
export const PartlyFilled: Story = {
  args: { modelValue: '123' },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole('textbox', { name: 'Confirmation code' })
    await expect(input).toHaveValue('123')
    const texts = cellsOf(canvasElement).map(cell => cell.textContent?.trim())
    await expect(texts).toEqual(['1', '2', '3', '', '', ''])
  },
}

/** A full six-digit code. */
export const Complete: Story = {
  args: { modelValue: '123456' },
  play: async ({ canvasElement }) => {
    const texts = cellsOf(canvasElement).map(cell => cell.textContent?.trim())
    await expect(texts).toEqual(['1', '2', '3', '4', '5', '6'])
  },
}

/** Four cells instead of six (`length: 4`). */
export const FourCells: Story = {
  args: { length: 4, modelValue: '12' },
  play: async ({ canvasElement }) => {
    const cells = cellsOf(canvasElement)
    await expect(cells).toHaveLength(4)
    const texts = cells.map(cell => cell.textContent?.trim())
    await expect(texts).toEqual(['1', '2', '', ''])
  },
}

/** `invalid`: the field is `aria-invalid` and every cell carries the error border. */
export const Invalid: Story = {
  args: { modelValue: '123', invalid: true },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole('textbox', { name: 'Confirmation code' })
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    for (const cell of cellsOf(canvasElement)) await expect(cell.classList.contains('border-error')).toBe(true)
  },
}

/**
 * Focus and caret: only the next empty cell shows the caret while the field has the keyboard;
 * typing moves it on, and all fall-through attributes sit on the real input.
 */
export const FocusAndCaret: Story = {
  args: { modelValue: '123' },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole('textbox', { name: 'Confirmation code' })
    await userEvent.click(input)
    await expect(input).toHaveFocus()
    const cells = cellsOf(canvasElement)
    await expect(cells).toHaveLength(6)
    await expect(cells[3]!.querySelector('.caret')).not.toBeNull()
    await expect(cells[0]!.querySelector('.caret')).toBeNull()
    await expect(cells[1]!.querySelector('.caret')).toBeNull()
    await expect(cells[2]!.querySelector('.caret')).toBeNull()
    input.setSelectionRange(input.value.length, input.value.length)
    await userEvent.keyboard('4')
    await waitFor(() => expect(input).toHaveValue('1234'))
    await expect(cells[3]!.querySelector('.caret')).toBeNull()
    await expect(cells[4]!.querySelector('.caret')).not.toBeNull()
    await expect(input).toHaveAttribute('id', 'code')
    await expect(input).toHaveAttribute('data-testid', 'codeInput')
    await expect(input).toHaveAttribute('aria-label', 'Confirmation code')
    await expect(input).toHaveAttribute('type', 'text')
    const style = getComputedStyle(input)
    await expect(style.display).not.toBe('none')
    await expect(style.visibility).not.toBe('hidden')
  },
}

/** Typing a full code fills every drawn cell. */
export const Paste: Story = {
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole('textbox', { name: 'Confirmation code' })
    await userEvent.click(input)
    await userEvent.type(input, '654321')
    await waitFor(() => expect(input).toHaveValue('654321'))
    const texts = cellsOf(canvasElement).map(cell => cell.textContent?.trim())
    await expect(texts).toEqual(['6', '5', '4', '3', '2', '1'])
  },
}

/** The dark theme with a partly filled code. */
export const Night: Story = {
  args: { modelValue: '123' },
  globals: { theme: 'night' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('textbox', { name: 'Confirmation code' })).toHaveValue('123')
  },
}

/** At 200 % text the field still fits the screen. */
export const LargeText: Story = {
  args: { modelValue: '123' },
  decorators: [largeText],
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('textbox', { name: 'Confirmation code' })).toBeVisible()
    await expect(fitsTheScreen()).toBe(true)
  },
}
