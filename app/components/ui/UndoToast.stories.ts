import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import UiIcon from './Icon.vue'
import UiUndoToast from './UndoToast.vue'

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

/** The default story harness: a live toast plus counters for every event it can emit. */
const render: Story['render'] = args => ({
  components: { UiUndoToast },
  setup() {
    const open = ref(true)
    const actions = ref(0)
    const dismisses = ref(0)
    const expires = ref(0)
    return { args, open, actions, dismisses, expires }
  },
  template: `
    <div class="flex min-h-[320px] w-full flex-col items-center justify-center gap-sm bg-surface p-md">
      <UiUndoToast v-bind="args" v-model:open="open" @action="actions++" @dismiss="dismisses++" @expire="expires++" />
      <div class="flex gap-md text-caption text-ink-muted">
        <span data-testid="actions">{{ actions }}</span>
        <span data-testid="dismisses">{{ dismisses }}</span>
        <span data-testid="expires">{{ expires }}</span>
        <span data-testid="open">{{ open }}</span>
      </div>
    </div>`,
})

/** A harness with a ref to the component, to exercise the exposed timer hooks. */
const renderWithHooks: Story['render'] = args => ({
  components: { UiUndoToast },
  setup() {
    const open = ref(true)
    const toast = ref<{
      pause: () => void
      resume: () => void
      reset: () => void
      clear: () => void
      dismiss: () => void
    } | null>(null)
    const expires = ref(0)
    const pauses = () => toast.value?.pause()
    const resumes = () => toast.value?.resume()
    return { args, open, toast, expires, pauses, resumes }
  },
  template: `
    <div class="flex min-h-[320px] w-full flex-col items-center justify-center gap-sm bg-surface p-md">
      <UiUndoToast ref="toast" v-bind="args" v-model:open="open" @expire="expires++" />
      <div class="flex gap-md text-caption text-ink-muted">
        <button type="button" data-testid="pause" @click="pauses">Pause</button>
        <button type="button" data-testid="resume" @click="resumes">Resume</button>
        <span data-testid="expires">{{ expires }}</span>
        <span data-testid="open">{{ open }}</span>
      </div>
    </div>`,
})

/** A harness whose text can be replaced mid-lifetime, like a new toast replacing the old one. */
const renderWithReplacement: Story['render'] = args => ({
  components: { UiUndoToast },
  setup() {
    const open = ref(true)
    const text = ref(args.text ?? '')
    const expires = ref(0)
    const replace = () => {
      text.value = 'Moved to Finished'
    }
    return { args, open, text, expires, replace }
  },
  template: `
    <div class="flex min-h-[320px] w-full flex-col items-center justify-center gap-sm bg-surface p-md">
      <UiUndoToast v-bind="args" :text="text" v-model:open="open" @expire="expires++" />
      <div class="flex gap-md text-caption text-ink-muted">
        <button type="button" data-testid="replace" @click="replace">Replace</button>
        <span data-testid="expires">{{ expires }}</span>
      </div>
    </div>`,
})

const meta = {
  title: 'Base/UndoToast',
  component: UiUndoToast,
  args: {
    text: 'Removed from your library',
    action: 'Undo',
    actionDisabled: false,
    actionBusy: false,
    dismissible: true,
    dismissLabel: undefined,
    duration: 5000,
    paused: false,
    contentKey: undefined,
    testid: 'undoToast',
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A floating pill above the tab bar for what just happened, with an optional action and a round dismiss button: a polite status that never takes focus, opaque on the raised surface with an edge and shadow. It owns a pausable lifetime that restarts on new text, action, content key or duration; long copy wraps.',
      },
    },
  },
  render,
} satisfies Meta<typeof UiUndoToast>
export default meta
type Story = StoryObj<typeof meta>

/** Text and an Undo action: pressing Undo emits `action` without closing; the round ✕ emits `dismiss` and closes it. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('status')).toBeVisible()
    const pill = canvas.getByTestId('undoToast')
    await expect(pill).toBeVisible()
    await expect(canvas.getByTestId('undoToast.text')).toHaveTextContent('Removed from your library')
    const action = canvas.getByTestId('undoToast.action')
    await expect(action).toBeVisible()
    await expect(action).toHaveAccessibleName('Undo')
    const dismiss = canvas.getByTestId('undoToast.dismiss')
    await expect(dismiss).toHaveAccessibleName('Dismiss')
    await userEvent.click(action)
    await expect(canvas.getByTestId('actions')).toHaveTextContent('1')
    // The action is the parent's to handle: it does not close the toast by itself.
    await expect(pill).toBeVisible()
    await userEvent.click(dismiss)
    await expect(canvas.getByTestId('dismisses')).toHaveTextContent('1')
    await waitFor(() => expect(canvas.queryByTestId('undoToast')).toBeNull(), { timeout: 2000 })
  },
}

/** A plain message with no action and no dismiss button: only the words. */
export const PlainToast: Story = {
  args: { text: 'Saved to your reading list', action: undefined, dismissible: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('undoToast')).toBeVisible()
    await expect(canvas.getByTestId('undoToast.text')).toHaveTextContent('Saved to your reading list')
    await expect(canvas.queryByTestId('undoToast.action')).toBeNull()
    await expect(canvas.queryByTestId('undoToast.dismiss')).toBeNull()
    await expect(canvas.queryAllByRole('button')).toHaveLength(0)
  },
}

/** The action is running: disabled and `aria-busy`, and the lifetime holds still under the finger. */
export const ActionBusy: Story = {
  args: { actionBusy: true, duration: 500 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const action = canvas.getByTestId('undoToast.action')
    await expect(action).toBeDisabled()
    await expect(action).toHaveAttribute('aria-busy', 'true')
    await sleep(700)
    await expect(canvas.getByTestId('undoToast')).toBeVisible()
    await expect(canvas.getByTestId('expires')).toHaveTextContent('0')
  },
}

/** The action is drawn but not available yet: disabled without `aria-busy`. */
export const ActionDisabled: Story = {
  args: { actionDisabled: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const action = canvas.getByTestId('undoToast.action')
    await expect(action).toBeDisabled()
    await expect(action).not.toHaveAttribute('aria-busy')
  },
}

/** A short lifetime: it is visible at first, then expires once, closing and emitting `expire` (not `dismiss`). */
export const TimerExpires: Story = {
  args: { duration: 500 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('undoToast')).toBeVisible()
    await waitFor(() => expect(canvas.getByTestId('expires')).toHaveTextContent('1'), { timeout: 3000 })
    await waitFor(() => expect(canvas.queryByTestId('undoToast')).toBeNull(), { timeout: 2000 })
    await expect(canvas.getByTestId('dismisses')).toHaveTextContent('0')
    await expect(canvas.getByTestId('open')).toHaveTextContent('false')
  },
}

/** The exposed `pause()` freeze keeps the toast up past its duration; `resume()` finishes the remainder and expires. */
export const PauseResumeHooks: Story = {
  args: { duration: 800 },
  render: renderWithHooks,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('undoToast')).toBeVisible()
    await userEvent.click(canvas.getByTestId('pause'))
    await sleep(1000)
    await expect(canvas.getByTestId('undoToast')).toBeVisible()
    await expect(canvas.getByTestId('expires')).toHaveTextContent('0')
    await userEvent.click(canvas.getByTestId('resume'))
    await waitFor(() => expect(canvas.getByTestId('expires')).toHaveTextContent('1'), { timeout: 3000 })
    await waitFor(() => expect(canvas.queryByTestId('undoToast')).toBeNull(), { timeout: 2000 })
  },
}

/** Replacing the text restarts the full lifetime: still up after the old expiry time, gone after the new one. */
export const ReplacementResetsTimer: Story = {
  args: { duration: 1600, text: 'Removed from your library' },
  render: renderWithReplacement,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('undoToast')).toBeVisible()
    await sleep(600)
    await userEvent.click(canvas.getByTestId('replace'))
    await expect(canvas.getByTestId('undoToast.text')).toHaveTextContent('Moved to Finished')
    await sleep(700)
    await expect(canvas.getByTestId('undoToast')).toBeVisible()
    await expect(canvas.getByTestId('expires')).toHaveTextContent('0')
    await waitFor(() => expect(canvas.getByTestId('expires')).toHaveTextContent('1'), { timeout: 3000 })
    await waitFor(() => expect(canvas.queryByTestId('undoToast')).toBeNull(), { timeout: 2000 })
  },
}

/** At 320 px a long German message wraps inside the pill; the action and dismiss stay visible 44 px targets with no overflow. */
export const LongTextAt320: Story = {
  args: {
    text: 'Der Titel „Die Mitternachtsbibliothek“ wurde aus deiner Leseliste entfernt und kann jederzeit wieder hinzugefügt werden.',
    action: 'Rückgängig',
    duration: 0,
  },
  globals: { viewport: { value: 'iphone5', isRotated: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() => expect(canvas.getByTestId('undoToast')).toBeVisible())
    const pill = canvas.getByTestId('undoToast')
    const rect = pill.getBoundingClientRect()
    await expect(rect.width).toBeLessThanOrEqual(320)
    await expect(rect.left).toBeGreaterThanOrEqual(0)
    await expect(rect.right).toBeLessThanOrEqual(321)
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth)
    const text = canvas.getByTestId('undoToast.text')
    await expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth + 1)
    const style = getComputedStyle(text)
    const lineHeight = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.4
    const lines = Math.round(text.getBoundingClientRect().height / lineHeight)
    await expect(lines).toBeGreaterThan(1)
    for (const target of [canvas.getByTestId('undoToast.action'), canvas.getByTestId('undoToast.dismiss')]) {
      await expect(target).toBeVisible()
      const box = target.getBoundingClientRect()
      await expect(box.width).toBeGreaterThanOrEqual(44)
      await expect(box.height).toBeGreaterThanOrEqual(44)
      await expect(box.right).toBeLessThanOrEqual(321)
    }
  },
}

/** `#lead`, the default slot and `#action` replace the icon-free text, `text` and the action label. */
export const Slots: Story = {
  args: { text: 'Ignored fallback', action: undefined, duration: 0 },
  render: args => ({
    components: { UiUndoToast, UiIcon },
    setup() {
      const open = ref(true)
      const actions = ref(0)
      return { args, open, actions }
    },
    template: `
      <div class="flex min-h-[320px] w-full flex-col items-center justify-center gap-sm bg-surface p-md">
        <UiUndoToast v-bind="args" v-model:open="open" @action="actions++">
          <template #lead>
            <span data-testid="leadIcon" class="flex shrink-0 items-center"><UiIcon name="book" :size="16" /></span>
          </template>
          <template #default>
            <span>Linked to <strong>Men at Arms</strong></span>
          </template>
          <template #action="{ disabled, busy }">
            <span data-testid="slotAction" :data-disabled="String(disabled)" :data-busy="String(busy)">Restore</span>
          </template>
        </UiUndoToast>
        <span data-testid="actions" class="text-caption text-ink-muted">{{ actions }}</span>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('leadIcon')).toBeVisible()
    await expect(canvas.getByTestId('leadIcon').querySelector('svg')).not.toBeNull()
    await expect(canvas.getByTestId('undoToast.text')).toHaveTextContent('Linked to Men at Arms')
    await expect(canvas.queryByText('Ignored fallback')).toBeNull()
    const action = canvas.getByTestId('undoToast.action')
    await expect(action).toHaveTextContent('Restore')
    await expect(canvas.getByTestId('slotAction')).toHaveAttribute('data-disabled', 'false')
    await expect(canvas.getByTestId('slotAction')).toHaveAttribute('data-busy', 'false')
    await userEvent.click(action)
    await expect(canvas.getByTestId('actions')).toHaveTextContent('1')
  },
}

/** The dark theme, with action and dismiss. */
export const Night: Story = {
  ...Default,
  globals: { theme: 'night' },
}

/** Reduce Motion (`motion: 'reduce'`): duration 0 stays until dismissed; the ✕ still closes it. */
export const ReducedMotion: Story = {
  args: { duration: 0 },
  globals: { motion: 'reduce' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('undoToast')).toBeVisible()
    await userEvent.click(canvas.getByTestId('undoToast.dismiss'))
    await expect(canvas.getByTestId('dismisses')).toHaveTextContent('1')
    await waitFor(() => expect(canvas.queryByTestId('undoToast')).toBeNull(), { timeout: 1000 })
  },
}

/** The German sample: `ui.text.dismiss` is "Ausblenden" and the action is "Rückgängig". */
export const German: Story = {
  args: { text: 'Aus deiner Leseliste entfernt', action: 'Rückgängig' },
  globals: { locale: 'de' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('undoToast.dismiss')).toHaveAccessibleName('Ausblenden')
    await expect(canvas.getByRole('button', { name: 'Rückgängig' })).toBeVisible()
    await expect(canvas.getByTestId('undoToast.text')).toHaveTextContent('Aus deiner Leseliste entfernt')
  },
}
