import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, fn, userEvent, waitFor, within } from 'storybook/test'
import UiPressLink from './PressLink.vue'
import { swipeTouch, touchAvailable } from '../../../.storybook/touch'

const START = '/library'
const BOOK = '/book/dune'
const AUTHOR = '/author/frank-herbert'
const Blank = { render: () => null }

let owner = 0
let origin: string | undefined

/** Registers the paths on the iframe's router and starts at the list, so a real navigation has somewhere to go. */
function routed() {
  const router = useRouter()
  origin ??= location.href
  const start = router.currentRoute.value
  const mine = ++owner
  for (const path of new Set([start.path, START, BOOK, AUTHOR])) {
    if (!router.resolve(path).matched.length) router.addRoute({ path, component: Blank })
  }
  void router.replace(START)
  // A newer story has taken the router over by then (it mounts before this one unmounts): leave it be.
  onBeforeUnmount(() => {
    if (mine !== owner) return
    history.replaceState(history.state, '', origin!)
  })
}

const meta = {
  title: 'Base/PressLink',
  component: UiPressLink,
  parameters: {
    docs: {
      description: {
        component:
          'A router link that starts early: it preloads the destination and emits `press` when a finger or the mouse goes down, and `navigate` just before it takes its destination. `take` is asked synchronously once per activation before the default, navigation or route preload: return true to handle it (open a sheet), so no `navigate` fires and no route is taken or preloaded. `preload` replaces the route preload on touch-down or mouse press. Modified clicks, another target or download and disabled links stay the browser\'s.',
      },
    },
  },
  args: { to: '#dune', onPress: fn(), onNavigate: fn() },
  render: args => ({
    components: { UiPressLink },
    setup() {
      routed()
      const route = useRouter().currentRoute
      return { args, route }
    },
    template: `
      <div class="flex flex-col gap-sm p-md">
        <UiPressLink v-bind="args" class="text-callout text-ink underline">Dune, by Frank Herbert</UiPressLink>
        <output data-testid="route" class="font-mono text-meta text-ink-muted">{{ route.fullPath }}</output>
      </div>`,
  }),
} satisfies Meta<typeof UiPressLink>
export default meta
type Story = StoryObj<typeof meta>

/**
 * A real anchor that starts early: `press` fires on touch-down (preload the destination, start its data), `navigate` just
 * before the link takes its destination (hand the link element to a transition). A mouse navigates on the press, a finger on the tap.
 */
export const Default: Story = {
  play: async ({ canvasElement }) => expect(within(canvasElement).getByRole('link', { name: 'Dune, by Frank Herbert' })).toHaveAttribute('href', expect.stringContaining('#dune')),
}

/** A part marked `data-press-to` goes to its own address: no `navigate`, and the link itself stays the link's. */
export const PartWithItsOwnAddress: Story = {
  render: args => ({
    components: { UiPressLink },
    setup: () => ({ args }),
    template: `
      <UiPressLink v-bind="args" class="block text-callout text-ink">
        <span class="block">Dune</span>
        <span class="block text-subhead text-ink-muted underline" data-press-to="#frank-herbert">Frank Herbert</span>
      </UiPressLink>`,
  }),
}

/** Tapping the row's author part navigates to the part's own address, without `navigate`; the hook is asked with that address. */
export const PartDefaultAddress: Story = {
  args: { to: BOOK, take: fn(() => false), preload: fn(() => true) },
  render: args => ({
    components: { UiPressLink },
    setup() {
      routed()
      const route = useRouter().currentRoute
      return { args, route }
    },
    template: `
      <div class="flex flex-col gap-sm p-md">
        <UiPressLink v-bind="args" class="block text-callout text-ink">
          <span class="block">Dune</span>
          <span class="block text-subhead text-ink-muted underline" data-press-to="/author/frank-herbert">Frank Herbert</span>
        </UiPressLink>
        <output data-testid="route" class="font-mono text-meta text-ink-muted">{{ route.fullPath }}</output>
      </div>`,
  }),
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const link = canvas.getByRole('link')
    const author = canvas.getByText('Frank Herbert')
    await waitFor(() => expect(canvas.getByTestId('route')).toHaveTextContent(START))
    await userEvent.click(author)
    expect(args.take).toHaveBeenCalledTimes(1)
    expect(args.take).toHaveBeenCalledWith(AUTHOR, link)
    expect(args.preload).toHaveBeenCalledTimes(1)
    expect(args.preload).toHaveBeenCalledWith(AUTHOR, link)
    expect(args.onPress).not.toHaveBeenCalled()
    expect(args.onNavigate).not.toHaveBeenCalled()
    await waitFor(() => expect(canvas.getByTestId('route')).toHaveTextContent(AUTHOR))
  },
}

/** A link for another tab (`target`) or a download is the browser's own: nothing is intercepted. */
export const ForeignTarget: Story = {
  args: { target: '_blank', rel: 'noopener', take: fn(() => true), preload: fn(() => true) } as object,
  play: async ({ canvasElement, args }) => {
    const link = within(canvasElement).getByRole('link')
    link.addEventListener('click', event => event.preventDefault(), { once: true })
    await userEvent.click(link)
    await expect(args.onPress).not.toHaveBeenCalled()
    await expect(args.onNavigate).not.toHaveBeenCalled()
    expect(args.take).not.toHaveBeenCalled()
    expect(args.preload).not.toHaveBeenCalled()
  },
}

/** A link that downloads a file is the browser's own too: no press, no hook, no route. */
export const Download: Story = {
  args: { to: BOOK, download: '', take: fn(() => true), preload: fn(() => true) } as object,
  play: async ({ canvasElement, args }) => {
    const link = within(canvasElement).getByRole('link')
    link.addEventListener('click', event => event.preventDefault(), { once: true })
    await userEvent.click(link)
    expect(link).toHaveAttribute('download')
    expect(args.take).not.toHaveBeenCalled()
    expect(args.preload).not.toHaveBeenCalled()
    expect(args.onPress).not.toHaveBeenCalled()
    expect(args.onNavigate).not.toHaveBeenCalled()
  },
}

export const Night: Story = { globals: { theme: 'night' } }

/** With the keyboard: Tab lands on the link and Enter follows it (a click, so no touch-down: `navigate` once, `press` never). */
export const KeyboardPattern: Story = {
  play: async ({ canvasElement, args }) => {
    const link = within(canvasElement).getByRole('link')
    await userEvent.tab()
    await expect(link).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(args.onNavigate).toHaveBeenCalledTimes(1)
    await expect(args.onPress).not.toHaveBeenCalled()
  },
}

/** Enter with a handled link is one `take` activation: the click's default is stopped, nothing navigates and no `navigate` fires. */
export const HandledKeyboard: Story = {
  args: { to: BOOK, take: fn(() => true), preload: fn(() => true) },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const link = canvas.getByRole('link')
    const prevented: boolean[] = []
    link.addEventListener('click', event => prevented.push(event.defaultPrevented))
    await waitFor(() => expect(canvas.getByTestId('route')).toHaveTextContent(START))
    await userEvent.tab()
    await expect(link).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(prevented).toEqual([true])
    expect(args.take).toHaveBeenCalledTimes(1)
    expect(args.take).toHaveBeenCalledWith(BOOK, link)
    expect(args.preload).not.toHaveBeenCalled()
    expect(args.onPress).not.toHaveBeenCalled()
    expect(args.onNavigate).not.toHaveBeenCalled()
    expect(canvas.getByTestId('route')).toHaveTextContent(START)
  },
}

/** A mouse press navigates at once, on the touch-down, and its click does not navigate a second time. */
export const MousePress: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('link'))
    await expect(args.onPress).toHaveBeenCalledTimes(1)
    await expect(args.onNavigate).toHaveBeenCalledTimes(1)
  },
}

/**
 * A handled mouse press asks `take` once before anything else: the default is stopped on the click, `press` still tells the
 * caller to prefetch, no route preload or `navigate` runs and the route stays where it was.
 */
export const HandledMousePress: Story = {
  args: { to: BOOK, take: fn(() => true), preload: fn(() => true) },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const link = canvas.getByRole('link')
    const prevented: boolean[] = []
    link.addEventListener('click', event => prevented.push(event.defaultPrevented))
    await waitFor(() => expect(canvas.getByTestId('route')).toHaveTextContent(START))
    await userEvent.click(link)
    expect(prevented).toEqual([true])
    expect(args.take).toHaveBeenCalledTimes(1)
    expect(args.take).toHaveBeenCalledWith(BOOK, link)
    expect(args.preload).not.toHaveBeenCalled()
    expect(args.onPress).toHaveBeenCalledTimes(1)
    expect(args.onNavigate).not.toHaveBeenCalled()
    expect(canvas.getByTestId('route')).toHaveTextContent(START)
  },
}

/**
 * On a touch-down the preload hook is asked (a touch may still become a scroll), `take` is not: the earlier scroll does
 * nothing, and only the tap's click takes the activation once.
 */
export const HandledTouchDownThenTap: Story = {
  args: { to: BOOK, take: fn(() => true), preload: fn(() => true) },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const link = canvas.getByRole('link')
    await waitFor(() => expect(canvas.getByTestId('route')).toHaveTextContent(START))
    link.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'touch' }))
    expect(args.take).not.toHaveBeenCalled()
    expect(args.preload).toHaveBeenCalledTimes(1)
    expect(args.preload).toHaveBeenCalledWith(BOOK, link)
    expect(args.onPress).toHaveBeenCalledTimes(1)
    expect(args.onNavigate).not.toHaveBeenCalled()
    expect(canvas.getByTestId('route')).toHaveTextContent(START)
    const tap = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    link.dispatchEvent(tap)
    expect(tap.defaultPrevented).toBe(true)
    expect(args.take).toHaveBeenCalledTimes(1)
    expect(args.take).toHaveBeenCalledWith(BOOK, link)
    expect(args.onNavigate).not.toHaveBeenCalled()
    expect(canvas.getByTestId('route')).toHaveTextContent(START)
  },
}

/**
 * A drag over the link scrolls the page instead of tapping it: the touch-down asks the preload hook and emits `press`,
 * but `take` and navigation wait for a tap's click (which a scroll cancels).
 */
export const TouchScroll: Story = {
  args: { to: BOOK, take: fn(() => true), preload: fn(() => true) },
  render: args => ({
    components: { UiPressLink },
    setup() {
      routed()
      const route = useRouter().currentRoute
      return { args, route }
    },
    template: `
      <div class="flex flex-col gap-sm p-md">
        <div data-testid="scroll" style="height: 160px; overflow-y: auto; border: 1px solid">
          <div style="height: 600px">
            <UiPressLink v-bind="args" data-testid="link" style="display: block; padding: 40px 16px" class="text-callout text-ink underline">Dune, by Frank Herbert</UiPressLink>
          </div>
        </div>
        <output data-testid="route" class="font-mono text-meta text-ink-muted">{{ route.fullPath }}</output>
      </div>`,
  }),
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const scroll = canvas.getByTestId('scroll')
    await waitFor(() => expect(canvas.getByTestId('route')).toHaveTextContent(START))
    if (touchAvailable()) {
      await swipeTouch(scroll, 90, 10)
      await waitFor(() => expect(scroll.scrollTop).toBeGreaterThan(0))
      expect(args.take).not.toHaveBeenCalled()
      expect(args.onNavigate).not.toHaveBeenCalled()
      expect(canvas.getByTestId('route')).toHaveTextContent(START)
      scroll.scrollTop = 0
    }
    const link = canvas.getByTestId('link')
    link.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'touch' }))
    expect(args.take).not.toHaveBeenCalled()
    const tap = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    link.dispatchEvent(tap)
    expect(tap.defaultPrevented).toBe(true)
    expect(args.take).toHaveBeenCalledTimes(1)
    expect(args.onNavigate).not.toHaveBeenCalled()
    expect(canvas.getByTestId('route')).toHaveTextContent(START)
  },
}

/** A normal path: `take` returns false, `preload` declines, so `press` and `navigate` fire and the router takes the route. */
export const DefaultPathNavigates: Story = {
  args: { to: BOOK, take: fn(() => false), preload: fn(() => false) },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const link = canvas.getByRole('link')
    const prevented: boolean[] = []
    link.addEventListener('click', event => prevented.push(event.defaultPrevented))
    await waitFor(() => expect(canvas.getByTestId('route')).toHaveTextContent(START))
    await userEvent.click(link)
    expect(prevented).toEqual([true])
    expect(args.take).toHaveBeenCalledTimes(1)
    expect(args.take).toHaveBeenCalledWith(BOOK, link)
    expect(args.preload).toHaveBeenCalledTimes(1)
    expect(args.preload).toHaveBeenCalledWith(BOOK, link)
    expect(args.onPress).toHaveBeenCalledTimes(1)
    expect(args.onNavigate).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(canvas.getByTestId('route')).toHaveTextContent(BOOK))
  },
}

/** Modified clicks (another tab or window) and middle clicks are the browser's: no hook, no `press`, no `navigate`. */
export const ModifiedClicks: Story = {
  args: { to: BOOK, take: fn(() => true), preload: fn(() => true) },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const link = canvas.getByRole('link')
    const prevented: boolean[] = []
    link.addEventListener('click', (event) => {
      prevented.push(event.defaultPrevented)
      event.preventDefault()
    })
    await waitFor(() => expect(canvas.getByTestId('route')).toHaveTextContent(START))
    for (const modifier of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const) {
      link.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse', [modifier]: true }))
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, [modifier]: true }))
    }
    for (const button of [1, 2]) {
      link.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button, pointerType: 'mouse' }))
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button }))
    }
    expect(prevented).toEqual([false, false, false, false, false, false])
    expect(args.take).not.toHaveBeenCalled()
    expect(args.preload).not.toHaveBeenCalled()
    expect(args.onPress).not.toHaveBeenCalled()
    expect(args.onNavigate).not.toHaveBeenCalled()
    expect(canvas.getByTestId('route')).toHaveTextContent(START)
  },
}

/** A disabled link stays focusable and named, but does nothing: no hook, no `press`, no route, and its default is stopped. */
export const Disabled: Story = {
  args: { to: BOOK, 'aria-disabled': 'true', take: fn(() => true), preload: fn(() => true) } as object,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const link = canvas.getByRole('link')
    const prevented: boolean[] = []
    link.addEventListener('click', event => prevented.push(event.defaultPrevented))
    await waitFor(() => expect(canvas.getByTestId('route')).toHaveTextContent(START))
    await expect(link).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(link)
    expect(prevented).toEqual([true])
    expect(args.take).not.toHaveBeenCalled()
    expect(args.preload).not.toHaveBeenCalled()
    expect(args.onPress).not.toHaveBeenCalled()
    expect(args.onNavigate).not.toHaveBeenCalled()
    expect(canvas.getByTestId('route')).toHaveTextContent(START)
  },
}

/** The focus ring of a keyboard user, forced on with the pseudo-states addon. */
export const FocusVisible: Story = { parameters: { pseudo: { focusVisible: ['a'] } } }
