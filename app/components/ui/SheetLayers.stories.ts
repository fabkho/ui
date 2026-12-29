import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import UiSheet from './Sheet.vue'
import UiConfirm from './Confirm.vue'
import UiButton from './Button.vue'

// Layer lifecycle stories: nested order/Escape ownership, a busy confirm refusing while keeping the
// layer stack, a slow controlled exit that keeps inert and scroll lock until afterLeave, and an unmount
// mid-leave that releases everything. Each story starts closed and opens from a page button.
const meta = {
  title: 'Base/Sheet layers',
  component: UiSheet,
  parameters: {
    layout: 'fullscreen',
    docs: {
      story: { inline: false, iframeHeight: 600 },
      description: {
        component:
          'How sheets and dialogs stack: child scrims sit above the parent panel, Escape belongs to the top live layer only, the logical close does not wait for a slow visual exit, and afterLeave or unmount releases inert, scroll lock and focus.',
      },
    },
  },
} satisfies Meta<typeof UiSheet>
export default meta
type Story = StoryObj<typeof meta>

/**
 * Parent → child: the child scrim and panel sit above the parent panel, the parent is `inert` while the
 * child is open, Escape closes only the child (focus returns to the child's opener inside the parent) and
 * a second Escape closes the parent and restores the page and focus.
 */
export const NestedTopEscape: Story = {
  render: () => ({
    components: { UiSheet, UiButton },
    setup: () => ({ parentOpen: ref(false), childOpen: ref(false) }),
    template: `
      <div class="flex min-h-[560px] items-center justify-center bg-surface">
        <UiButton tone="secondary" @click="parentOpen = true">Open parent</UiButton>
        <UiSheet v-model:open="parentOpen" title="Parent sheet" testid="parentSheet" headerMode="fixed" action="Save">
          <p>Parent body</p>
          <UiButton data-testid="parent.openChild" @click="childOpen = true">Open child</UiButton>
        </UiSheet>
        <UiSheet v-model:open="childOpen" title="Child sheet" testid="childSheet" headerMode="fixed">
          <p>Child body</p>
        </UiSheet>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const opening = canvas.getByRole('button', { name: 'Open parent' })
    await userEvent.click(opening)
    const parent = await within(document.body).findByRole('dialog', { name: 'Parent sheet' })
    await waitFor(() => expect(parent).toHaveFocus())
    expect(getComputedStyle(document.querySelector('[data-testid="parentSheet.scrim"]')!).zIndex).toBe('40')
    expect(getComputedStyle(parent).zIndex).toBe('50')
    expect(opening.closest('[inert]')).not.toBeNull()
    expect(document.documentElement.style.overflow).toBe('hidden')

    const openChild = within(parent).getByRole('button', { name: 'Open child' })
    await userEvent.click(openChild)
    const child = await within(document.body).findByRole('dialog', { name: 'Child sheet' })
    await waitFor(() => expect(child).toHaveFocus())
    expect(getComputedStyle(document.querySelector('[data-testid="childSheet.scrim"]')!).zIndex).toBe('60')
    expect(getComputedStyle(child).zIndex).toBe('70')
    expect(parent.closest('[inert]'), 'the parent sheet is inert under the child').not.toBeNull()

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(within(document.body).queryByRole('dialog', { name: 'Child sheet' })).toBeNull())
    await waitFor(() => expect(openChild).toHaveFocus())
    expect(parent.closest('[inert]'), 'the parent is active again').toBeNull()
    expect(within(document.body).getByRole('dialog', { name: 'Parent sheet' })).toBeVisible()

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(within(document.body).queryByRole('dialog', { name: 'Parent sheet' })).toBeNull())
    await waitFor(() => expect(opening).toHaveFocus())
    expect(opening.closest('[inert]')).toBeNull()
    expect(document.documentElement.style.overflow).not.toBe('hidden')
  },
}

/**
 * A busy Confirm over a sheet refuses Escape (keeps the dialog and the sheet below), then closes once the
 * action is done, giving focus back to its opener in the sheet; the sheet then closes as usual.
 */
export const BusyConfirmRefusesEscape: Story = {
  render: () => ({
    components: { UiSheet, UiConfirm, UiButton },
    setup: () => ({ sheetOpen: ref(false), confirmOpen: ref(false), busy: ref(true) }),
    template: `
      <div class="flex min-h-[560px] items-center justify-center bg-surface">
        <UiButton tone="secondary" @click="sheetOpen = true">Open sheet</UiButton>
        <UiSheet v-model:open="sheetOpen" title="Parent sheet" testid="busySheet" headerMode="fixed">
          <p>Parent body</p>
          <UiButton data-testid="busySheet.remove" @click="confirmOpen = true">Remove</UiButton>
        </UiSheet>
        <UiConfirm
          v-model:open="confirmOpen"
          title="Remove this book?"
          text="This cannot be undone."
          action="Remove book"
          testid="busyConfirm"
          :busy="busy"
        >
          <UiButton data-testid="busyConfirm.clearBusy" tone="quiet" @click="busy = false">Finish work</UiButton>
        </UiConfirm>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const opening = canvas.getByRole('button', { name: 'Open sheet' })
    await userEvent.click(opening)
    const sheet = await within(document.body).findByRole('dialog', { name: 'Parent sheet' })
    const remove = within(sheet).getByRole('button', { name: 'Remove' })
    await userEvent.click(remove)
    const confirm = await within(document.body).findByRole('alertdialog', { name: /Remove this book/ })
    await waitFor(() => expect(confirm).toHaveFocus())

    await userEvent.keyboard('{Escape}')
    expect(within(document.body).getByRole('alertdialog', { name: /Remove this book/ })).toBeVisible()
    expect(confirm).toHaveFocus()
    expect(sheet.closest('[inert]'), 'the sheet stays covered under the busy confirm').not.toBeNull()

    await userEvent.click(within(confirm).getByTestId('busyConfirm.clearBusy'))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(within(document.body).queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(remove).toHaveFocus())
    expect(sheet.closest('[inert]')).toBeNull()

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(within(document.body).queryByRole('dialog', { name: 'Parent sheet' })).toBeNull())
    await waitFor(() => expect(opening).toHaveFocus())
    expect(opening.closest('[inert]')).toBeNull()
    expect(document.documentElement.style.overflow).not.toBe('hidden')
  },
}

/**
 * A controlled slow leave: `open` turns false at once (logical close) while the panel remains mounted
 * with the page still `inert` and the scroll locked until the leave hook calls `done`; focus returns only
 * after the layer is released, and `afterLeave` fires once.
 */
export const SlowLeaveRetainsLock: Story = {
  render: () => ({
    components: { UiSheet, UiButton },
    setup: () => {
      const open = ref(false)
      const left = ref(0)
      let finishLeave: (() => void) | null = null
      const leave = ({ done }: { done: () => void }) => {
        finishLeave = done
      }
      const finish = () => {
        const done = finishLeave
        finishLeave = null
        done?.()
      }
      return { open, left, leave, finish }
    },
    template: `
      <div class="flex min-h-[560px] items-center justify-center bg-surface">
        <UiButton tone="secondary" @click="open = true">Open sheet</UiButton>
        <UiSheet v-model:open="open" title="Slow sheet" testid="slowSheet" headerMode="fixed" :leave="leave" @afterLeave="left++">
          <p>Slow body</p>
          <button data-testid="slowSheet.finishLeave" @click="finish">Finish leave</button>
        </UiSheet>
        <output data-testid="slowSheet.left">{{ left }}</output>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const opening = canvas.getByRole('button', { name: 'Open sheet' })
    await userEvent.click(opening)
    const sheet = await within(document.body).findByRole('dialog', { name: 'Slow sheet' })
    await waitFor(() => expect(sheet).toHaveFocus())

    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }))
    // Visually still there, still guarded, even though `open` is false now.
    expect(within(document.body).getByRole('dialog', { name: 'Slow sheet' })).toBeVisible()
    expect(opening.closest('[inert]')).not.toBeNull()
    expect(document.documentElement.style.overflow).toBe('hidden')
    expect(sheet.contains(document.activeElement), 'focus trap stays inside the leaving sheet').toBe(true)

    await userEvent.click(within(sheet).getByTestId('slowSheet.finishLeave'))
    await waitFor(() => expect(within(document.body).queryByRole('dialog', { name: 'Slow sheet' })).toBeNull())
    await waitFor(() => expect(opening).toHaveFocus())
    expect(opening.closest('[inert]')).toBeNull()
    expect(document.documentElement.style.overflow).not.toBe('hidden')
    expect(within(canvasElement).getByTestId('slowSheet.left')).toHaveTextContent('1')
  },
}

/**
 * Unmounting a layer mid-leave releases its inert, scroll lock and focus (and emits `afterLeave` once, per
 * the sheet contract) just as an ordinary leave does, leaving no stranded layer.
 */
export const UnmountMidLeaveReleases: Story = {
  render: () => ({
    components: { UiSheet, UiButton },
    setup: () => {
      const open = ref(false)
      const mounted = ref(true)
      const left = ref(0)
      let finishLeave: (() => void) | null = null
      const leave = ({ done }: { done: () => void }) => {
        finishLeave = done
      }
      const unmount = () => {
        mounted.value = false
      }
      return { open, mounted, left, leave, unmount }
    },
    template: `
      <div class="flex min-h-[560px] items-center justify-center bg-surface">
        <UiButton tone="secondary" @click="open = true">Open sheet</UiButton>
        <UiSheet v-if="mounted" v-model:open="open" title="Unmount sheet" testid="unmountSheet" headerMode="fixed" :leave="leave" @afterLeave="left++">
          <p>Unmount body</p>
          <button data-testid="unmountSheet.unmount" @click="unmount">Unmount</button>
        </UiSheet>
        <output data-testid="unmountSheet.left">{{ left }}</output>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const opening = canvas.getByRole('button', { name: 'Open sheet' })
    await userEvent.click(opening)
    const sheet = await within(document.body).findByRole('dialog', { name: 'Unmount sheet' })
    await waitFor(() => expect(sheet).toHaveFocus())
    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }))
    expect(within(document.body).getByRole('dialog', { name: 'Unmount sheet' })).toBeVisible()
    expect(opening.closest('[inert]')).not.toBeNull()

    await userEvent.click(within(sheet).getByTestId('unmountSheet.unmount'))
    await waitFor(() => expect(within(document.body).queryByRole('dialog', { name: 'Unmount sheet' })).toBeNull())
    await waitFor(() => expect(opening).toHaveFocus())
    expect(opening.closest('[inert]')).toBeNull()
    expect(document.documentElement.style.overflow).not.toBe('hidden')
    await waitFor(() => expect(within(canvasElement).getByTestId('unmountSheet.left')).toHaveTextContent('1'))
  },
}
