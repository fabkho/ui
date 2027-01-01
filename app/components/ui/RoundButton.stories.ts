import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, within } from 'storybook/test'
import { ref, watch } from 'vue'
import UiRoundButton from './RoundButton.vue'

/** Chrome that floats over content: the glass blurs what is behind it, so the stories sit on a busy backdrop. */
const meta = {
  title: 'Base/RoundButton',
  component: UiRoundButton,
  parameters: {
    docs: {
      description: {
        component:
          'A round glass button for chrome that floats over content (a back arrow, a close, the reader\'s Aa), with the icon or the slot as its face and `label` as its name for assistive tech. `pressed` makes it a toggle (`aria-pressed`): the face fills with the accent; without it the button is a plain action.',
      },
    },
  },
  args: { icon: 'back', label: 'Back' },
  decorators: [
    () => ({
      template:
        '<div class="rounded-md bg-linear-to-br from-accent to-surface-raised p-xl"><story /></div>',
    }),
  ],
} satisfies Meta<typeof UiRoundButton>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Back' })
    await expect(button).not.toHaveAttribute('aria-pressed')
  },
}
export const Close: Story = { args: { icon: 'close', label: 'Close' } }

/** A toggle on (`pressed`): the `sort` icon on the accent fill, and `aria-pressed="true"` for assistive tech. */
export const Pressed: Story = {
  args: { icon: 'sort', label: 'Sort', pressed: true },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Sort' })
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(button).toBeVisible()
  },
}

/** A sort toggle: `pressed` starts off (`aria-pressed="false"`); a tap flips it to the accent fill and back. */
export const SortToggle: Story = {
  args: { icon: 'sort', label: 'Sort', pressed: false },
  render: args => ({
    components: { UiRoundButton },
    setup() {
      const on = ref(args.pressed)
      watch(() => args.pressed, value => (on.value = value))
      return { args, on }
    },
    template: '<UiRoundButton v-bind="args" :pressed="on" @click="on = !on" />',
  }),
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Sort' })
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'false')
  },
}

/** Attributes such as `disabled` fall through to the button. */
export const Disabled: Story = { args: { disabled: true } as object }

/** The default slot takes a face that is not an icon (the reader's Aa); `label` is still what assistive tech says. */
export const TextFace: Story = {
  args: { icon: undefined, label: 'Text settings' },
  render: args => ({
    components: { UiRoundButton },
    setup: () => ({ args }),
    template: '<UiRoundButton v-bind="args"><span class="text-caption">Aa</span></UiRoundButton>',
  }),
}

/** The Glass setting (an app's `--glass-solid` 100 %, `--glass-scale` 0): no transparency, the sheet's own colour. An app that sets neither gets the glass above. */
export const GlassOff: Story = {
  render: args => ({
    components: { UiRoundButton },
    setup: () => ({ args }),
    template: '<div style="--glass-solid: 100%; --glass-scale: 0"><UiRoundButton v-bind="args" /></div>',
  }),
}

export const Night: Story = { globals: { theme: 'night' } }
