import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { ref } from 'vue'
import UiButton from './Button.vue'
import UiFeatureIntro from './FeatureIntro.vue'
import { fitsTheScreen } from '../../../.storybook/large-text'

const INTRO = {
  eyebrow: 'Good to know',
  title: 'See your reading year at a glance',
  tips: [
    { id: 'stats', title: 'Your reading stats', text: 'Pages, books and streaks, gathered on one page.', art: 'reading-stats' },
    { id: 'goal', title: 'Your daily goal', text: 'Change the number of pages any time in Settings.', art: 'reading-goal' },
    { id: 'shelf', title: 'Everything in one place', text: 'Your shelves stay right where you left them.', art: 'reading-cards' },
  ],
  dismissLabel: 'Get me there',
}

const LONG_DE = {
  eyebrow: 'Gut zu wissen',
  title: 'Deine Lesestatistik und dein Leseteil auf einen Blick',
  tips: [
    { id: 'stats', title: 'Dein Lesefortschritt', text: 'Sieh dir an, wie viele Seiten du diese Woche gelesen hast.', art: 'reading-stats' },
    { id: 'goal', title: 'Dein tägliches Ziel', text: 'Passe dein Ziel jederzeit in den Einstellungen an.', art: 'reading-goal' },
  ],
  dismissLabel: 'Bring mich hin',
  closeLabel: 'Schließen',
}

// The intro is a modal layer: while it is open the rest of the page is `inert` and focus is
// inside it. Every story therefore shows a button that opens it, and the stories are drawn in an
// iframe in the docs page (`inline: false`), so the page around them is not locked.
const meta = {
  title: 'Base/FeatureIntro',
  component: UiFeatureIntro,
  args: { open: false, intro: INTRO, testid: 'featureIntro' },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A screen-edge “Good to know” introduction: grabber, eyebrow, serif title, round close button, illustrated tip rows and one full-width primary action. Plain data in; copy, art, eligibility and seen storage stay in the app.',
      },
      story: { inline: false, iframeHeight: 600 },
    },
  },
  render: args => ({
    components: { UiFeatureIntro, UiButton },
    setup: () => ({ args, open: ref(false) }),
    template: `
      <div class="flex min-h-[560px] items-center justify-center bg-surface">
        <UiButton tone="secondary" @click="open = true">Open intro</UiButton>
        <UiFeatureIntro v-bind="args" v-model:open="open">
          <template #art="{ tip }">
            <span class="block size-full rounded-pill bg-accent-soft" :data-custom-art="tip.art" />
          </template>
        </UiFeatureIntro>
      </div>`,
  }),
} satisfies Meta<typeof UiFeatureIntro>
export default meta
type Story = StoryObj<typeof meta>

/** Same opener as the meta, with the events the intro emits shown beside it. */
const withLog = (args: Record<string, unknown>) => ({
  components: { UiFeatureIntro, UiButton },
  setup: () => ({ args, open: ref(false), events: ref<string[]>([]) }),
  template: `
    <div class="flex min-h-[560px] items-center justify-center bg-surface">
      <UiButton tone="secondary" @click="open = true">Open intro</UiButton>
      <UiFeatureIntro v-bind="args" v-model:open="open" @dismiss="events.push('dismiss')" @action="events.push('action')">
        <template #art="{ tip }">
          <span class="block size-full rounded-pill bg-accent-soft" :data-custom-art="tip.art" />
        </template>
      </UiFeatureIntro>
      <output data-testid="events">{{ events.join(',') }}</output>
    </div>`,
})

/** Opened from its button: the dialog is named by the title, and the action closes it emitting dismiss then action. */
export const Default: Story = {
  render: withLog,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Open intro' }))
    const dialog = await within(document.body).findByRole('dialog', { name: INTRO.title })
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    await expect(dialog).toHaveAttribute('data-testid', 'featureIntro')
    await expect(within(dialog).getByTestId('featureIntro.grabber')).toBeVisible()
    await expect(within(dialog).getByTestId('featureIntro.eyebrow')).toHaveTextContent(INTRO.eyebrow)
    await expect(within(dialog).getByTestId('featureIntro.title')).toHaveTextContent(INTRO.title)
    await expect(within(dialog).getAllByTestId('featureIntro.tip')).toHaveLength(INTRO.tips.length)
    await expect(within(dialog).getAllByTestId('featureIntro.tipTitle')[0]).toHaveTextContent(INTRO.tips[0]!.title)
    await expect(within(dialog).getAllByTestId('featureIntro.tipText')[0]).toHaveTextContent(INTRO.tips[0]!.text)
    const close = within(dialog).getByRole('button', { name: 'Close' })
    await expect(close).toHaveAttribute('data-testid', 'featureIntro.close')
    await expect(close).toHaveAttribute('aria-label', 'Close')
    const action = within(dialog).getByRole('button', { name: INTRO.dismissLabel })
    await expect(action).toHaveAttribute('data-testid', 'featureIntro.action')
    await userEvent.click(action)
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(canvas.getByTestId('events')).toHaveTextContent('dismiss,action'))
  },
}

/**
 * Focus and inertness: the title takes focus when it opens, the page behind is inert, the page
 * does not scroll, Escape closes it and focus returns to the button that opened it.
 */
export const FocusInertAndEscape: Story = {
  render: withLog,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const opener = canvas.getByRole('button', { name: 'Open intro' })
    await userEvent.click(opener)
    const dialog = await within(document.body).findByRole('dialog', { name: INTRO.title })
    const title = within(dialog).getByRole('heading', { name: INTRO.title })
    await waitFor(() => expect(title).toHaveFocus())
    await expect(opener.closest('[inert]'), 'the page behind the intro is out of reach').not.toBeNull()
    await expect(document.documentElement.style.overflow).toBe('hidden')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(opener).toHaveFocus())
    await waitFor(() => expect(document.documentElement.style.overflow).toBe(''))
  },
}

/** The scrim and the round close button both close it and emit dismiss. */
export const BackdropAndClose: Story = {
  render: withLog,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const opener = canvas.getByRole('button', { name: 'Open intro' })
    await userEvent.click(opener)
    await within(document.body).findByRole('dialog', { name: INTRO.title })
    await userEvent.click(within(document.body).getByTestId('featureIntro.scrim'))
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(opener).toHaveFocus())
    await userEvent.click(opener)
    const dialog = await within(document.body).findByRole('dialog', { name: INTRO.title })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(canvas.getByTestId('events')).toHaveTextContent('dismiss,dismiss'))
  },
}

/** The `#art` slot draws app artwork in the decorative circle, whose `data-art` carries the tip's art name. */
export const CustomSlots: Story = {
  render: args => ({
    components: { UiFeatureIntro, UiButton },
    setup: () => ({ args, open: ref(false) }),
    template: `
      <div class="flex min-h-[560px] items-center justify-center bg-surface">
        <UiButton tone="secondary" @click="open = true">Open intro</UiButton>
        <UiFeatureIntro v-bind="args" v-model:open="open">
          <template #art="{ tip }">
            <svg viewBox="0 0 24 24" class="size-full" data-custom-art :data-art-name="tip.art" aria-hidden="true">
              <circle cx="12" cy="12" r="8" fill="currentColor" class="text-accent" />
            </svg>
          </template>
        </UiFeatureIntro>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Open intro' }))
    const dialog = await within(document.body).findByRole('dialog', { name: INTRO.title })
    const art = within(dialog).getAllByTestId('featureIntro.art')[0]!
    await expect(art).toHaveAttribute('data-art', INTRO.tips[0]!.art)
    await expect(art).toHaveAttribute('aria-hidden', 'true')
    await expect(art.querySelector('svg[data-custom-art]')).not.toBeNull()
    await expect(within(dialog).getAllByTestId('featureIntro.tipTitle')[0]).toHaveTextContent(INTRO.tips[0]!.title)
  },
}

/** The `#tip` slot replaces the inner content of a tip row (art and text). */
export const CustomTipSlot: Story = {
  render: args => ({
    components: { UiFeatureIntro, UiButton },
    setup: () => ({ args, open: ref(false) }),
    template: `
      <div class="flex min-h-[560px] items-center justify-center bg-surface">
        <UiButton tone="secondary" @click="open = true">Open intro</UiButton>
        <UiFeatureIntro v-bind="args" v-model:open="open">
          <template #tip="{ tip, index }">
            <div class="flex flex-col gap-xxs" :data-custom-tip="index">
              <p class="text-body font-semibold text-ink">{{ index + 1 }}. {{ tip.title }}</p>
              <p class="text-caption text-ink-muted">{{ tip.text }}</p>
            </div>
          </template>
        </UiFeatureIntro>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Open intro' }))
    const dialog = await within(document.body).findByRole('dialog', { name: INTRO.title })
    await expect(within(dialog).queryByTestId('featureIntro.art')).toBeNull()
    const rows = within(dialog).getAllByTestId('featureIntro.tip')
    await expect(rows).toHaveLength(INTRO.tips.length)
    await expect(rows[0]!.querySelector('[data-custom-tip="0"]')).not.toBeNull()
    await expect(rows[0]!).toHaveTextContent(`1. ${INTRO.tips[0]!.title}`)
  },
}

/** A long German title and copy on a 320 px iPhone 5: nothing runs out of the screen and the action stays reachable. */
export const LongGerman320: Story = {
  args: { open: true, intro: LONG_DE },
  globals: { locale: 'de', viewport: { value: 'iphone5', isRotated: false } },
  render: args => ({
    components: { UiFeatureIntro },
    setup: () => ({ args, open: ref(true) }),
    template: `<UiFeatureIntro v-bind="args" v-model:open="open" />`,
  }),
  play: async () => {
    const dialog = await within(document.body).findByRole('dialog', { name: LONG_DE.title })
    await expect(fitsTheScreen()).toBe(true)
    await expect(within(dialog).getByRole('button', { name: LONG_DE.dismissLabel })).toBeVisible()
    await expect(within(dialog).getByRole('button', { name: LONG_DE.closeLabel })).toBeVisible()
  },
}

/** The dark theme, open at rest. */
export const Night: Story = {
  args: { open: true },
  globals: { theme: 'night' },
  render: args => ({
    components: { UiFeatureIntro },
    setup: () => ({ args, open: ref(true) }),
    template: `<UiFeatureIntro v-bind="args" v-model:open="open" />`,
  }),
  play: async () => {
    const dialog = await within(document.body).findByRole('dialog', { name: INTRO.title })
    await expect(dialog).toBeVisible()
  },
}

/** Reduce Motion: it opens and closes without a transition error. */
export const ReducedMotion: Story = {
  globals: { motion: 'reduce' },
  render: withLog,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const opener = canvas.getByRole('button', { name: 'Open intro' })
    await userEvent.click(opener)
    const dialog = await within(document.body).findByRole('dialog', { name: INTRO.title })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(opener).toHaveFocus())
  },
}
