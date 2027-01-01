// Real touch and mouse input for the browser stories. Storybook's Vitest run renders in Chromium, where
// `@vitest/browser/context` gives the CDP session; a static Storybook has no touch emulation to drive
// (`touchAvailable` is false and the story's assertions about touch-action still run).
// Only called from play functions, never at module load.

/** True under Vitest's browser runner; false in a static Storybook. */
export function touchAvailable(): boolean {
  return typeof window !== 'undefined' && '__vitest_browser_runner__' in window
}

interface Cdp {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>
}

async function session(): Promise<Cdp> {
  const { cdp } = await import('@vitest/browser/context')
  return cdp()
}

/** The element's top-left in the top-level page's viewport (stories run inside Vitest's frame). */
function frameOffset(el: Element): { x: number; y: number } {
  const rect = el.getBoundingClientRect()
  let x = rect.left
  let y = rect.top
  let win: Window = window
  while (win !== win.parent) {
    const frame = win.frameElement as HTMLElement | null
    if (!frame) break
    const outer = frame.getBoundingClientRect()
    x += outer.left
    y += outer.top
    win = win.parent
  }
  return { x, y }
}

/**
 * Clicks `el` with real CDP mouse events, so pointer capture behaves as for a real mouse (synthetic
 * events cannot take a capture). Returns false when there is no browser runner to drive.
 */
export async function clickMouse(el: Element): Promise<boolean> {
  if (!touchAvailable()) return false
  const client = await session()
  const rect = el.getBoundingClientRect()
  const offset = frameOffset(el)
  const x = Math.round(offset.x + rect.width / 2)
  const y = Math.round(offset.y + rect.height / 2)
  await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await new Promise(resolve => setTimeout(resolve, 60))
  return true
}

/**
 * Swipes a finger vertically over `el` (coordinates relative to its top), with real CDP touch events:
 * a drag from `fromY` to `toY`, in `steps` moves, then lift. Native scrolling/gesture handling follows
 * the element's effective `touch-action`.
 */
export async function swipeTouch(el: Element, fromY: number, toY: number, options: { steps?: number; hold?: number } = {}): Promise<void> {
  const { steps = 12, hold = 16 } = options
  const client = await session()
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  try {
    const rect = el.getBoundingClientRect()
    const offset = frameOffset(el)
    const x = Math.round(offset.x + rect.width / 2)
    const y1 = Math.round(offset.y + fromY)
    const y2 = Math.round(offset.y + toY)
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y1, id: 1 }] })
    for (let i = 1; i <= steps; i++) {
      const y = Math.round(y1 + ((y2 - y1) * i) / steps)
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] })
      await new Promise(resolve => setTimeout(resolve, hold))
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await new Promise(resolve => setTimeout(resolve, 250))
  } finally {
    await client.send('Emulation.setTouchEmulationEnabled', { enabled: false })
  }
}

/** Writes text into a v-model textarea as the user's input event does (grow runs on the next tick). */
export function typeText(field: HTMLTextAreaElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
  setter.call(field, value)
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

/** The message on the lips of the touch tests: 14 lines, well past the composer's five-line cap. */
export const LONG_MESSAGE = Array.from({ length: 14 }, (_, i) => `Line ${i + 1} of a long message that overflows the five-line cap.`).join('\n')
