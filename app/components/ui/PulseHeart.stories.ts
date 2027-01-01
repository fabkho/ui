import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { ref } from 'vue'
import UiPulseHeart from './PulseHeart.vue'

const meta = {
  title: 'Base/PulseHeart',
  component: UiPulseHeart,
  args: { count: 12 },
  parameters: {
    docs: {
      description: {
        component:
          'A like button with the Vue Bits PulseHeart motion: a heart, star or thumb (or the `icon` slot) with a count that rolls like an odometer, the glyph popping with overshoot and the pill beating while it swaps. `liked`/`defaultLiked` work controlled or uncontrolled and `@change` carries the next state and count; the accessible name says “Like, 12” and `aria-pressed` says whether it is lit. Colours default to the theme tokens (accent, ink-faint, surface-raised, ink) and can be overridden. Reduce Motion flips the state at once with no pointer run; a coarse pointer gets at least a 44 px target.',
      },
    },
  },
  render: (args) => ({
    components: { UiPulseHeart },
    setup: () => ({ args }),
    template: '<UiPulseHeart v-bind="args" />',
  }),
} satisfies Meta<typeof UiPulseHeart>
export default meta
type Story = StoryObj<typeof meta>

/** A click likes it: the glyph pops with overshoot, the pill beats and the count rolls from 12 to 13. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Like, 12' })
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(canvas.getByRole('button', { name: 'Like, 13' })).toBe(button)
    // The odometer cell exists while the count rolls, then settles on 13.
    await waitFor(() => expect(button.querySelector('.roller')).toBeTruthy())
    await waitFor(() => expect(button.querySelector('.count')!.textContent).toBe('13'))
  },
}

/** Already liked, with a bigger count. */
export const Liked: Story = { args: { defaultLiked: true, count: 42 } }

/** A click takes a like back too: 12 becomes 11. */
export const Unlike: Story = {
  args: { defaultLiked: true, count: 12 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Like, 12' })
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() => expect(button.querySelector('.count')!.textContent).toBe('11'))
  },
}

/** The star glyph. */
export const Star: Story = { args: { icon: 'star', count: 7, defaultLiked: true } }

/** The thumb glyph. */
export const Thumb: Story = { args: { icon: 'thumb', count: 3 } }

/** The `icon` slot replaces the glyph; the accessible label and count stay. */
export const IconSlot: Story = {
  args: { count: 4 },
  render: (args) => ({
    components: { UiPulseHeart },
    setup: () => ({ args }),
    template: `
      <UiPulseHeart v-bind="args" label="Appreciate">
        <template #icon>
          <svg data-testid="custom-icon" viewBox="0 0 24 24" class="size-full"><circle cx="12" cy="12" r="8" /></svg>
        </template>
      </UiPulseHeart>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('custom-icon')).toBeVisible()
    const button = canvas.getByRole('button', { name: 'Appreciate, 4' })
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(button.querySelector('.count')!.textContent).toBe('5'))
  },
}

/** Without the count the glyph stands alone and the accessible name is just the label. */
export const NoCount: Story = {
  args: { showCount: false, count: 10 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Like' })
    expect(button.querySelector('.count')).toBeNull()
    await expect(button).toBeVisible()
  },
}

/** `idleOutline: false` fills the glyph even when unliked. */
export const Solid: Story = { args: { idleOutline: false, count: 5 } }

/** Disabled: it cannot be clicked and keeps its state. */
export const Disabled: Story = {
  args: { disabled: true, count: 3 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Like, 3' })
    await expect(button).toBeDisabled()
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'false')
  },
}

/** Controlled by the parent: `@change` carries the next liked state and count. */
export const Controlled: Story = {
  args: { liked: false, count: 4 },
  render: (args) => ({
    components: { UiPulseHeart },
    setup() {
      const liked = ref(args.liked ?? false)
      const count = ref(args.count ?? 0)
      const change = (nextLiked: boolean, nextCount: number) => {
        liked.value = nextLiked
        count.value = nextCount
      }
      return { args, liked, count, change }
    },
    template: `
      <div class="flex flex-col items-start gap-sm">
        <UiPulseHeart v-bind="args" :liked="liked" :count="count" @change="change" />
        <span data-testid="state">{{ liked }} {{ count }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Like, 4' })
    const state = canvas.getByTestId('state')
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(state).toHaveTextContent('false 4')
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(state).toHaveTextContent('true 5')
    await waitFor(() => expect(button.querySelector('.count')!.textContent).toBe('5'))
  },
}

/** Reduce Motion: the state and count change at once, with no pointer run and no roll. */
export const ReducedMotion: Story = {
  globals: { motion: 'reduce' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Like, 12' })
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(button.querySelector('.count')!.textContent).toBe('13'))
    expect(button.dataset.running).toBeUndefined()
    expect(button.querySelector('.roller')).toBeNull()
  },
}

/** Small size on a dense timeline. */
export const Small: Story = { args: { size: 28, corner: 22, count: 9 } }

export const Night: Story = { args: { defaultLiked: true, count: 128 }, globals: { theme: 'night' } }
