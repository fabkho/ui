import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { ref } from 'vue'
import UiSlideCommit from './SlideCommit.vue'
import { fitsTheScreen } from '../../../.storybook/large-text'

type PointerKind = 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel'

/** A synthetic pointer event (as the other drag stories use) so the play functions exercise the real handlers. */
function pointer(target: EventTarget, type: PointerKind, x: number, y: number, pointerId = 1) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
      clientX: x,
      clientY: y,
    }),
  )
}

/** Drags the handle from the left to the real right edge and lifts, committing. */
async function dragToEnd(canvasElement: HTMLElement, testid = 'slideCommit') {
  const track = within(canvasElement).getByTestId(`${testid}.track`)
  const rect = track.getBoundingClientRect()
  const y = rect.top + rect.height / 2
  const startX = rect.left + 24
  pointer(track, 'pointerdown', startX, y)
  // The first move calibrates the grab offset as in Vue Bits; the second reaches the end.
  pointer(window, 'pointermove', startX + 2, y)
  pointer(window, 'pointermove', rect.right, y)
  pointer(window, 'pointerup', rect.right, y)
  // Let Vue flush the phase/hold attributes the pointerup started before the play function reads them.
  await new Promise((resolve) => setTimeout(resolve, 0))
}

const meta = {
  title: 'Base/SlideCommit',
  component: UiSlideCommit,
  args: {
    label: 'Slide to confirm',
    doneLabel: 'Confirmed',
    errorLabel: 'Could not confirm',
    workingLabel: 'Working',
  },
  parameters: {
    docs: {
      description: {
        component:
          'Vue Bits’ SlideCommit: a slide-to-confirm pill whose handle drags with velocity, squash and a hover swell; `onConfirm` runs at the end, a returned promise keeps the handle in a spinner for at least 300 ms, resolves into the unfurled done state (`@done`, held for `holdMs`, 0 holds) or rejects with the red error state, shake and spring home (`@error`, reason). Keyboard: End commits, Arrow keys step 10 %, Home/Escape resets; pending/done ignore input and disabled cancels a drag. It is a real slider (`role="slider"`, aria-valuemin/max/now/text, aria-busy pending) with labels from props (`label`, `doneLabel`, `errorLabel`, `workingLabel`) for localization. Colours default to theme tokens (`--color-fill-strong` track, `--color-ink`/`--color-on-ink` handle, `--color-success`/`--color-error` with `--color-on-ink`) with YIQ contrast for hex overrides; `width` takes a number (Vue Bits, pixel-identical) or any CSS width such as `100%`, measured with a ResizeObserver so full-width reaches 100 % at the real edge. The root and track carry `data-no-swipe` for UiSheet. Reduce Motion snaps states without spring, dip or shake and breathes the spinner instead of spinning. Test ids: `<testid>`, `<testid>.track`, `<testid>.handle`, `<testid>.status`.',
      },
    },
  },
  render: (args) => ({
    components: { UiSlideCommit },
    setup: () => ({ args }),
    template: '<UiSlideCommit v-bind="args" />',
  }),
} satisfies Meta<typeof UiSlideCommit>
export default meta
type Story = StoryObj<typeof meta>

/** At rest: the handle at the left, 0 %, the label in the track and the slider attributes exposed. */
export const Idle: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('slideCommit')
    const track = canvas.getByTestId('slideCommit.track')
    const handle = canvas.getByTestId('slideCommit.handle')
    const status = canvas.getByTestId('slideCommit.status')
    const slider = canvas.getByRole('slider', { name: 'Slide to confirm' })
    await expect(root).toHaveAttribute('data-phase', 'idle')
    await expect(root).toHaveAttribute('data-no-swipe', '')
    await expect(track).toHaveAttribute('data-no-swipe', '')
    await expect(handle).toHaveAttribute('data-no-swipe', '')
    await expect(slider).toHaveAttribute('aria-valuemin', '0')
    await expect(slider).toHaveAttribute('aria-valuemax', '100')
    await expect(slider).toHaveAttribute('aria-valuenow', '0')
    await expect(slider).toHaveAttribute('aria-valuetext', 'Slide to confirm, 0%')
    expect(status.textContent).toBe('')
    const rootRect = root.getBoundingClientRect()
    expect(rootRect.width).toBeCloseTo(280, 0)
    expect(rootRect.height).toBeCloseTo(56, 0)
    expect(track.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(handle.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(getComputedStyle(track).touchAction).toBe('none')
    expect(root.style.getPropertyValue('--sc-track').trim()).toBe('var(--color-fill-strong)')
    expect(root.style.getPropertyValue('--sc-ink').trim()).toBe('var(--color-ink)')
    expect(root.style.getPropertyValue('--sc-on-ink').trim()).toBe('var(--color-on-ink)')
  },
}

/** Dragging to the end calls `onConfirm`; the mock promise shows the pending spinner and then unfurls done. */
export const DragCommit: Story = {
  render: (args) => ({
    components: { UiSlideCommit },
    setup() {
      const calls = ref(0)
      const onConfirm = () => {
        calls.value += 1
        return new Promise<void>((resolve) => setTimeout(resolve, 40))
      }
      return { args, calls, onConfirm }
    },
    template: `
      <div class="flex flex-col items-center gap-sm">
        <UiSlideCommit v-bind="args" :on-confirm="onConfirm" />
        <span data-testid="calls">{{ calls }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('slideCommit')
    const slider = canvas.getByRole('slider', { name: 'Slide to confirm' })
    await expect(root).toHaveAttribute('data-phase', 'idle')
    await dragToEnd(canvasElement)
    await expect(root).toHaveAttribute('data-phase', 'pending')
    await expect(slider).toHaveAttribute('aria-busy', 'true')
    await waitFor(() => expect(root).toHaveAttribute('data-phase', 'done'), { timeout: 1500 })
    await expect(slider).not.toHaveAttribute('aria-busy')
    await expect(canvas.getByTestId('calls')).toHaveTextContent('1')
    expect(canvas.getByTestId('slideCommit.handle').textContent).toContain('Confirmed')
  },
}

/** Pending resolve: the spinner spins, `aria-busy` and the polite announcement say working, then resolves to done. */
export const PendingResolve: Story = {
  render: (args) => ({
    components: { UiSlideCommit },
    setup() {
      let resolveConfirm: (() => void) | undefined
      const onConfirm = () => new Promise<void>((resolve) => (resolveConfirm = resolve))
      const resolveNow = () => resolveConfirm?.()
      return { args, onConfirm, resolveNow }
    },
    template: `
      <div class="flex flex-col items-center gap-sm">
        <UiSlideCommit v-bind="args" :on-confirm="onConfirm" />
        <button type="button" data-testid="resolve" @click="resolveNow">Resolve</button>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('slideCommit')
    const status = canvas.getByTestId('slideCommit.status')
    const slider = canvas.getByRole('slider', { name: 'Slide to confirm' })
    await dragToEnd(canvasElement)
    await expect(root).toHaveAttribute('data-phase', 'pending')
    await expect(slider).toHaveAttribute('aria-busy', 'true')
    await expect(status).toHaveTextContent('Working')
    const spinner = root.querySelector('.sc-spinner') as HTMLElement
    expect(getComputedStyle(spinner).animationPlayState).toBe('running')
    await userEvent.click(canvas.getByTestId('resolve'))
    await waitFor(() => expect(root).toHaveAttribute('data-phase', 'done'), { timeout: 1500 })
    await expect(status).toHaveTextContent('Confirmed')
  },
}

/** Error reject: the promise rejects into the error state, announces the error, then a retry drag commits. */
export const ErrorReject: Story = {
  render: (args) => ({
    components: { UiSlideCommit },
    setup() {
      const calls = ref(0)
      const errors = ref(0)
      const onConfirm = () => {
        calls.value += 1
        return calls.value === 1 ? Promise.reject(new Error('declined')) : Promise.resolve()
      }
      const onError = () => {
        errors.value += 1
      }
      return { args, calls, errors, onConfirm, onError }
    },
    template: `
      <div class="flex flex-col items-center gap-sm">
        <UiSlideCommit v-bind="args" :on-confirm="onConfirm" @error="onError" />
        <span data-testid="state">{{ calls }}:{{ errors }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('slideCommit')
    const status = canvas.getByTestId('slideCommit.status')
    await dragToEnd(canvasElement)
    await expect(root).toHaveAttribute('data-phase', 'pending')
    await expect(status).toHaveTextContent('Working')
    await waitFor(() => expect(root).toHaveAttribute('data-phase', 'error'), { timeout: 1500 })
    await expect(status).toHaveTextContent('Could not confirm')
    await expect(canvas.getByTestId('state')).toHaveTextContent('1:1')
    // A new drag immediately retries; the previous error is cleared.
    await dragToEnd(canvasElement)
    await waitFor(() => expect(root).toHaveAttribute('data-phase', 'done'), { timeout: 1500 })
    await expect(canvas.getByTestId('state')).toHaveTextContent('2:1')
  },
}

/** Keyboard focus and End: arrow steps move 10 %, End commits, and no second commit happens while done. */
export const KeyboardEnd: Story = {
  render: (args) => ({
    components: { UiSlideCommit },
    setup() {
      const calls = ref(0)
      const onConfirm = () => {
        calls.value += 1
        return Promise.resolve()
      }
      return { args, calls, onConfirm }
    },
    template: `
      <div class="flex flex-col items-center gap-sm">
        <UiSlideCommit v-bind="args" :on-confirm="onConfirm" />
        <span data-testid="calls">{{ calls }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('slideCommit')
    const slider = canvas.getByRole('slider', { name: 'Slide to confirm' })
    await userEvent.tab()
    await expect(slider).toHaveFocus()
    expect(getComputedStyle(slider).boxShadow).not.toBe('none')
    await userEvent.keyboard('{ArrowRight}')
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '10'))
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuetext', 'Slide to confirm, 10%'))
    await userEvent.keyboard('{End}')
    await waitFor(() => expect(root).toHaveAttribute('data-phase', 'done'), { timeout: 1500 })
    await expect(canvas.getByTestId('calls')).toHaveTextContent('1')
    await userEvent.keyboard('{End}')
    await expect(canvas.getByTestId('calls')).toHaveTextContent('1')
  },
}

/** Home and Escape reset a partial keyboard or pointer drag without committing. */
export const HomeEscape: Story = {
  render: (args) => ({
    components: { UiSlideCommit },
    setup() {
      const calls = ref(0)
      const onConfirm = () => {
        calls.value += 1
      }
      return { args, calls, onConfirm }
    },
    template: `
      <div class="flex flex-col items-center gap-sm">
        <UiSlideCommit v-bind="args" :on-confirm="onConfirm" />
        <span data-testid="calls">{{ calls }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('slideCommit')
    const track = canvas.getByTestId('slideCommit.track')
    const slider = canvas.getByRole('slider', { name: 'Slide to confirm' })
    await userEvent.tab()
    await expect(slider).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '30'))
    await userEvent.keyboard('{ArrowLeft}')
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '20'))
    await userEvent.keyboard('{Home}')
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '0'))
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '20'))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '0'))
    // A pointer drag part-way is cancelled by Escape too.
    const rect = track.getBoundingClientRect()
    const y = rect.top + rect.height / 2
    pointer(track, 'pointerdown', rect.left + 24, y)
    pointer(window, 'pointermove', rect.left + 26, y)
    pointer(window, 'pointermove', rect.left + rect.width * 0.5, y)
    await waitFor(() => expect(Number(slider.getAttribute('aria-valuenow'))).toBeGreaterThan(20))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '0'))
    pointer(window, 'pointerup', rect.left + rect.width * 0.5, y)
    await expect(root).toHaveAttribute('data-phase', 'idle')
    await expect(canvas.getByTestId('calls')).toHaveTextContent('0')
  },
}

/** Reduce Motion: pending spinner breathes instead of spinning, done/error snap with no spring or dip. */
export const ReducedMotion: Story = {
  globals: { motion: 'reduce' },
  render: (args) => ({
    components: { UiSlideCommit },
    setup() {
      let resolveConfirm: (() => void) | undefined
      const onConfirm = () => new Promise<void>((resolve) => (resolveConfirm = resolve))
      const resolveNow = () => resolveConfirm?.()
      return { args, onConfirm, resolveNow }
    },
    template: `
      <div class="flex flex-col items-center gap-sm">
        <UiSlideCommit v-bind="args" :on-confirm="onConfirm" />
        <button type="button" data-testid="resolve" @click="resolveNow">Resolve</button>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('slideCommit')
    const track = canvas.getByTestId('slideCommit.track')
    const handle = canvas.getByTestId('slideCommit.handle')
    const spinner = root.querySelector('.sc-spinner') as HTMLElement
    await waitFor(() => expect(root).toHaveAttribute('data-reduce', ''))
    await dragToEnd(canvasElement)
    await expect(root).toHaveAttribute('data-phase', 'pending')
    await waitFor(() => expect(getComputedStyle(spinner).animationName).toContain('breathe'))
    await userEvent.click(canvas.getByTestId('resolve'))
    await waitFor(() => expect(root).toHaveAttribute('data-phase', 'done'), { timeout: 1500 })
    // No landing dip or spring: the track's scale stays 1 and the done capsule is unfurled at once.
    const matrix = getComputedStyle(track).transform
    expect(matrix === 'none' || matrix === 'matrix(1, 0, 0, 1, 0, 0)').toBe(true)
    expect(handle.style.clipPath).toMatch(/^inset\(0(?:px)?(?: 0(?:px)?)* round 24px\)$/)
    const doneLabel = root.querySelector('.sc-done') as HTMLElement
    expect(getComputedStyle(doneLabel).transform === 'none' || getComputedStyle(doneLabel).transform === 'matrix(1, 0, 0, 1, 0, 0)').toBe(true)
  },
}

/** Full width at 320 px: the control fits the phone column and drags to the real right edge (100 %). */
export const FullWidth320: Story = {
  args: { width: '100%', block: true },
  globals: { viewport: { value: 'iphone5', isRotated: false } },
  render: (args) => ({
    components: { UiSlideCommit },
    setup() {
      const calls = ref(0)
      const onConfirm = () => {
        calls.value += 1
        return Promise.resolve()
      }
      return { args, calls, onConfirm }
    },
    template: `
      <div data-testid="frame" class="box-border max-w-full px-ml" style="width: 320px">
        <UiSlideCommit v-bind="args" :on-confirm="onConfirm" />
        <span data-testid="calls">{{ calls }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const frame = canvas.getByTestId('frame')
    const root = canvas.getByTestId('slideCommit')
    const track = canvas.getByTestId('slideCommit.track')
    const slider = canvas.getByRole('slider', { name: 'Slide to confirm' })
    const frameRect = frame.getBoundingClientRect()
    const rootRect = root.getBoundingClientRect()
    const trackRect = track.getBoundingClientRect()
    expect(frameRect.width).toBeLessThanOrEqual(320)
    expect(rootRect.width).toBeCloseTo(frameRect.width - 40, 0)
    expect(trackRect.right).toBeLessThanOrEqual(frameRect.right - 20 + 0.5)
    expect(trackRect.width).toBeGreaterThan(240)
    await expect(fitsTheScreen()).toBe(true)
    // Drag to the real right edge: 100 % at the rendered track's edge, not a hardcoded 280.
    const y = trackRect.top + trackRect.height / 2
    pointer(track, 'pointerdown', trackRect.left + 24, y)
    pointer(window, 'pointermove', trackRect.left + 26, y)
    pointer(window, 'pointermove', trackRect.right, y)
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '100'))
    await expect(slider).toHaveAttribute('aria-valuetext', 'Slide to confirm, 100%')
    pointer(window, 'pointerup', trackRect.right, y)
    await waitFor(() => expect(root).toHaveAttribute('data-phase', 'pending'))
    await waitFor(() => expect(root).toHaveAttribute('data-phase', 'done'), { timeout: 1500 })
    await expect(canvas.getByTestId('calls')).toHaveTextContent('1')
  },
}

/** Long German labels at 320 px: they stay inside the track and nothing runs off the screen. */
/** A width utility on the root (`class="w-full"`) overrides the default 280 px; the drag follows the rendered width. */
export const ClassWidth: Story = {
  globals: { viewport: { value: 'iphone', isRotated: false } },
  render: (args) => ({
    components: { UiSlideCommit },
    setup() {
      const calls = ref(0)
      const onConfirm = () => {
        calls.value += 1
        return Promise.resolve()
      }
      return { args, calls, onConfirm }
    },
    template: `
      <div data-testid="frame" class="box-border max-w-full px-ml" style="width: 390px">
        <UiSlideCommit v-bind="args" class="w-full" :on-confirm="onConfirm" />
        <span data-testid="calls">{{ calls }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const frame = canvas.getByTestId('frame')
    const root = canvas.getByTestId('slideCommit')
    const track = canvas.getByTestId('slideCommit.track')
    const slider = canvas.getByRole('slider', { name: 'Slide to confirm' })
    const frameRect = frame.getBoundingClientRect()
    const rootRect = root.getBoundingClientRect()
    const trackRect = track.getBoundingClientRect()
    expect(frameRect.width).toBeLessThanOrEqual(390)
    expect(rootRect.width).toBeCloseTo(frameRect.width - 40, 0)
    expect(rootRect.width).toBeGreaterThan(300)
    await expect(fitsTheScreen()).toBe(true)
    const y = trackRect.top + trackRect.height / 2
    pointer(track, 'pointerdown', trackRect.left + 24, y)
    pointer(window, 'pointermove', trackRect.left + 26, y)
    pointer(window, 'pointermove', trackRect.right, y)
    await waitFor(() => expect(slider).toHaveAttribute('aria-valuenow', '100'))
    pointer(window, 'pointerup', trackRect.right, y)
    await waitFor(() => expect(root).toHaveAttribute('data-phase', 'done'), { timeout: 1500 })
    await expect(canvas.getByTestId('calls')).toHaveTextContent('1')
  },
}

export const LongLabels: Story = {
  args: {
    label: 'Zum Abschließen nach rechts wischen',
    doneLabel: 'Abgeschlossen',
    errorLabel: 'Fehlgeschlagen – noch einmal versuchen',
    workingLabel: 'Wird gespeichert …',
    width: '100%',
    block: true,
  },
  globals: { viewport: { value: 'iphone5', isRotated: false } },
  render: (args) => ({
    components: { UiSlideCommit },
    setup() {
      const calls = ref(0)
      const onConfirm = () => {
        calls.value += 1
        return Promise.resolve()
      }
      return { args, calls, onConfirm }
    },
    template: `
      <div data-testid="frame" class="box-border max-w-full px-ml" style="width: 320px">
        <UiSlideCommit v-bind="args" :on-confirm="onConfirm" />
        <span data-testid="calls">{{ calls }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('slideCommit')
    const slider = canvas.getByRole('slider', { name: 'Zum Abschließen nach rechts wischen' })
    const label = root.querySelector('.sc-label') as HTMLElement
    const error = root.querySelector('.sc-error') as HTMLElement
    expect(fitsTheScreen()).toBe(true)
    expect(root.getBoundingClientRect().width).toBeLessThanOrEqual(320)
    const trackRect = canvas.getByTestId('slideCommit.track').getBoundingClientRect()
    for (const el of [label, error]) {
      const rect = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      expect(rect.left).toBeGreaterThanOrEqual(trackRect.left)
      expect(rect.right).toBeLessThanOrEqual(trackRect.right)
      expect(style.whiteSpace).toBe('nowrap')
      expect(style.textOverflow).toBe('ellipsis')
      expect(style.overflow).toBe('hidden')
    }
    await dragToEnd(canvasElement)
    await expect(root).toHaveAttribute('data-phase', 'pending')
    await expect(canvas.getByTestId('slideCommit.status')).toHaveTextContent('Wird gespeichert …')
    await waitFor(() => expect(root).toHaveAttribute('data-phase', 'done'), { timeout: 1500 })
    await expect(slider).toHaveAttribute('aria-label', 'Zum Abschließen nach rechts wischen')
    expect(fitsTheScreen()).toBe(true)
  },
}

/** Disabled: dimmed, out of the tab order, pointer and keyboard input ignored. */
export const Disabled: Story = {
  args: { disabled: true },
  render: (args) => ({
    components: { UiSlideCommit },
    setup() {
      const calls = ref(0)
      const onConfirm = () => {
        calls.value += 1
      }
      return { args, calls, onConfirm }
    },
    template: `
      <div class="flex flex-col items-center gap-sm">
        <UiSlideCommit v-bind="args" :on-confirm="onConfirm" />
        <span data-testid="calls">{{ calls }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('slideCommit')
    const track = canvas.getByTestId('slideCommit.track')
    const slider = canvas.getByRole('slider', { name: 'Slide to confirm' })
    await expect(root).toHaveAttribute('data-disabled', '')
    await expect(slider).toHaveAttribute('aria-disabled', 'true')
    await expect(slider).toHaveAttribute('tabindex', '-1')
    expect(parseFloat(getComputedStyle(root).opacity)).toBeCloseTo(0.55, 2)
    const rect = track.getBoundingClientRect()
    const y = rect.top + rect.height / 2
    pointer(track, 'pointerdown', rect.left + 24, y)
    pointer(window, 'pointermove', rect.left + 26, y)
    pointer(window, 'pointermove', rect.right, y)
    pointer(window, 'pointerup', rect.right, y)
    slider.focus()
    await userEvent.keyboard('{End}')
    await expect(root).toHaveAttribute('data-phase', 'idle')
    await expect(slider).toHaveAttribute('aria-valuenow', '0')
    await expect(canvas.getByTestId('calls')).toHaveTextContent('0')
  },
}

/** Class, testid, id, style and data attributes fall through to the root; the ids follow `<testid>`; the icon slot replaces the arrow. */
export const Attrs: Story = {
  args: { testid: 'finish.submit', className: 'custom-class' },
  render: (args) => ({
    components: { UiSlideCommit },
    setup: () => ({ args }),
    template: `
      <UiSlideCommit v-bind="args" id="finish-slide" data-foo="bar" style="margin-top: 4px">
        <template #icon>
          <svg data-testid="custom-icon" viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="8" /></svg>
        </template>
      </UiSlideCommit>`,
  }),
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('#finish-slide') as HTMLElement
    await expect(root).not.toBeNull()
    await expect(root).toHaveAttribute('data-testid', 'finish.submit')
    await expect(root).toHaveAttribute('data-foo', 'bar')
    await expect(root).toHaveClass('slide-commit', 'custom-class')
    expect(root.style.marginTop).toBe('4px')
    expect(root.style.getPropertyValue('--sc-track').trim()).toBe('var(--color-fill-strong)')
    const track = canvasElement.querySelector('[data-testid="finish.submit.track"]') as HTMLElement
    await expect(track).not.toBeNull()
    await expect(canvasElement.querySelector('[data-testid="finish.submit.handle"]')).not.toBeNull()
    await expect(canvasElement.querySelector('[data-testid="custom-icon"]')).toBeVisible()
  },
}

/** The night theme: the same control on the dark room, with the default token colours. */
export const Night: Story = {
  globals: { theme: 'night' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = canvas.getByTestId('slideCommit')
    const track = canvas.getByTestId('slideCommit.track')
    const handle = canvas.getByTestId('slideCommit.handle')
    const slider = canvas.getByRole('slider', { name: 'Slide to confirm' })
    await expect(slider).toBeVisible()
    expect(getComputedStyle(track).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(getComputedStyle(handle).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(getComputedStyle(handle).color).not.toBe(getComputedStyle(handle).backgroundColor)
    await dragToEnd(canvasElement)
    await waitFor(() => expect(root).toHaveAttribute('data-phase', 'done'), { timeout: 1500 })
  },
}
