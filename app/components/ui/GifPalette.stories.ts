import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import UiButton from './Button.vue'
import UiGifPalette from './GifPalette.vue'
import { brokenGifSearch, fakeGifSearch, fakeKeyboard, resetKeyboard, slowGifSearch } from '../../../.storybook/chat-fixtures'
import type { GifResult, GifSearch } from '../../utils/chat/gif'

// The palette is a modal layer: while it is open the rest of the page is `inert` and focus is inside it.
// Every story shows a button that opens it, and the docs page draws them in an iframe. The provider is a
// local fake (gradients as data URIs, no network); "broken" shows its error, "nothing" no results.
const FEEDS = [
  { key: 'trending', label: 'Trending', icon: 'trendingUp' as const },
  { key: 'booktok', label: 'BookTok', icon: 'book' as const, query: 'booktok' },
]

/** Fails the first call, then answers like the fake provider: the error's Retry then fills the grid. */
function flakyGifSearch(): GifSearch {
  const base = fakeGifSearch(0)
  let calls = 0
  return (q: string, page: number, feed: string): Promise<GifResult> =>
    calls++ === 0 ? Promise.resolve({ data: null, error: 'The GIF service did not answer.' }) : base(q, page, feed)
}

const gifs = (canvasElement: HTMLElement) => within(canvasElement.ownerDocument.body)

const render: Story['render'] = args => ({
  components: { UiGifPalette, UiButton },
  setup() {
    // `open` starts false and is set after the mount: the palette loads when `open` *changes* to true.
    const open = ref(false)
    if (args.open) onMounted(() => nextTick(() => (open.value = true)))
    const dock = ref<HTMLElement | null>(null)
    const picked = ref('')
    const onPick = (gif: { id: string }, q: string) => {
      picked.value = `${gif.id}${q ? ` (${q})` : ''}`
    }
    return { args, open, dock, picked, onPick }
  },
  template: `
    <div class="flex min-h-[640px] w-full flex-col justify-between bg-surface p-md">
      <div class="flex flex-wrap items-center gap-sm">
        <UiButton tone="secondary" data-testid="open-palette" @click="open = true">Open GIFs</UiButton>
        <p class="text-caption text-ink-muted" role="status" data-testid="picked">{{ picked ? 'Picked ' + picked : 'Nothing picked yet' }}</p>
      </div>
      <div ref="dock" class="mx-auto w-full max-w-[420px] rounded-pill bg-surface-raised p-md text-caption text-ink-muted shadow-button">Composer dock</div>
      <UiGifPalette v-bind="args" v-model:open="open" :dock="dock" @pick="onPick" />
    </div>`,
})

const meta = {
  title: 'Chat/GifPalette',
  component: UiGifPalette,
  args: {
    open: false,
    feeds: FEEDS,
    search: fakeGifSearch(),
    attribution: 'Powered by Fake GIFs',
    testid: 'chat',
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A compact GIF palette anchored above the composer dock: topic pills and the provider attribution with a close button in the top row, a three-column grid with skeletons, error/retry and load more in a scrollable results region, a hint line and a search field. Closed by the backdrop, Escape, a swipe down, the close button, picking a GIF or the system Back; it follows the soft keyboard and measures the dock it sits above.',
      },
      story: { inline: false, iframeHeight: 700 },
    },
  },
  afterEach: () => resetKeyboard(),
  render,
} satisfies Meta<typeof UiGifPalette>
export default meta
type Story = StoryObj<typeof meta>

/** Closed: a button opens the palette; the page behind stays usable. */
export const Default: Story = {}

/** Opens on the first topic: the grid fills in three columns, the attribution sits in the top row. */
export const Open: Story = {
  args: { open: true },
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBeGreaterThan(0), { timeout: 5000 })
    await expect(body.getByTestId('chat.gifAttribution')).toHaveTextContent('Powered by Fake GIFs')
    await expect(body.getByTestId('chat.gifHint')).toHaveTextContent('Tap a GIF to send')
    // The dock's measured height is handed to the placement as `--palette-dock`.
    const panel = body.getByTestId('chat.gifPicker')
    const dock = within(canvasElement).getByText('Composer dock')
    const placement = panel.parentElement!
    await waitFor(() => expect(getComputedStyle(placement).getPropertyValue('--palette-dock').trim()).toBe(`${dock.offsetHeight}px`), { timeout: 2000 })
  },
}

/** Mounted with `open` already true: it loads at once, as on a tap. */
export const OpenFromTheStart: Story = {
  args: { open: true },
  render: args => ({
    components: { UiGifPalette },
    setup: () => ({ args, open: ref(true) }),
    template: '<UiGifPalette v-bind="args" v-model:open="open" />',
  }),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(gifs(canvasElement).getAllByTestId('chat.gif').length).toBeGreaterThan(0), { timeout: 5000 })
  },
}

/** Topic pills are one radio group; choosing BookTok loads that feed, so the ids change and no search is chosen while typing. */
export const Topics: Story = {
  args: { open: true },
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBeGreaterThan(0), { timeout: 5000 })
    const radios = body.getAllByRole('radio')
    await expect(radios).toHaveLength(2)
    await expect(radios[0]).toBeChecked()
    await userEvent.click(body.getAllByTestId('chat.gifFeed')[1]!)
    await expect(radios[1]).toBeChecked()
    await expect(radios[0]).not.toBeChecked()
    await waitFor(() => expect(body.getAllByTestId('chat.gif')[0]?.getAttribute('data-gif-id')).toMatch(/^booktok-/), { timeout: 5000 })
  },
}

/** Typing waits for the debounce, clears the topic selection, and shows the search's results heading. */
export const SearchDebounce: Story = {
  args: { open: true },
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBeGreaterThan(0), { timeout: 5000 })
    const field = body.getByTestId('chat.gifSearch')
    await userEvent.type(field, 'cats')
    await expect(field).toHaveValue('cats')
    await expect(body.getAllByRole('radio')[0]).not.toBeChecked()
    await waitFor(() => expect(body.getByTestId('chat.gifHeading')).toHaveTextContent('For “cats”'), { timeout: 5000 })
    await waitFor(() => expect(body.getAllByTestId('chat.gif')[0]?.getAttribute('data-gif-id')).toMatch(/^cats-/), { timeout: 5000 })
  },
}

/** Load more appends the next page; the last page has no button. */
export const LoadMore: Story = {
  args: { open: true },
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBe(8), { timeout: 5000 })
    await userEvent.click(body.getByTestId('chat.gifMore'))
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBe(16), { timeout: 5000 })
    await waitFor(() => expect(body.queryByTestId('chat.gifMore')).toBeNull(), { timeout: 5000 })
  },
}

/** Nothing found for the words: a plain line named by the words. */
export const NoResults: Story = {
  args: { open: true },
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await userEvent.type(await body.findByTestId('chat.gifSearch'), 'nothing')
    await waitFor(() => expect(body.getByTestId('chat.gifNone')).toBeVisible(), { timeout: 5000 })
    await expect(body.getByTestId('chat.gifNone')).toHaveTextContent('No GIF for “nothing”.')
  },
}

/** The provider failed: its sentence in an alert and a retry button. */
export const ProviderError: Story = {
  args: { open: true, search: brokenGifSearch },
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getByTestId('chat.gifError')).toBeVisible(), { timeout: 5000 })
    await expect(body.getByTestId('chat.gifError')).toHaveAttribute('role', 'alert')
    await expect(body.getByTestId('chat.gifRetry')).toBeVisible()
    await expect(body.queryByTestId('chat.gifMore')).toBeNull()
  },
}

/** Retry after a failed first page asks again and fills the grid; focus stays in the results region so Escape still works. */
export const Retry: Story = {
  args: { open: true, search: flakyGifSearch() },
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getByTestId('chat.gifError')).toBeVisible(), { timeout: 5000 })
    await userEvent.click(body.getByTestId('chat.gifRetry'))
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBeGreaterThan(0), { timeout: 5000 })
    await expect(body.queryByTestId('chat.gifError')).toBeNull()
  },
}

/** The first page still loading: skeleton tiles (hidden from assistive tech) and the polite loading status. */
export const Loading: Story = {
  args: { open: true, search: slowGifSearch },
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getByTestId('chat.gifResults')).toHaveAttribute('data-status', 'loading'), { timeout: 3000 })
    await expect(body.getByTestId('chat.gifResults')).toHaveAttribute('aria-busy', 'true')
    await expect(body.getByTestId('chat.gifHeading')).toHaveTextContent('Loading GIFs')
  },
}

/** No feeds, no topic pills: the search field and the results only. */
export const WithoutFeeds: Story = {
  args: { open: true, feeds: [] },
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBeGreaterThan(0), { timeout: 5000 })
    await expect(body.queryByTestId('chat.gifFeeds')).toBeNull()
  },
}

/** The provider may prescribe the field's placeholder and an attribution with a brand element through the slot. */
export const AttributionSlot: Story = {
  args: { open: true, placeholder: 'Search the fake GIF library', attribution: undefined },
  render: args => ({
    components: { UiGifPalette, UiButton },
    setup: () => ({ args, open: ref(true) }),
    template: `
      <div class="relative min-h-[640px] w-full bg-surface">
        <UiGifPalette v-bind="args" v-model:open="open">
          <template #attribution>Powered by <strong class="brand">KLIPY</strong></template>
        </UiGifPalette>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBeGreaterThan(0), { timeout: 5000 })
    const attribution = body.getByTestId('chat.gifAttribution')
    await expect(attribution).toHaveTextContent('Powered by KLIPY')
    await expect(body.getByTestId('chat.gifSearch')).toHaveAttribute('placeholder', 'Search the fake GIF library')
    const brand = attribution.querySelector('.brand')!
    await expect(Number(getComputedStyle(brand).fontWeight)).toBeGreaterThanOrEqual(600)
  },
}

/** Accessibility wiring: dialog name, topic radiogroup, named results region, GIF button names. */
export const Accessibility: Story = {
  args: { open: true },
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBeGreaterThan(0), { timeout: 5000 })
    await expect(body.getByRole('dialog')).toHaveAccessibleName('Send a GIF')
    await expect(body.getByRole('radiogroup')).toHaveAccessibleName('GIF topics')
    await expect(body.getByTestId('chat.gifResults')).toHaveAccessibleName('For “Trending”')
    await expect(body.getByTestId('chat.gifHeading')).toHaveTextContent('For “Trending”')
    await expect(body.getAllByTestId('chat.gif')[0]).toHaveAccessibleName('Send GIF 1')
    await expect(body.getByTestId('chat.gifSearch')).toHaveAccessibleName('Search GIFs')
    await expect(body.getByTestId('chat.gifResults')).toHaveAttribute('aria-busy', 'false')
  },
}

/** Picking a GIF emits it with the search/feed query and closes the palette. */
export const PickAndClose: Story = {
  args: { open: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBeGreaterThan(0), { timeout: 5000 })
    const first = body.getAllByTestId('chat.gif')[0]!
    const id = first.getAttribute('data-gif-id')!
    await userEvent.click(first)
    await waitFor(() => expect(body.queryByTestId('chat.gifPicker')).toBeNull(), { timeout: 3000 })
    await expect(canvas.getByTestId('picked')).toHaveTextContent(`Picked ${id}`)
  },
}

/** Escape closes, the backdrop closes, the close button closes, and focus returns to the trigger. */
export const CloseSemantics: Story = {
  args: { search: fakeGifSearch(0) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = gifs(canvasElement)
    const trigger = canvas.getByTestId('open-palette')

    await userEvent.click(trigger)
    await waitFor(() => expect(body.getByTestId('chat.gifPicker')).toBeVisible(), { timeout: 3000 })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(body.queryByTestId('chat.gifPicker')).toBeNull(), { timeout: 3000 })
    await expect(trigger).toHaveFocus()

    await userEvent.click(trigger)
    await waitFor(() => expect(body.getByTestId('chat.gifPicker')).toBeVisible(), { timeout: 3000 })
    const scrim = body.getByTestId('chat.gifPicker.scrim')
    scrim.click()
    await waitFor(() => expect(body.queryByTestId('chat.gifPicker')).toBeNull(), { timeout: 3000 })

    await userEvent.click(trigger)
    await waitFor(() => expect(body.getByTestId('chat.gifPicker')).toBeVisible(), { timeout: 3000 })
    await userEvent.click(body.getByTestId('chat.gifPicker.close'))
    await waitFor(() => expect(body.queryByTestId('chat.gifPicker')).toBeNull(), { timeout: 3000 })
  },
}

/** A narrow phone (iPhone 5): the panel fits, the topic pills shrink, nothing overflows the viewport. */
export const Narrow: Story = {
  args: { open: true },
  globals: { viewport: { value: 'iphone5', isRotated: false } },
  play: async ({ canvasElement }) => {
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBeGreaterThan(0), { timeout: 5000 })
    const panel = body.getByTestId('chat.gifPicker')
    const rect = panel.getBoundingClientRect()
    await expect(rect.width).toBeLessThanOrEqual(320)
    await expect(rect.left).toBeGreaterThanOrEqual(0)
    await expect(rect.right).toBeLessThanOrEqual(321)
    for (const radio of body.getAllByRole('radio')) {
      const box = radio.getBoundingClientRect()
      await expect(box.width).toBeGreaterThanOrEqual(44)
      await expect(box.right).toBeLessThanOrEqual(321)
    }
  },
}

/** A soft keyboard up: the placement follows the keyboard's room (`--palette-room`) and reads `data-keyboard`. */
export const Keyboard: Story = {
  args: { open: true, search: fakeGifSearch(0) },
  play: async ({ canvasElement }) => {
    const keyboard = fakeKeyboard()
    const body = gifs(canvasElement)
    await waitFor(() => expect(body.getAllByTestId('chat.gif').length).toBeGreaterThan(0), { timeout: 5000 })
    keyboard.show()
    const panel = body.getByTestId('chat.gifPicker')
    const placement = panel.parentElement!
    await waitFor(() => expect(placement).toHaveAttribute('data-keyboard'), { timeout: 3000 })
    const room = getComputedStyle(placement).getPropertyValue('--palette-room').trim()
    await expect(room).toMatch(/^\d+px$/)
    await expect(Number.parseInt(room, 10)).toBeGreaterThan(0)
    keyboard.hide()
  },
}

export const German: Story = { args: { open: true }, globals: { locale: 'de' } }

export const Night: Story = { ...Open, globals: { theme: 'night' } }
