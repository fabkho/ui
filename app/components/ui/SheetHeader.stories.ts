import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, within } from 'storybook/test'
import UiSheetHeader from './SheetHeader.vue'
import UiRoundButton from './RoundButton.vue'

/**
 * The standard sheet header on its own, in a panel-shaped frame: the round close
 * always left, an optional title, and either a compact primary action or grouped
 * icon buttons in the right-hand pill. UiSheet forces it in its new header mode;
 * the stories there cover the dialog, focus and keyboard wiring.
 */
const meta = {
  title: 'Base/SheetHeader',
  component: UiSheetHeader,
  args: {
    testid: 'goalHeader',
    title: 'Reading goal',
    showTitle: true,
    compact: false,
    tone: 'surface',
    closeLabel: undefined,
    action: 'Save',
    actionDisabled: false,
    actionBusy: false,
    back: undefined,
  },
  parameters: {
    docs: {
      description: {
        component:
          'The standard bottom-sheet header: round close (✕) left, centred title (truncated, or visually hidden while still naming the dialog), compact primary action or grouped icon pill right, optional separate back step for wizards. Its frame, close control and heading are fixed; `#title` and `#actions` customise contents only.',
      },
    },
  },
  render: args => ({
    components: { UiSheetHeader },
    setup: () => ({ args, closeCount: ref(0), actionCount: ref(0), backCount: ref(0) }),
    template: `
      <main class="w-[390px] max-w-full">
        <h1 class="sr-only">Sheet header examples</h1>
        <div class="relative overflow-hidden rounded-t-sheet bg-surface-sheet shadow-sheet">
          <div class="absolute inset-0 bg-linear-to-br from-accent to-surface-raised" aria-hidden="true" />
          <div class="relative">
            <UiSheetHeader v-bind="args" @close="closeCount++" @action="actionCount++" @back="backCount++" />
          </div>
        </div>
        <output class="sr-only" data-testid="events">{{ closeCount }},{{ actionCount }},{{ backCount }}</output>
      </main>`,
  }),
} satisfies Meta<typeof UiSheetHeader>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Close' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Save' }))
    await expect(canvas.getByTestId('goalHeader.close')).toBeVisible()
    await expect(canvas.getByTestId('goalHeader.action')).toBeVisible()
    await expect(canvas.getByTestId('events')).toHaveTextContent('1,1,0')
  },
}

/** An empty or still-loading title and no action: one close, the heading still names the dialog with the localized fallback. */
export const NoTitleNoAction: Story = {
  args: { title: '', action: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('heading', { name: 'Sheet' })).toBeInTheDocument()
    await expect(canvas.queryByTestId('goalHeader.action')).toBeNull()
    await expect(canvas.getByRole('button', { name: 'Close' })).toBeVisible()
  },
}

/** `showTitle: false` hides the title visually (e.g. Book's hero has it), but the heading still names the dialog. */
export const HiddenTitleStillNames: Story = {
  args: { title: 'Reading goal', showTitle: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const heading = canvas.getByRole('heading', { name: 'Reading goal' })
    await expect(heading).toBeInTheDocument()
    await expect(heading).toHaveClass('sr-only')
  },
}

/** Save while the write is running: disabled, `aria-busy`, and the close still works. */
export const SaveBusy: Story = {
  args: { action: 'Save', actionBusy: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const save = canvas.getByRole('button', { name: 'Save' })
    await expect(save).toBeDisabled()
    await expect(save).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(canvas.getByRole('button', { name: 'Close' }))
    await expect(canvas.getByTestId('events')).toHaveTextContent('1,0,0')
  },
}

/** A single compact primary action that wraps rather than clipping when its German word is long. */
export const LongActionWraps: Story = {
  args: { title: 'Buchdetails', action: 'Zu Sammlung hinzufügen' },
  globals: { locale: 'de' },
  play: async ({ canvasElement }) => {
    const action = within(canvasElement).getByRole('button', { name: 'Zu Sammlung hinzufügen' })
    await expect(action).toBeVisible()
    await expect(action.scrollWidth).toBeLessThanOrEqual(action.clientWidth + 1)
    await expect(within(canvasElement).getByRole('button', { name: 'Schließen' })).toBeVisible()
  },
}

/** A wizard step: `back` is its own button next to ✕, not a substitute for closing; both emit their own events. */
export const WizardStep: Story = {
  args: { title: 'New group', action: 'Next', back: 'Back' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const close = canvas.getByRole('button', { name: 'Close' })
    const back = canvas.getByRole('button', { name: 'Back' })
    await expect(close).not.toBe(back)
    await userEvent.click(back)
    await userEvent.click(close)
    await expect(canvas.getByTestId('events')).toHaveTextContent('1,0,1')
    await expect(canvas.getByTestId('goalHeader.back')).toBeVisible()
  },
}

/** `#actions` holds grouped icon buttons in one glass pill and wins over `action`; there is no Save button and no empty pill. */
export const PairedIcons: Story = {
  args: { title: 'The Left Hand of Darkness', action: 'Save', tone: 'glass' },
  render: args => ({
    components: { UiSheetHeader, UiRoundButton },
    setup: () => ({ args, closeCount: ref(0) }),
    template: `
      <main class="w-[390px] max-w-full">
        <h1 class="sr-only">Sheet header examples</h1>
        <div class="relative overflow-hidden rounded-t-sheet bg-surface-sheet shadow-sheet">
          <div class="absolute inset-0 bg-linear-to-br from-accent to-surface-raised" aria-hidden="true" />
          <div class="relative">
            <UiSheetHeader v-bind="args" :action="undefined" @close="closeCount++">
              <template #actions>
                <UiRoundButton icon="plus" label="Add to collection" data-testid="goalHeader.add" />
                <UiRoundButton icon="more" label="Book options" data-testid="goalHeader.options" />
              </template>
            </UiSheetHeader>
          </div>
        </div>
        <output class="sr-only" data-testid="events">{{ closeCount }}</output>
      </main>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.queryByTestId('goalHeader.action')).toBeNull()
    await expect(canvas.getByRole('button', { name: 'Add to collection' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Book options' })).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Book options' }))
    await expect(canvas.getByTestId('goalHeader.options')).toHaveFocus()
    await expect(canvas.getByTestId('goalHeader.close')).toBeVisible()
  },
}

/** Compact chrome draws the surface and names the compact title; the same close and action nodes stay in place. */
export const Compact: Story = {
  args: { title: 'The Left Hand of Darkness', compact: true, tone: 'glass', action: 'Save' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const title = canvas.getByTestId('goalHeader.compactTitle')
    await expect(title).toBeVisible()
    await expect(title).toHaveTextContent('The Left Hand of Darkness')
    await expect(canvas.getByTestId('goalHeader.header')).toHaveAttribute('data-tone', 'surface')
    await expect(canvas.getByTestId('goalHeader.close')).toBeVisible()
    await expect(canvas.getByTestId('goalHeader.action')).toBeVisible()
  },
}

/** `#title` customises the heading's contents (a badge, a subtitle) without adding a second heading. */
export const TitleSlot: Story = {
  render: args => ({
    components: { UiSheetHeader },
    setup: () => ({ args }),
    template: `
      <main class="w-[390px] max-w-full">
        <h1 class="sr-only">Sheet header examples</h1>
        <div class="rounded-t-sheet bg-surface-sheet shadow-sheet">
          <UiSheetHeader v-bind="args" title="Reading goal">
            <template #title>
              <span>Reading goal</span>
              <span class="ml-xs text-caption text-ink-muted">2026</span>
            </template>
          </UiSheetHeader>
        </div>
      </main>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const headings = canvas.getAllByRole('heading', { name: /Reading goal/ })
    await expect(headings).toHaveLength(1)
    await expect(headings[0]).toHaveTextContent('2026')
  },
}

export const German: Story = {
  args: { title: 'Leseziel', action: 'Speichern' },
  globals: { locale: 'de' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'Schließen' })).toBeVisible()
  },
}

export const Night: Story = {
  args: { title: 'Reading goal', action: 'Save' },
  globals: { theme: 'night' },
}
