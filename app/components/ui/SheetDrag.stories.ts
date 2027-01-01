import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import UiSheet from './Sheet.vue'
import UiButton from './Button.vue'
import UiCheckList from './CheckList.vue'
import { rubberBand } from '../../utils/sheetDrag'
import { clickMouse, swipeTouch, touchAvailable } from '../../../.storybook/touch'

// Isolated opt-in drag fixture: half/full resting heights (no half-open Book state), elastic
// over-drag, pointer/touch release, model changes that keep history/focus, the window resize
// re-resolution and the unchanged legacy one-height sheet.
const meta = {
  title: 'Base/Sheet drag',
  component: UiSheet,
  args: { title: 'Book', testid: 'dragSheet', headerMode: 'fixed', detents: [0.5, 1], elastic: true },
  parameters: {
    layout: 'fullscreen',
    docs: {
      story: { inline: false, iframeHeight: 600 },
      description: {
        component:
          'Opt-in detents, projection, elastic over-drag, --sheet-progress and reduced-motion drag on UiSheet. No props keeps the legacy one-height sheet.',
      },
    },
  },
  render: args => ({
    components: { UiSheet, UiButton },
    setup: () => ({ args, open: ref(false), detent: ref<number | string>(1) }),
    template: `
      <div class="flex min-h-[560px] items-center justify-center bg-surface">
        <UiButton tone="secondary" @click="open = true">Open sheet</UiButton>
        <UiSheet v-bind="args" v-model:open="open" v-model:detent="detent">
          <p class="text-body text-ink-muted">Half and full resting heights, dragged with a pointer or a finger.</p>
        </UiSheet>
        <output data-testid="detent">{{ detent }}</output>
      </div>`,
  }),
} satisfies Meta<typeof UiSheet>
export default meta
type Story = StoryObj<typeof meta>

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

async function openSheet(canvasElement: HTMLElement, name = 'Book') {
  await userEvent.click(within(canvasElement).getByRole('button', { name: 'Open sheet' }))
  const dialog = await within(document.body).findByRole('dialog', { name })
  await waitFor(() => expect(dialog).not.toHaveAttribute('data-moving'))
  return dialog
}

function translateY(el: HTMLElement): number {
  const transform = getComputedStyle(el).transform
  if (!transform || transform === 'none') return 0
  const match = /^matrix(3d)?\((.+)\)$/.exec(transform)
  if (!match) return Number.NaN
  const values = match[2]!.split(',').map(Number)
  return match[1] ? values[13]! : values[5]!
}

function readNumber(el: HTMLElement, property: string): number {
  return Number.parseFloat(getComputedStyle(el).getPropertyValue(property))
}

function pointer(target: Element, type: 'pointerdown' | 'pointermove' | 'pointerup', y: number, pointerType: string, pointerId: number) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId,
      pointerType,
      isPrimary: true,
      clientX: 80,
      clientY: y,
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
    }),
  )
}

/** A mouse/pen drag dispatched on the panel (synthetic pointers stay out of the touch recognizer). */
async function dragPointer(target: Element, dy: number, pointerType = 'mouse', pointerId = 1, holdMs = 380) {
  const top = target.getBoundingClientRect().top
  const start = top + 170
  pointer(target, 'pointerdown', start, pointerType, pointerId)
  const steps = 6
  for (let i = 1; i <= steps; i++) {
    pointer(target, 'pointermove', start + (dy * i) / steps, pointerType, pointerId)
    await sleep(16)
  }
  await sleep(holdMs)
  pointer(target, 'pointerup', start + dy, pointerType, pointerId)
}

/** Half/full detents: mouse drag from full settles at half, then a pen drag reverses back to full. */
export const HalfAndFull: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const dialog = await openSheet(canvasElement)
    const panel = dialog
    await expect(panel).toHaveClass('has-detents')
    await expect(panel).toHaveAttribute('data-detents')
    await expect(readNumber(panel, '--sheet-progress')).toBeCloseTo(1, 2)
    expect(readNumber(panel, '--sheet-detent-height')).toBeGreaterThan(300)

    await dragPointer(panel, 220, 'mouse', 1)
    await waitFor(() => expect(canvas.getByTestId('detent')).toHaveTextContent('0.5'))
    await waitFor(() => expect(translateY(panel)).toBeGreaterThan(100))
    await waitFor(() => expect(readNumber(panel, '--sheet-progress')).toBeCloseTo(0.5, 1))

    await dragPointer(panel, -220, 'pen', 2)
    await waitFor(() => expect(canvas.getByTestId('detent')).toHaveTextContent('1'))
    await waitFor(() => expect(Math.abs(translateY(panel))).toBeLessThan(0.05))
    await waitFor(() => expect(readNumber(panel, '--sheet-progress')).toBeCloseTo(1, 2))
  },
}

/** Opening at a lower resting detent still rises from off-screen, and Close leaves from that detent. */
export const StartsAtHalf: Story = {
  render: args => ({
    components: { UiSheet, UiButton },
    setup: () => ({ args, open: ref(false), detent: ref<number | string>(0.5) }),
    template: `
      <div class="flex min-h-[560px] items-center justify-center bg-surface">
        <UiButton tone="secondary" @click="open = true">Open sheet</UiButton>
        <UiSheet v-bind="args" v-model:open="open" v-model:detent="detent">
          <p class="text-body text-ink-muted">Opens at the half detent.</p>
        </UiSheet>
        <output data-testid="detent">{{ detent }}</output>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const dialog = await openSheet(canvasElement)
    await waitFor(() => expect(canvas.getByTestId('detent')).toHaveTextContent('0.5'))
    await waitFor(() => expect(translateY(dialog)).toBeGreaterThan(100))
    await waitFor(() => expect(readNumber(dialog, '--sheet-progress')).toBeCloseTo(0.5, 1))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull())
  },
}

/** The same half/full fixture in the night theme. */
export const Night: Story = {
  ...HalfAndFull,
  globals: { theme: 'night' },
}

/** A finger (real CDP touch events) drags between the detents and settles on the half one. */
export const TouchDetents: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const dialog = await openSheet(canvasElement)
    await expect(dialog).toHaveClass('has-detents')
    if (!touchAvailable()) return
    await swipeTouch(dialog, 140, 460, { steps: 12, hold: 16 })
    await waitFor(() => expect(canvas.getByTestId('detent')).toHaveTextContent('0.5'))
    await waitFor(() => expect(translateY(dialog)).toBeGreaterThan(100))
    await waitFor(() => expect(readNumber(dialog, '--sheet-progress')).toBeCloseTo(0.5, 1))
  },
}

/**
 * Elastic over-drag: the visual pose is damped beyond the tallest and lowest detents (bounded),
 * `--sheet-progress` follows the visual pose, and release math still uses the raw displacement.
 */
export const ElasticOverDrag: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const dialog = await openSheet(canvasElement)
    const maxHeight = readNumber(dialog, '--sheet-detent-height')
    const lowestPosition = maxHeight / 2

    // Top over-drag (mouse only: an upward touch at the top belongs to the content scroll).
    const top = dialog.getBoundingClientRect().top
    pointer(dialog, 'pointerdown', top + 170, 'mouse', 3)
    pointer(dialog, 'pointermove', top + 170 - 60, 'mouse', 3)
    await waitFor(() => expect(translateY(dialog)).toBeLessThan(0))
    expect(translateY(dialog)).toBeCloseTo(-rubberBand(60), 1)
    expect(translateY(dialog)).toBeGreaterThan(-80)
    expect(readNumber(dialog, '--sheet-progress')).toBe(1)
    await sleep(380)
    pointer(dialog, 'pointerup', top + 170 - 60, 'mouse', 3)
    await waitFor(() => expect(Math.abs(translateY(dialog))).toBeLessThan(0.05))

    // Bottom over-drag: raw lowest + 48, visual damped below lowest, release settles on half.
    const beyond = 48
    const raw = lowestPosition + beyond
    pointer(dialog, 'pointerdown', top + 170, 'mouse', 4)
    pointer(dialog, 'pointermove', top + 170 + raw, 'mouse', 4)
    await waitFor(() => expect(translateY(dialog)).toBeGreaterThan(lowestPosition))
    expect(translateY(dialog)).toBeCloseTo(lowestPosition + rubberBand(beyond), 0)
    expect(translateY(dialog)).toBeLessThan(raw)
    const progress = readNumber(dialog, '--sheet-progress')
    expect(progress).toBeGreaterThan(0)
    expect(progress).toBeLessThan(1)
    expect(progress).toBeCloseTo(1 - translateY(dialog) / maxHeight, 2)
    // Hold long enough that the average pointer speed is below the 0.5 px/ms flick threshold.
    await sleep(1100)
    pointer(dialog, 'pointerup', top + 170 + raw, 'mouse', 4)
    await waitFor(() => expect(canvas.getByTestId('detent')).toHaveTextContent('0.5'))
    await waitFor(() => expect(readNumber(dialog, '--sheet-progress')).toBeCloseTo(0.5, 1))
  },
}

/** `v-model:detent` changes move the resting panel without pushing history or moving focus. */
export const DetentModel: Story = {
  render: args => ({
    components: { UiSheet, UiButton },
    setup: () => ({ args, open: ref(false), detent: ref<number | string>(1) }),
    template: `
      <div class="flex min-h-[560px] items-center justify-center bg-surface">
        <UiButton tone="secondary" @click="open = true">Open sheet</UiButton>
        <UiSheet v-bind="args" v-model:open="open" v-model:detent="detent">
          <UiButton data-testid="dragSheet.setHalf" @click="detent = 0.5">Half</UiButton>
          <UiButton class="ml-sm" data-testid="dragSheet.setFull" @click="detent = 1">Full</UiButton>
        </UiSheet>
        <output data-testid="detent">{{ detent }}</output>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const dialog = await openSheet(canvasElement)
    const half = within(dialog).getByTestId('dragSheet.setHalf')
    const full = within(dialog).getByTestId('dragSheet.setFull')
    const historyLength = history.length

    await userEvent.click(half)
    await waitFor(() => expect(canvas.getByTestId('detent')).toHaveTextContent('0.5'))
    await waitFor(() => expect(readNumber(dialog, '--sheet-progress')).toBeCloseTo(0.5, 1))
    await waitFor(() => expect(half).toHaveFocus())
    expect(history.length, 'changing detent never pushes history').toBe(historyLength)

    await userEvent.click(full)
    await waitFor(() => expect(canvas.getByTestId('detent')).toHaveTextContent('1'))
    await waitFor(() => expect(readNumber(dialog, '--sheet-progress')).toBeCloseTo(1, 2))
    await waitFor(() => expect(full).toHaveFocus())
    expect(history.length).toBe(historyLength)
  },
}

/** The base sheet without `detents`/`elastic` keeps its one-height 80 px drag dismiss. */
export const LegacyUntouched: Story = {
  args: { detents: undefined, elastic: false, action: 'Save' },
  play: async ({ canvasElement }) => {
    const dialog = await openSheet(canvasElement)
    await expect(dialog).not.toHaveClass('has-detents')
    await expect(dialog).not.toHaveAttribute('data-detents')
    expect(readNumber(dialog, '--sheet-progress')).toBeCloseTo(1, 2)
    await dragPointer(dialog, 100, 'mouse', 1)
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull())
  },
}

const CHECK_OPTIONS = [
  { id: 'ida', label: 'Ida Berg', sublabel: 'Reads with you' },
  { id: 'clara', label: 'Clara Nowak' },
]

/**
 * A UiCheckList inside a sheet: tapping the row's label text (not only its 28 px input) ticks it,
 * and dragging from blank content still moves the sheet. Covers the pointer-capture path; touch is
 * covered by the composable fixtures.
 */
export const CheckListRowTapAndBlankDrag: Story = {
  render: args => ({
    components: { UiSheet, UiButton, UiCheckList },
    setup: () => ({ args, open: ref(false), detent: ref<number | string>(1), chosen: ref<string[]>([]), options: CHECK_OPTIONS }),
    template: `
      <div class="flex min-h-[560px] items-center justify-center bg-surface">
        <UiButton tone="secondary" @click="open = true">Open sheet</UiButton>
        <UiSheet v-bind="args" v-model:open="open" v-model:detent="detent">
          <p data-testid="dragSheet.blank" class="py-md text-body text-ink-muted">Drag from here to move the sheet.</p>
          <UiCheckList v-model="chosen" label="Members" testid="sheetCheckList" :options="options" no-filter />
        </UiSheet>
        <output data-testid="detent">{{ detent }}</output>
      </div>`,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const dialog = await openSheet(canvasElement)
    const ida = within(dialog).getByRole('checkbox', { name: /Ida/ })
    const clara = within(dialog).getByRole('checkbox', { name: /Clara/ })
    await expect(ida).not.toBeChecked()
    await expect(clara).not.toBeChecked()

    // A real mouse pointerdown on the label text (a span inside the label) must not start a sheet
    // drag or capture the pointer: the click still reaches the label and toggles its checkbox.
    const clickRowText = async (text: string) => {
      const target = within(dialog).getByText(text)
      if (!(await clickMouse(target))) await userEvent.click(target)
    }
    await clickRowText('Ida Berg')
    await expect(ida).toBeChecked()
    await expect(within(dialog).getByTestId('sheetCheckList.count')).toHaveTextContent('1 selected')
    await clickRowText('Reads with you')
    await expect(ida).not.toBeChecked()
    await expect(within(dialog).getByTestId('sheetCheckList.count')).toHaveTextContent('0 selected')

    // Blank sheet content between the header and rows still drags to the half detent.
    await dragPointer(within(dialog).getByTestId('dragSheet.blank'), 220, 'mouse', 6)
    await waitFor(() => expect(canvas.getByTestId('detent')).toHaveTextContent('0.5'))
    await waitFor(() => expect(readNumber(dialog, '--sheet-progress')).toBeCloseTo(0.5, 1))
  },
}

/** The checkbox-row tap and blank drag story in the night theme. */
export const NightCheckListRowTapAndBlankDrag: Story = { ...CheckListRowTapAndBlankDrag, globals: { theme: 'night' } }

/** A change of the sheet's ceiling (as keyboard/rotation does) re-resolves the detents. */
export const ResolvesOnViewportChange: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openSheet(canvasElement)
    const before = readNumber(dialog, '--sheet-detent-height')
    expect(before).toBeGreaterThan(300)
    try {
      document.documentElement.style.setProperty('--bar-top', '220px')
      window.dispatchEvent(new Event('resize'))
      await waitFor(() => expect(readNumber(dialog, '--sheet-detent-height')).toBeLessThan(before - 100))
      await waitFor(() => expect(readNumber(dialog, '--sheet-progress')).toBeCloseTo(1, 2))
    } finally {
      document.documentElement.style.removeProperty('--bar-top')
      window.dispatchEvent(new Event('resize'))
    }
    await waitFor(() => expect(readNumber(dialog, '--sheet-detent-height')).toBeCloseTo(before, 0))
  },
}
