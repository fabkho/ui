import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, within } from 'storybook/test'
import { fitsTheScreen } from '../../../.storybook/large-text'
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
          'The standard bottom-sheet header. `centered` (default): round close (✕) left, centred title (truncated, or visually hidden while still naming the dialog), compact primary action or grouped icon pill right, optional separate back step for wizards. `title` (Friends style): transparent header with no hairline, left 24/27 wrapping title with an optional subtitle caption beneath it, round ✕ top right (32 px solid face in a 44 px hit box), with `back`/`action`/`#actions` trailing before the ✕. Every control carries `data-no-swipe`; `#title`, `#subtitle` and `#actions` customise contents only.',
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


// ------------------------------------------------- the Friends title layout (0.20)

/**
 * `headerLayout: 'title'`: the Friends style — transparent header, no hairline, left 24/27 weight-500
 * wrapping title, subtitle as a sibling caption under the heading, round ✕ top right (32 px solid face
 * inside a 44 px hit box), grabber at the Friends offset. The heading's accessible name is the title only.
 */
export const TitleLayout: Story = {
  args: { title: 'Following', subtitle: 'Ida', headerLayout: 'title', testid: 'friendHeader' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const header = canvas.getByTestId('friendHeader.header')
    const frame = header.parentElement!
    const heading = canvas.getByRole('heading', { name: 'Following' })
    const subtitle = canvas.getByTestId('friendHeader.subtitle')
    const close = canvas.getByTestId('friendHeader.close')
    const face = close.querySelector('.round') as HTMLElement
    const grabber = header.querySelector('span[aria-hidden="true"]') as HTMLElement
    const frameBox = frame.getBoundingClientRect()
    const headingBox = heading.getBoundingClientRect()
    const closeBox = close.getBoundingClientRect()
    const headingStyle = getComputedStyle(heading)
    const closeStyle = getComputedStyle(close)
    expect(header).toHaveAttribute('data-layout', 'title')
    expect(getComputedStyle(header).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(canvasElement.querySelector('.rule')).toBeNull()
    expect(Number.parseFloat(getComputedStyle(grabber).top)).toBeCloseTo(9, 0)
    // Heading: left, 24/27, weight 500, tracking <= -0.5, wrapping anywhere. Subtitle is its sibling.
    expect(Number.parseFloat(headingStyle.fontSize)).toBe(24)
    expect(Number.parseFloat(headingStyle.lineHeight)).toBe(27)
    expect(Number.parseFloat(headingStyle.fontWeight)).toBe(500)
    expect(Number.parseFloat(headingStyle.letterSpacing)).toBeLessThanOrEqual(-0.5)
    expect(headingStyle.textAlign).toBe('start')
    expect(headingBox.left - frameBox.left).toBeLessThan(40)
    expect(subtitle.previousElementSibling).toBe(heading)
    expect(heading.textContent?.trim()).toBe('Following')
    expect(subtitle).toHaveTextContent('Ida')
    expect(Number.parseFloat(getComputedStyle(subtitle).fontSize)).toBe(13)
    // Close: 44 px hit box at the top right, 32 px solid face, no glass.
    expect(closeBox.width).toBeGreaterThanOrEqual(44)
    expect(closeBox.height).toBeGreaterThanOrEqual(44)
    expect(closeBox.top - frameBox.top).toBeGreaterThanOrEqual(16)
    expect(closeBox.top - frameBox.top).toBeLessThanOrEqual(28)
    expect(frameBox.right - closeBox.right).toBeLessThan(40)
    expect(face.getBoundingClientRect().width).toBe(32)
    expect(face.getBoundingClientRect().height).toBe(32)
    expect(getComputedStyle(face).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(closeStyle.backdropFilter || 'none').toBe('none')
    // The close control stays a keyboard target with its focus ring and no swipe.
    expect(close).toHaveAttribute('data-no-swipe')
    await userEvent.click(close)
    await expect(canvas.getByTestId('events')).toHaveTextContent('1,0,0')
  },
}

/** Trailing controls keep their places before the ✕: back and action sit to its left in the same row. */
export const TitleLayoutTrailing: Story = {
  args: { title: 'Neue Gruppe', subtitle: 'Schritt 1 von 2', action: 'Weiter', back: 'Zurück', headerLayout: 'title', testid: 'wizardHeader' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const close = canvas.getByTestId('wizardHeader.close')
    const action = canvas.getByTestId('wizardHeader.action')
    const back = canvas.getByTestId('wizardHeader.back')
    await expect(close).toBeVisible()
    await expect(action).toBeVisible()
    await expect(back).toBeVisible()
    const closeBox = close.getBoundingClientRect()
    const actionBox = action.getBoundingClientRect()
    const backBox = back.getBoundingClientRect()
    expect(closeBox.left).toBeGreaterThanOrEqual(actionBox.right - 1)
    expect(actionBox.left).toBeGreaterThanOrEqual(backBox.right - 1)
    await userEvent.click(back)
    await userEvent.click(action)
    await userEvent.click(close)
    await expect(canvas.getByTestId('events')).toHaveTextContent('1,1,1')
  },
}

/** `#actions` in the title layout: the icon pill sits before the ✕ and still wins over `action`. */
export const TitleLayoutPairedIcons: Story = {
  args: { title: 'The Left Hand of Darkness', subtitle: 'Ursula K. Le Guin', action: 'Save', headerLayout: 'title', testid: 'titleHeader' },
  render: args => ({
    components: { UiSheetHeader, UiRoundButton },
    setup: () => ({ args, closeCount: ref(0) }),
    template: `
      <main class="w-[390px] max-w-full">
        <h1 class="sr-only">Sheet header examples</h1>
        <div class="relative overflow-hidden rounded-t-sheet bg-surface-sheet shadow-sheet">
          <UiSheetHeader v-bind="args" :action="undefined" @close="closeCount++">
            <template #actions>
              <UiRoundButton icon="plus" label="Add to collection" data-testid="titleHeader.add" />
              <UiRoundButton icon="more" label="Book options" data-testid="titleHeader.options" />
            </template>
          </UiSheetHeader>
        </div>
        <output class="sr-only" data-testid="events">{{ closeCount }}</output>
      </main>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.queryByTestId('titleHeader.action')).toBeNull()
    await expect(canvas.getByRole('button', { name: 'Add to collection' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Book options' })).toBeVisible()
    const close = canvas.getByTestId('titleHeader.close')
    const options = canvas.getByTestId('titleHeader.options')
    expect(close.getBoundingClientRect().left).toBeGreaterThanOrEqual(options.getBoundingClientRect().right - 1)
    await userEvent.click(options)
    await expect(canvas.getByTestId('events')).toHaveTextContent('0')
    await userEvent.click(close)
    await expect(canvas.getByTestId('events')).toHaveTextContent('1')
  },
}

/** The title layout with `#subtitle` content: the heading's name stays the title alone. */
export const TitleLayoutSubtitleSlot: Story = {
  args: { title: 'Following', headerLayout: 'title', testid: 'slotHeader' },
  render: args => ({
    components: { UiSheetHeader },
    setup: () => ({ args }),
    template: `
      <main class="w-[390px] max-w-full">
        <h1 class="sr-only">Sheet header examples</h1>
        <div class="rounded-t-sheet bg-surface-sheet shadow-sheet">
          <UiSheetHeader v-bind="args">
            <template #subtitle><span data-testid="customSubtitle">Ida · 12 Bücher</span></template>
          </UiSheetHeader>
        </div>
      </main>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const heading = canvas.getByRole('heading', { name: 'Following' })
    await expect(heading).toHaveTextContent('Following')
    await expect(canvas.getByTestId('customSubtitle')).toHaveTextContent('Ida · 12 Bücher')
    await expect(canvas.getByTestId('slotHeader.subtitle')).toContainElement(canvas.getByTestId('customSubtitle'))
  },
}

/** Long German title + subtitle + back + action at 320 px: the title wraps, everything stays on screen. */
export const TitleLayoutLongGerman320: Story = {
  args: {
    title: 'Mitglieder, die diesem Profil folgen und deren Beiträge du sehen kannst',
    subtitle: 'Eine sehr lange Unterzeile, die den Rahmen nicht sprengen darf',
    action: 'Speichern',
    back: 'Zurück',
    headerLayout: 'title',
    testid: 'longHeader',
  },
  globals: { locale: 'de', viewport: { value: 'iphone5', isRotated: false } },
  render: args => ({
    components: { UiSheetHeader },
    setup: () => ({ args }),
    template: `
      <main class="w-full">
        <h1 class="sr-only">Sheet header examples</h1>
        <div class="w-[320px] max-w-full rounded-t-sheet bg-surface-sheet shadow-sheet" data-testid="frame">
          <UiSheetHeader v-bind="args" />
        </div>
      </main>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const frame = canvas.getByTestId('frame')
    const frameBox = frame.getBoundingClientRect()
    const heading = canvas.getByRole('heading', { name: /Mitglieder, die diesem Profil folgen/ })
    const headingBox = heading.getBoundingClientRect()
    const closeBox = canvas.getByTestId('longHeader.close').getBoundingClientRect()
    const actionBox = canvas.getByTestId('longHeader.action').getBoundingClientRect()
    const backBox = canvas.getByTestId('longHeader.back').getBoundingClientRect()
    await expect(canvas.getByTestId('longHeader.subtitle')).toBeVisible()
    expect(fitsTheScreen()).toBe(true)
    expect(headingBox.right).toBeLessThanOrEqual(frameBox.right)
    expect(closeBox.right).toBeLessThanOrEqual(frameBox.right)
    expect(actionBox.right).toBeLessThanOrEqual(frameBox.right - 44)
    expect(backBox.left).toBeGreaterThanOrEqual(frameBox.left)
    // The long title wraps instead of being clipped.
    expect(heading.scrollHeight).toBeGreaterThan(parseFloat(getComputedStyle(heading).lineHeight) * 1.5)
  },
}

/** Centered stays the default: a subtitle, when given, sits under the centred title; the close stays left. */
export const CenteredSubtitle: Story = {
  args: { title: 'Reading goal', subtitle: '12 of 24 books', testid: 'centeredHeader' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const close = canvas.getByTestId('centeredHeader.close')
    const heading = canvas.getByRole('heading', { name: 'Reading goal' })
    const subtitle = canvas.getByTestId('centeredHeader.subtitle')
    expect(close.getBoundingClientRect().left).toBeLessThan(heading.getBoundingClientRect().left)
    expect(heading.nextElementSibling).toBe(subtitle)
    await expect(subtitle).toHaveTextContent('12 of 24 books')
  },
}

/** The title layout in the night theme. */
export const TitleLayoutNight: Story = {
  args: { title: 'Following', subtitle: 'Ida', headerLayout: 'title', testid: 'nightHeader' },
  globals: { theme: 'night' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('heading', { name: 'Following' })).toBeVisible()
    await expect(canvas.getByTestId('nightHeader.close')).toBeVisible()
  },
}
