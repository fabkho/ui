import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, fireEvent, within } from 'storybook/test'
import { ref } from 'vue'
import UiIcon from './Icon.vue'
import UiRow from './Row.vue'
import UiRowGroup from './RowGroup.vue'

const meta = {
  title: 'Base/Row',
  component: UiRow,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'One row in a RowGroup: an optional icon (or `lead` slot), the label, the value or a placeholder on the right, and an optional chevron; a plain div, a button, or a link (in-app with `to`, or out of the app with `as="a"`).',
      },
    },
  },
  args: { label: 'Language', value: 'English', chevron: false, mono: false, tone: 'default', as: 'div' },
  render: args => ({
    components: { UiRow, UiRowGroup },
    setup: () => ({ args }),
    template: '<UiRowGroup class="max-w-(--size-menu)"><UiRow v-bind="args" /></UiRowGroup>',
  }),
} satisfies Meta<typeof UiRow>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const WithIcon: Story = { args: { icon: 'globe' } }
export const WithChevron: Story = { args: { icon: 'globe', chevron: true } }

/** No value yet: the placeholder in the quiet colour. */
export const Placeholder: Story = { args: { label: 'Nickname', value: undefined, placeholder: 'Not set' } }

/** `mono` sets the value in tabular figures at the caption size. */
export const Mono: Story = { args: { label: 'Booking number', value: 'BR-2025-04182', mono: true, icon: 'ticket' } }

export const Danger: Story = { args: { label: 'Delete account', value: undefined, icon: 'trash', tone: 'danger', as: 'button', 'data-testid': 'delete' } as object }

/** `as="button"` makes the whole row tappable; it then needs a `data-testid`. */
export const AsButton: Story = { args: { as: 'button', chevron: true, icon: 'globe', 'data-testid': 'language' } as object }

/** `as="a"` is a link out of the app: `href`, `target` and `rel` fall through. */
export const AsLink: Story = {
  args: { as: 'a', label: 'House rules', value: undefined, icon: 'doc', chevron: true, href: '#rules', 'data-testid': 'rules' } as object,
}

/** Long values truncate rather than wrap; the label keeps its width. */
export const LongValue: Story = {
  args: { label: 'Address', value: 'Hauptstraße 123, Gartenhaus im Hinterhof, 80331 München, Deutschland' },
}

/** The `lead` slot stands in for the icon (a face, a mark of the app's own); `trailing` sits after the value. */
export const Slots: Story = {
  render: () => ({
    components: { UiRow, UiRowGroup, UiIcon },
    template: `
      <UiRowGroup class="max-w-(--size-menu)">
        <UiRow label="Ada Lovelace" value="Host">
          <template #lead><span class="flex size-(--size-button-sm) items-center justify-center rounded-pill bg-fill-strong text-caption">AL</span></template>
          <template #trailing><UiIcon name="star" :size="15" class="text-accent-ink" /></template>
        </UiRow>
      </UiRowGroup>`,
  }),
}

/** A second line under the label (`sub` or the `sub` slot) in figures at the meta size; long sub text truncates. */
export const SubLine: Story = {
  args: { label: 'Lake walk', sub: 'Guided walk along the lake · 90 min', icon: 'calendar', value: '11:00' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText('Lake walk')).toHaveClass('block', 'text-body')
    await expect(canvas.getByText('Guided walk along the lake · 90 min')).toHaveClass('block', 'truncate', 'figures', 'text-meta', 'text-ink-faint')
    await expect(canvas.getByText('11:00')).toBeVisible()
    expect(canvasElement.querySelector('.ui-row > .min-w-0.flex-1')).not.toBeNull()
  },
}

/** The `sub` slot draws the second line instead of the `sub` prop. */
export const SubLineSlot: Story = {
  args: { label: 'Dinner', sub: 'Not shown', icon: 'calendar', value: '19:30' },
  render: args => ({
    components: { UiRow, UiRowGroup },
    setup: () => ({ args }),
    template: `
      <UiRowGroup class="max-w-(--size-menu)">
        <UiRow v-bind="args">
          <template #sub><span class="text-ink-muted">By the lake</span></template>
        </UiRow>
      </UiRowGroup>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText('By the lake')).toBeVisible()
    await expect(canvas.queryByText('Not shown')).toBeNull()
  },
}

/** Long German title, sub line and value: the sub line truncates while the title stays readable. */
export const SubLineGermanLong: Story = {
  args: {
    label: 'Geführte Wanderung am Seeufer',
    sub: 'Mit Picknickpause und Bootsfahrt über den See · 150 Minuten',
    icon: 'calendar',
    value: '11:00',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText('Geführte Wanderung am Seeufer')).toBeVisible()
    const sub = canvas.getByText('Mit Picknickpause und Bootsfahrt über den See · 150 Minuten')
    await expect(sub).toBeVisible()
    expect(sub.scrollWidth).toBeGreaterThan(sub.clientWidth)
  },
}

/** `disabled` dims the row and makes it inert: a disabled button takes no click and no hover. */
export const Disabled: Story = {
  args: { label: 'Notifications', value: 'On', icon: 'bell', as: 'button', disabled: true, 'data-testid': 'notifications' } as object,
  render: args => ({
    components: { UiRow, UiRowGroup },
    setup() {
      const clicks = ref(0)
      return { args, clicks }
    },
    template: `
      <UiRowGroup class="max-w-(--size-menu)">
        <UiRow v-bind="args" @click="clicks++" />
      </UiRowGroup>
      <p class="mt-sm text-caption" data-testid="clicks">{{ clicks }}</p>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = canvas.getByTestId('notifications')
    await expect(row).toBeDisabled()
    await expect(row).toHaveAttribute('aria-disabled', 'true')
    await expect(row).toHaveClass('pointer-events-none', 'opacity-60')
    await expect(row).not.toHaveClass('not-disabled:hover:bg-fill')
    fireEvent.click(row)
    await expect(canvas.getByTestId('clicks')).toHaveTextContent('0')
  },
}

/** A disabled link (an `a`, or a `to` NuxtLink) stays named to assistive tech (`aria-disabled`) but takes no click, tab stop or navigation. */
export const DisabledLink: Story = {
  render: () => ({
    components: { UiRow, UiRowGroup },
    template: `
      <UiRowGroup class="max-w-(--size-menu)">
        <UiRow as="a" href="#after" label="House rules" sub="External link" icon="doc" chevron disabled data-testid="rules" />
        <UiRow :to="{ path: '/', hash: '#after' }" label="Settings" icon="gear" chevron disabled data-testid="settings-link" />
      </UiRowGroup>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const rules = canvas.getByTestId('rules')
    const settings = canvas.getByTestId('settings-link')
    const before = window.location.href
    for (const link of [rules, settings]) {
      await expect(link).toHaveAttribute('aria-disabled', 'true')
      await expect(link).toHaveAttribute('tabindex', '-1')
      await expect(link).toHaveClass('pointer-events-none', 'opacity-60')
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
      link.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
    }
    await new Promise(resolve => setTimeout(resolve, 20))
    await expect(window.location.href).toBe(before)
  },
}

export const Night: Story = { globals: { theme: 'night' }, args: { icon: 'globe', chevron: true } }
