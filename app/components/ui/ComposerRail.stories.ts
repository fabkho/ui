import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, fn, userEvent, waitFor, within } from 'storybook/test'
import UiComposer from './Composer.vue'
import UiComposerChip from './ComposerChip.vue'
import UiComposerRail from './ComposerRail.vue'

// The rail floats above the capsule: the stories sit it on a busy backdrop so the fills show.
const render: Story['render'] = args => ({
  components: { UiComposerRail, UiComposer },
  setup() {
    const spoiler = ref(args.spoiler ?? false)
    const text = ref('')
    return { args, spoiler, text }
  },
  template: `
    <div class="w-[min(100vw-2rem,420px)] rounded-md bg-linear-to-br from-accent-soft to-surface-raised px-md pt-lg pb-md">
      <UiComposerRail v-bind="args" v-model:spoiler="spoiler" @photo="args.onPhoto" @gif="args.onGif" />
      <UiComposer v-model="text" :gifs="false" :photo-accept="undefined" :voice-max-ms="undefined" testid="storyComposer" />
    </div>`,
})

const meta = {
  title: 'Chat/ComposerRail',
  component: UiComposerRail,
  args: {
    gifOpen: false,
    spoiler: false,
    showPhoto: true,
    showGif: true,
    showSpoiler: true,
    photoDisabled: false,
    gifDisabled: false,
    spoilerDisabled: false,
    testid: 'chat',
    onPhoto: fn(),
    onGif: fn(),
    'onUpdate:spoiler': fn(),
  },
  parameters: {
    docs: {
      description: {
        component:
          'The composer rail: one fixed 34 px row above the capsule, with the app\'s reference or label chips leading (`lead` slot), the Photo (icon-only picture glyph, named by `photoLabel`), GIF and Spoiler chips following, and app chips after them (`tools` slot). A slotted `<UiComposerChip class="tool">` gets the same rail chip fill, hairline ring, 44 px target, centered medium words and active states as the built-in tools; other slotted chips are left alone. It scrolls sideways with a trailing fade when the chips exceed the row, and enter/leave/move chips animate through one TransitionGroup.',
      },
    },
  },
  render,
} satisfies Meta<typeof UiComposerRail>
export default meta
type Story = StoryObj<typeof meta>

/** The standard tools: Photo, GIF (with `aria-haspopup="dialog"` and `aria-expanded`) and Spoiler. */
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const rail = canvas.getByTestId('chat.rail')
    await expect(rail).toHaveAttribute('role', 'group')
    await expect(rail).toHaveAttribute('tabindex', '0')
    const photo = canvas.getByTestId('chat.rail.photo')
    const gif = canvas.getByTestId('chat.rail.gif')
    const spoiler = canvas.getByTestId('chat.rail.spoiler')
    await expect(photo).toHaveAccessibleName('Add a photo')
    // Icon-only: the picture glyph, no visible words.
    await expect(photo.querySelector('svg')).not.toBeNull()
    await expect(photo).toHaveTextContent('')
    await expect(gif).toHaveAccessibleName('Find and send a GIF')
    await expect(gif).toHaveAttribute('aria-haspopup', 'dialog')
    await expect(gif).toHaveAttribute('aria-expanded', 'false')
    await expect(spoiler).toHaveAccessibleName('Mark this as a spoiler')
    await expect(spoiler).toHaveAttribute('aria-pressed', 'false')
    await expect(canvas.getByTestId('chat.rail.status')).toBeInTheDocument()
    await userEvent.click(photo)
    await userEvent.click(gif)
    await expect(args.onPhoto).toHaveBeenCalledTimes(1)
    await expect(args.onGif).toHaveBeenCalledTimes(1)
  },
}

/** The GIF chip open state: `aria-expanded` true and a chevron. */
export const GifOpen: Story = {
  args: { gifOpen: true },
  play: async ({ canvasElement }) => {
    const gif = within(canvasElement).getByTestId('chat.rail.gif')
    await expect(gif).toHaveAttribute('aria-expanded', 'true')
    await expect(gif.querySelector('svg')).not.toBeNull()
  },
}

/** The Spoiler chip toggles the per-draft flag (`aria-pressed`). */
export const SpoilerToggle: Story = {
  play: async ({ canvasElement }) => {
    const spoiler = within(canvasElement).getByTestId('chat.rail.spoiler')
    await expect(spoiler).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(spoiler)
    await expect(spoiler).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(spoiler)
    await expect(spoiler).toHaveAttribute('aria-pressed', 'false')
  },
}

/** App chips before and after the tools, with stable keys (`lead` and `tools` slots) and an announcement. */
export const Slots: Story = {
  render: args => ({
    components: { UiComposerRail, UiComposer, UiComposerChip },
    setup: () => ({ args, spoiler: ref(false), text: ref('') }),
    template: `
      <div class="w-[min(100vw-2rem,420px)] rounded-md bg-linear-to-br from-accent-soft to-surface-raised px-md pt-lg pb-md">
        <UiComposerRail v-bind="args" v-model:spoiler="spoiler">
          <template #lead>
            <span v-for="chip in ['S. 120', 'S. 5']" :key="chip" class="inline-flex h-[34px] items-center rounded-pill bg-fill px-sm text-caption text-ink-muted">{{ chip }}</span>
          </template>
          <template #tools>
            <UiComposerChip key="tool-share" testid="share">Share number</UiComposerChip>
          </template>
          <template #announce>Recognised: page 120, page 5</template>
        </UiComposerRail>
        <UiComposer v-model="text" :gifs="false" :photo-accept="undefined" :voice-max-ms="undefined" testid="storyComposer" />
      </div>`,
  }),
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText('S. 120')).toBeVisible()
    await expect(canvas.getByText('S. 5')).toBeVisible()
    await expect(canvas.getByTestId('chat.rail.status')).toHaveTextContent('Recognised: page 120, page 5')
    // The app chip follows the standard tools, in the same row.
    const buttons = canvas.getAllByRole('button').filter(button => button.closest('[data-testid="chat.rail"]'))
    await expect(buttons.at(-1)).toHaveTextContent('Share number')
    await expect(args.onGif).not.toHaveBeenCalled()
  },
}

/** A chip added and removed through the lead slot keeps one stable identity and leaves the 34 px row steady. */
export const EnterLeave: Story = {
  render: args => ({
    components: { UiComposerRail, UiComposer },
    template: `
      <div class="w-[min(100vw-2rem,420px)] rounded-md bg-linear-to-br from-accent-soft to-surface-raised px-md pt-lg pb-md">
        <button type="button" data-testid="add-ref" class="mb-sm text-caption text-accent-ink" @click="refs = [...refs, 'S. ' + (refs.length + 1)]">Add reference</button>
        <button type="button" data-testid="remove-ref" class="mb-sm ml-sm text-caption text-accent-ink" @click="refs = []">Clear</button>
        <UiComposerRail v-bind="args" v-model:spoiler="spoiler">
          <template #lead>
            <span v-for="chip in refs" :key="chip" class="inline-flex h-[34px] items-center rounded-pill bg-fill px-sm text-caption text-ink-muted">{{ chip }}</span>
          </template>
        </UiComposerRail>
        <UiComposer v-model="text" :gifs="false" :photo-accept="undefined" :voice-max-ms="undefined" testid="storyComposer" />
      </div>`,
    setup() {
      const spoiler = ref(false)
      const refs = ref<string[]>([])
      const text = ref('')
      return { args, spoiler, refs, text }
    },
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const rail = canvas.getByTestId('chat.rail')
    await expect(rail).toBeVisible()
    const frame = rail.parentElement!
    const photo = canvas.getByTestId('chat.rail.photo')
    const photoTop = Math.round(photo.getBoundingClientRect().top)
    await expect(Math.round(frame.getBoundingClientRect().height)).toBe(34)
    await userEvent.click(canvas.getByTestId('add-ref'))
    const first = canvas.getByText('S. 1')
    // Slotted chips pick up the rail's enter classes and transition too (shared, unscoped rules).
    await expect(first.className).toContain('rail-chip-enter-active')
    await expect(getComputedStyle(first).transitionProperty).toMatch(/opacity/)
    await waitFor(() => expect(first).toBeVisible(), { timeout: 2000 })
    await userEvent.click(canvas.getByTestId('add-ref'))
    await waitFor(() => expect(canvas.getByText('S. 2')).toBeVisible(), { timeout: 2000 })
    // The 34 px row never grows with the chips: the tools stay on the same line, shifted sideways only.
    await expect(Math.round(frame.getBoundingClientRect().height)).toBe(34)
    await expect(Math.round(photo.getBoundingClientRect().top)).toBe(photoTop)
    await userEvent.click(canvas.getByTestId('remove-ref'))
    await waitFor(() => expect(canvas.queryByText('S. 1')).toBeNull(), { timeout: 2000 })
    await expect(rail).toBeVisible()
    await expect(Math.round(frame.getBoundingClientRect().height)).toBe(34)
  },
}

/** On overflow the rail scrolls sideways with the trailing fade; it stays one 34 px row and stays keyboard-focusable. */
export const Overflow: Story = {
  args: { testid: 'overflow' },
  render: args => ({
    components: { UiComposerRail, UiComposer },
    setup: () => ({ args, spoiler: ref(false), text: ref('') }),
    template: `
      <div class="w-[240px] rounded-md bg-linear-to-br from-accent-soft to-surface-raised p-md">
        <UiComposerRail v-bind="args" v-model:spoiler="spoiler">
          <template #lead>
            <span v-for="n in 7" :key="n" class="inline-flex h-[34px] shrink-0 items-center rounded-pill bg-fill px-sm text-caption text-ink-muted">Page {{ n }}</span>
          </template>
        </UiComposerRail>
        <UiComposer v-model="text" :gifs="false" :photo-accept="undefined" :voice-max-ms="undefined" testid="storyComposer" />
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const rail = await canvas.findByTestId('overflow.rail')
    await waitFor(() => expect(rail.className).toContain('is-overflowing'), { timeout: 2000 })
    await expect(rail.scrollWidth).toBeGreaterThan(rail.clientWidth)
    const frame = rail.parentElement!
    await expect(Math.round(frame.getBoundingClientRect().height)).toBe(34)
    await expect(rail).toHaveAttribute('tabindex', '0')
    rail.focus()
    await expect(rail).toHaveFocus()
  },
}

/** Disabled tools stay in the row, are announced disabled and do nothing when pressed. */
export const Disabled: Story = {
  args: { photoDisabled: true, gifDisabled: true, spoilerDisabled: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const photo = canvas.getByTestId('chat.rail.photo')
    const gif = canvas.getByTestId('chat.rail.gif')
    const spoiler = canvas.getByTestId('chat.rail.spoiler')
    for (const chip of [photo, gif, spoiler]) await expect(chip).toBeDisabled()
    await userEvent.click(photo, { pointerEventsCheck: 0 })
    await userEvent.click(gif, { pointerEventsCheck: 0 })
    await userEvent.click(spoiler, { pointerEventsCheck: 0 })
    await expect(args.onPhoto).not.toHaveBeenCalled()
    await expect(args.onGif).not.toHaveBeenCalled()
    await expect(spoiler).toHaveAttribute('aria-pressed', 'false')
  },
}

/** Hidden standard tools leave their places empty; the row still holds whatever slots remain. */
export const WithoutPhoto: Story = {
  args: { showPhoto: false, showSpoiler: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.queryByTestId('chat.rail.photo')).toBeNull()
    await expect(canvas.getByTestId('chat.rail.gif')).toBeVisible()
    await expect(canvas.queryByTestId('chat.rail.spoiler')).toBeNull()
  },
}

/** The app may rename the tools and the group (or set `ui.text.composerRail`). */
export const CustomWords: Story = {
  // `photoText` is still accepted (no breaking API) but the Photo chip is icon-only and renders no words.
  args: { photoText: 'Picture', photoLabel: 'Take a picture', gifText: 'Animated', gifLabel: 'Find an animated GIF', spoilerText: 'Hide', spoilerLabel: 'Hide this note', label: 'Note tools' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('chat.rail')).toHaveAccessibleName('Note tools')
    await expect(canvas.getByTestId('chat.rail.photo')).toHaveAccessibleName('Take a picture')
    await expect(canvas.getByTestId('chat.rail.photo')).toHaveTextContent('')
    await expect(canvas.getByTestId('chat.rail.gif')).toHaveAccessibleName('Find an animated GIF')
  },
}

/** A slotted `<UiComposerChip class="tool">` gets the rail's tool chip look; one without `.tool` stays a plain chip. */
export const SlottedTools: Story = {
  render: args => ({
    components: { UiComposerRail, UiComposer, UiComposerChip },
    setup: () => ({ args, spoiler: ref(false), text: ref('') }),
    template: `
      <div class="w-[min(100vw-2rem,420px)] rounded-md bg-linear-to-br from-accent-soft to-surface-raised px-md pt-lg pb-md">
        <UiComposerRail v-bind="args" v-model:spoiler="spoiler">
          <template #lead>
            <UiComposerChip key="share" class="tool" data-testid="shareTool">Share number</UiComposerChip>
            <UiComposerChip key="plain" data-testid="plainChip">S. 12</UiComposerChip>
          </template>
        </UiComposerRail>
        <UiComposer v-model="text" :gifs="false" :photo-accept="undefined" :voice-max-ms="undefined" testid="storyComposer" />
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const builtin = getComputedStyle(canvas.getByTestId('chat.rail.gif'))
    const tool = getComputedStyle(canvas.getByTestId('shareTool'))
    const plain = getComputedStyle(canvas.getByTestId('plainChip'))
    // Same fill, hairline ring, 44 px floor, centered words and medium weight as the built-in GIF chip.
    await expect(tool.backgroundColor).toBe(builtin.backgroundColor)
    await expect(tool.boxShadow).toBe(builtin.boxShadow)
    await expect(tool.minWidth).toBe(builtin.minWidth)
    await expect(tool.justifyContent).toBe('center')
    await expect(tool.fontWeight).toBe(builtin.fontWeight)
    await expect(tool.transitionProperty).toContain('background-color')
    await expect(tool.transitionProperty).toContain('transform')
    // The plain slotted chip keeps the base glass chip: no rail fill/ring and no rail background transition.
    await expect(plain.backgroundColor).not.toBe(builtin.backgroundColor)
    await expect(plain.boxShadow).not.toBe(builtin.boxShadow)
    await expect(plain.transitionProperty).not.toContain('background-color')
  },
}

/** German sample of `ui.text.composerRail`. */
export const German: Story = { globals: { locale: 'de' } }

export const Night: Story = { globals: { theme: 'night' } }
