import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { ref } from 'vue'
import UiBellToggle from './BellToggle.vue'
import { fitsTheScreen, largeText, textIsWhole } from '../../../.storybook/large-text'
/** The bell's WAAPI swings on the glyph (CSS colour transitions are not a ring). */
const swings = (button: Element) =>
  button.querySelector('.glyph')!.getAnimations().filter((a) => !('transitionProperty' in a))

const meta = {
  title: 'Base/BellToggle',
  component: UiBellToggle,
  args: { count: 3 },
  parameters: {
    docs: {
      description: {
        component:
          'The notifications toggle from Vue Bits’ BellToggle: “Notify me” / “You’ll be notified” in a clipped pill whose width is measured from the longer label (ResizeObserver), the label cross-fading and the pill spring-resizing; switching on rings the bell with sound waves (or a separate clapper) and a new count wobbles it while the badge pops (`9+` past nine). `pressed`/`defaultPressed` work controlled or uncontrolled, `@change` carries the next state, `aria-pressed` carries it for assistive tech and `label` (or the off label) names the button. Colours default to the theme tokens and can be overridden; Reduce Motion jumps the state and the clip without spring or ring. Sizes, labels, badge and waves are rem, so they follow the root font size; long labels wrap inside the pill. Attributes (`data-testid`, `id`, `aria-*`, listeners) go to the inner button; `class` and `style` stay on the root wrapper.',
      },
    },
  },
  render: (args) => ({
    components: { UiBellToggle },
    setup: () => ({ args }),
    template: '<UiBellToggle v-bind="args" />',
  }),
} satisfies Meta<typeof UiBellToggle>
export default meta
type Story = StoryObj<typeof meta>

/** Off at first: “Notify me”. A click turns it on, rings the bell and shows the badge. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Notify me' })
    const root = button.closest('.bell')!
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(root).toHaveAttribute('data-on', 'false')
    expect(button.querySelector('.badge')!.hasAttribute('data-show')).toBe(false)
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(root).toHaveAttribute('data-on', 'true')
    await waitFor(() => expect(button.querySelector('.badge')!.hasAttribute('data-show')).toBe(true))
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'false')
  },
}

/** Already on, with a count: the badge shows it. */
export const On: Story = { args: { pressed: true, count: 5 } }

/** Badge and count wobble: passing nine shows “9+”, and a new count wobbles the bell. */
export const BadgeCount: Story = {
  args: { pressed: true, count: 9 },
  render: (args) => ({
    components: { UiBellToggle },
    setup: () => {
      const count = ref(args.count ?? 0)
      return { args, count }
    },
    template: `
      <div class="flex flex-col items-center gap-sm">
        <UiBellToggle v-bind="args" :count="count" />
        <button type="button" data-testid="add" @click="count += 1">Add one</button>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: "You'll be notified, 9" })
    const badge = button.querySelector('.badge')!
    await expect(badge).toHaveTextContent('9')
    await userEvent.click(canvas.getByTestId('add'))
    await waitFor(() => expect(badge).toHaveTextContent('9+'))
    // A count increase wobbles the bell (shorter swings, still WAAPI animations on the glyph).
    await waitFor(() => expect(swings(button).length).toBeGreaterThan(0))
  },
}

/** Controlled by the parent: `@change` carries the next state. */
export const Controlled: Story = {
  args: { count: 2 },
  render: (args) => ({
    components: { UiBellToggle },
    setup() {
      const on = ref(false)
      const change = (next: boolean) => (on.value = next)
      return { args, on, change }
    },
    template: `
      <div class="flex flex-col items-center gap-sm">
        <UiBellToggle v-bind="args" :pressed="on" @change="change" />
        <span data-testid="state">{{ on }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Notify me' })
    const state = canvas.getByTestId('state')
    await expect(state).toHaveTextContent('false')
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(state).toHaveTextContent('true')
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(state).toHaveTextContent('false')
  },
}

/** Disabled: it cannot be toggled and says so. */
export const Disabled: Story = {
  args: { disabled: true, count: 4 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Notify me' })
    await expect(button).toBeDisabled()
    await expect(button.closest('.bell')).toHaveAttribute('data-disabled')
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'false')
  },
}

/** The label prop names the button for assistive tech; the visible labels cross-fade. */
export const Labels: Story = {
  args: { offLabel: 'Enable alerts', onLabel: 'Alerts on', label: 'Alert notifications' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Alert notifications: Enable alerts' })
    await expect(button.querySelector('.label-off')).toHaveTextContent('Enable alerts')
    await expect(button.querySelector('.label-on')).toHaveTextContent('Alerts on')
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(button).toHaveAccessibleName('Alert notifications: Alerts on, 3')
  },
}

/** `clapper` draws the bell with a separate clapper that swings; `waves` draws the sound waves. */
export const Clapper: Story = {
  args: { clapper: true, waves: true, count: 2 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Notify me' })
    await expect(button.querySelector('.clapper')).toBeTruthy()
    await expect(button.querySelectorAll('.wave')).toHaveLength(2)
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(swings(button).length).toBeGreaterThan(0))
  },
}

/** A label change re-measures the pill (ResizeObserver), so the clip follows the new width. */
export const WidthChange: Story = {
  args: { label: 'Notifications', offLabel: 'Notify me', onLabel: "You'll be notified" },
  render: (args) => ({
    components: { UiBellToggle },
    setup() {
      const offLabel = ref(args.offLabel)
      const widen = () => (offLabel.value = 'Notify me about every new chapter')
      return { args, offLabel, widen }
    },
    template: `
      <div class="flex flex-col items-center gap-sm">
        <UiBellToggle v-bind="args" :off-label="offLabel" />
        <button type="button" data-testid="widen" @click="widen">Longer label</button>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: /Notifications/ })
    const root = button.closest('.bell') as HTMLElement
    await waitFor(() => expect(root.style.getPropertyValue('--bt-clip')).not.toBe('0px'))
    const before = root.style.getPropertyValue('--bt-clip')
    await userEvent.click(canvas.getByTestId('widen'))
    await waitFor(() => expect(root.style.getPropertyValue('--bt-clip')).not.toBe(before))
  },
}

/** Reduce Motion: the toggle jumps to its new state with no spring and no ring. */
export const ReducedMotion: Story = {
  globals: { motion: 'reduce' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Notify me' })
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(button.closest('.bell')).toHaveAttribute('data-on', 'true')
    expect(swings(button)).toHaveLength(0)
  },
}

/** The three sizes, from small to large. */
export const Sizes: Story = {
  render: (args) => ({
    components: { UiBellToggle },
    setup: () => ({ args }),
    template: `
      <div class="flex items-center gap-md">
        <UiBellToggle v-bind="args" size="sm" pressed :count="1" />
        <UiBellToggle v-bind="args" size="md" :count="2" />
        <UiBellToggle v-bind="args" size="lg" pressed :count="12" />
      </div>`,
  }),
}

/**
 * The three sizes at 100 %: md is 44 px, sm 36 px and lg 52 px; type is 13.5 / 12.5 / 15 px. These are the
 * defaults the rem metrics preserve at a 16 px root.
 */
export const DefaultSizes: Story = {
  render: Sizes.render,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const buttons = canvas.getAllByRole('button')
    expect(buttons).toHaveLength(3)
    const expected = [
      { height: 36, fontSize: 12.5 },
      { height: 44, fontSize: 13.5 },
      { height: 52, fontSize: 15 },
    ]
    for (const [index, spec] of expected.entries()) {
      const button = buttons[index]
      const rect = button.getBoundingClientRect()
      expect(Math.abs(rect.height - spec.height), `size ${index} height`).toBeLessThanOrEqual(1)
      expect(parseFloat(getComputedStyle(button).fontSize), `size ${index} font`).toBeCloseTo(spec.fontSize, 1)
    }
  },
}

/** `data-testid`, `data-*`, `id`, `aria-describedby` and other attributes go to the inner button; the root keeps only class and style. */
export const AttrsForwarded: Story = {
  args: { count: 2 },
  render: (args) => ({
    components: { UiBellToggle },
    setup: () => ({ args }),
    template: `
      <div>
        <UiBellToggle
          v-bind="args"
          data-testid="bell.md"
          data-foo="bar"
          id="notify-toggle"
          aria-describedby="notify-hint"
        />
        <span id="notify-hint" class="sr-only">Turns chapter notifications on or off</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByTestId('bell.md')
    const root = button.closest('.bell') as HTMLElement
    await expect(button).toHaveAttribute('data-testid', 'bell.md')
    await expect(button).toHaveAttribute('data-foo', 'bar')
    await expect(button).toHaveAttribute('id', 'notify-toggle')
    await expect(button).toHaveAttribute('aria-describedby', 'notify-hint')
    expect(root.hasAttribute('data-testid')).toBe(false)
    expect(root.hasAttribute('data-foo')).toBe(false)
    expect(root.hasAttribute('id')).toBe(false)
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(root).toHaveAttribute('data-on', 'true')
  },
}

/**
 * The text at 200 % (WCAG 1.4.4, 1.4.10): the pill grows with the root font size, the label and icon stay
 * whole inside it, nothing leaves the screen and clicking still toggles.
 */
export const LargeText: Story = {
  decorators: [largeText],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize)
    expect(rootFontSize).toBeGreaterThan(16)
    const button = canvas.getByRole('button', { name: 'Notify me' })
    const rect = button.getBoundingClientRect()
    expect(rect.height).toBeGreaterThanOrEqual(rootFontSize * 2.5)
    const label = button.querySelector('.label-off') as HTMLElement
    await expect(label).toBeVisible()
    expect(textIsWhole(label)).toBe(true)
    const icon = button.querySelector('.icon-wrap') as HTMLElement
    const iconRect = icon.getBoundingClientRect()
    expect(iconRect.width).toBeGreaterThanOrEqual(rootFontSize * 0.9)
    expect(iconRect.left).toBeGreaterThanOrEqual(rect.left - 1)
    expect(iconRect.right).toBeLessThanOrEqual(rect.right + 1)
    expect(iconRect.top).toBeGreaterThanOrEqual(rect.top - 1)
    expect(iconRect.bottom).toBeLessThanOrEqual(rect.bottom + 1)
    await expect(fitsTheScreen()).toBe(true)
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(button.closest('.bell')).toHaveAttribute('data-on', 'true')
  },
}

/**
 * Long German labels in a 320 px column: the labels wrap inside the pill instead of being cut off, the button
 * never exceeds the column, the clip stays valid and clicking toggles without overflow.
 */
export const LongLabels: Story = {
  args: {
    label: 'Benachrichtigungen',
    offLabel: 'Benachrichtige mich über jedes neue Kapitel',
    onLabel: 'Du wirst über jedes neue Kapitel benachrichtigt',
    count: 3,
  },
  render: (args) => ({
    components: { UiBellToggle },
    setup: () => ({ args }),
    template: `
      <div data-testid="frame" style="width: 320px; max-width: 100%;">
        <UiBellToggle v-bind="args" />
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvasElement.querySelector('.bell') as HTMLElement
    const button = canvas.getByRole('button', { name: /Benachrichtige mich über jedes neue Kapitel/ })
    const offLabel = button.querySelector('.label-off') as HTMLElement
    const onLabel = button.querySelector('.label-on') as HTMLElement
    await expect(fitsTheScreen()).toBe(true)
    await waitFor(() => {
      const clip = root.style.getPropertyValue('--bt-clip')
      expect(clip).toMatch(/^-?\d+(\.\d+)?px$/)
    })
    expect(button.getBoundingClientRect().width).toBeLessThanOrEqual(320)
    expect(offLabel.scrollWidth).toBeLessThanOrEqual(offLabel.clientWidth + 1)
    expect(getComputedStyle(offLabel).whiteSpace).toBe('normal')
    const lineHeight = parseFloat(getComputedStyle(offLabel).lineHeight)
    expect(offLabel.getBoundingClientRect().height).toBeGreaterThan(lineHeight)
    expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth + 1)
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(onLabel).toBeVisible())
    expect(onLabel.scrollWidth).toBeLessThanOrEqual(onLabel.clientWidth + 1)
    expect(textIsWhole(onLabel)).toBe(true)
    expect(button.getBoundingClientRect().width).toBeLessThanOrEqual(320)
    expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth + 1)
    await expect(fitsTheScreen()).toBe(true)
  },
}

export const Night: Story = { args: { pressed: true, count: 5 }, globals: { theme: 'night' } }
