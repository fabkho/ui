import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, within } from 'storybook/test'
import UiRow from './Row.vue'
import UiRowGroup from './RowGroup.vue'

const meta = {
  title: 'Base/RowGroup',
  component: UiRowGroup,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: 'Inset grouped rows on a quiet fill with a hairline edge, iOS style: the rows inside draw their own inset dividers.',
      },
    },
  },
  args: { as: 'div' },
  render: args => ({
    components: { UiRowGroup, UiRow },
    setup: () => ({ args }),
    template: `
      <UiRowGroup v-bind="args" class="max-w-(--size-menu)">
        <UiRow icon="person" label="Name" value="Ada Lovelace" />
        <UiRow icon="mail" label="Email" value="ada@example.com" />
        <UiRow icon="globe" label="Language" value="English" />
      </UiRowGroup>`,
  }),
} satisfies Meta<typeof UiRowGroup>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** `as="ul"` for rows that are list items. */
export const AsList: Story = {
  args: { as: 'ul' },
  render: args => ({
    components: { UiRowGroup, UiRow },
    setup: () => ({ args }),
    template: `
      <UiRowGroup v-bind="args" class="max-w-(--size-menu)">
        <UiRow as="li" label="Morning yoga" value="07:30" />
        <UiRow as="li" label="Breakfast" value="09:00" />
        <UiRow as="li" label="Lake walk" value="11:00" />
      </UiRowGroup>`,
  }),
}

export const SingleRow: Story = {
  render: () => ({
    components: { UiRowGroup, UiRow },
    template: '<UiRowGroup class="max-w-(--size-menu)"><UiRow label="Version" value="1.4.2" mono /></UiRowGroup>',
  }),
}

/** A label row above the group with a count at its right. */
export const WithLabel: Story = {
  args: { label: 'Appearance', count: 3 },
  render: args => ({
    components: { UiRowGroup, UiRow },
    setup: () => ({ args }),
    template: `
      <UiRowGroup v-bind="args" class="max-w-(--size-menu)">
        <UiRow icon="sun" label="Theme" value="System" />
        <UiRow icon="translate" label="Language" value="English" />
        <UiRow icon="book" label="Formats" value="All" />
      </UiRowGroup>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText('Appearance')).toHaveClass('eyebrow')
    await expect(canvas.getByText('3')).toHaveClass('eyebrow', 'shrink-0', 'tabular-nums')
  },
}

/** A label, count and caption under the group; `labelId` names the section from its label. */
export const WithNote: Story = {
  args: { label: 'Notifications', count: 2, note: 'Changes apply to this device only.', labelId: 'notifications-label' },
  render: args => ({
    components: { UiRowGroup, UiRow },
    setup: () => ({ args }),
    template: `
      <UiRowGroup v-bind="args" class="max-w-(--size-menu)">
        <UiRow icon="bell" label="Push" value="On" />
        <UiRow icon="mail" label="Email" value="Weekly" />
      </UiRowGroup>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const section = canvas.getByRole('region', { name: 'Notifications' })
    await expect(section).toHaveAttribute('aria-labelledby', 'notifications-label')
    await expect(canvas.getByText('Notifications')).toHaveAttribute('id', 'notifications-label')
    await expect(canvas.getByText('2')).toBeVisible()
    await expect(canvas.getByText('Changes apply to this device only.')).toBeVisible()
  },
}

/** `bare` drops the fill/edge wrapper for content that brings its own container. */
export const Bare: Story = {
  args: { bare: true, label: 'Recent', count: 2 },
  render: args => ({
    components: { UiRowGroup, UiRow },
    setup: () => ({ args }),
    template: `
      <UiRowGroup v-bind="args" class="max-w-(--size-menu)">
        <div class="rounded-md bg-surface-raised p-xxs edge">
          <UiRow label="Morning session" value="07:30" />
          <UiRow label="Evening session" value="18:00" />
        </div>
      </UiRowGroup>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText('Recent')).toBeVisible()
    await expect(canvas.getByText('Morning session')).toBeVisible()
    // The rows sit in the custom container, not an inset row-group wrapper.
    expect(canvasElement.querySelector('.overflow-hidden.rounded-md.bg-fill.edge-faint')).toBeNull()
  },
}

/** The `head` slot replaces the count at the end of the label row. */
export const HeadSlot: Story = {
  args: { label: 'Library', count: 99 },
  render: args => ({
    components: { UiRowGroup, UiRow },
    setup: () => ({ args }),
    template: `
      <UiRowGroup v-bind="args" class="max-w-(--size-menu)">
        <template #head><span class="eyebrow shrink-0 text-ink-muted">Updated today</span></template>
        <UiRow icon="book" label="Currently reading" value="2" />
        <UiRow icon="star" label="Want to read" value="7" />
      </UiRowGroup>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText('Updated today')).toBeVisible()
    await expect(canvas.queryByText('99')).toBeNull()
  },
}

/** Long German labels, count and note: the label still names the section. */
export const GermanLong: Story = {
  args: {
    label: 'Benachrichtigungen',
    count: 12,
    note: 'Änderungen gelten nur für dieses Gerät.',
    labelId: 'benachrichtigungen-label',
  },
  render: args => ({
    components: { UiRowGroup, UiRow },
    setup: () => ({ args }),
    template: `
      <UiRowGroup v-bind="args" class="max-w-(--size-menu)">
        <UiRow icon="bell" label="Push-Mitteilungen" value="Ein" />
        <UiRow icon="mail" label="E-Mail-Zusammenfassung" value="Wöchentlich" />
      </UiRowGroup>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('region', { name: 'Benachrichtigungen' })).toBeVisible()
    await expect(canvas.getByText('12')).toBeVisible()
    await expect(canvas.getByText('Änderungen gelten nur für dieses Gerät.')).toBeVisible()
  },
}

export const Night: Story = { globals: { theme: 'night' } }
