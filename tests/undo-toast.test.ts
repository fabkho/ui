import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8')
const TOAST = read('app/components/ui/UndoToast.vue')
const STORY = read('app/components/ui/UndoToast.stories.ts')

/**
 * UiUndoToast's source contract (static scan; the timer is unit-tested in
 * tests/toast-timer.test.ts and the rendered behaviour in its stories):
 * the public API, the fixed raised pill above the tab bar, the status
 * wrapper outside the Transition, and token-only motion with Reduce Motion.
 */
describe('UiUndoToast', () => {
  it('exposes the documented model, props, defaults, emits, slots and hooks', () => {
    expect(TOAST).toContain("defineModel<boolean>('open', { default: true })")
    for (const prop of ['text?: string', 'action?: string', 'actionDisabled?: boolean', 'actionBusy?: boolean', 'dismissible?: boolean', 'dismissLabel?: string', 'duration?: number', 'paused?: boolean', 'contentKey?: string | number', 'testid?: string']) {
      expect(TOAST, prop).toContain(prop)
    }
    for (const entry of [
      'text: undefined',
      'action: undefined',
      'actionDisabled: false',
      'actionBusy: false',
      'dismissible: true',
      'dismissLabel: undefined',
      'duration: 5000',
      'paused: false',
      'contentKey: undefined',
      "testid: 'undoToast'",
    ]) {
      expect(TOAST, entry).toContain(entry)
    }
    expect(TOAST).toContain('action: []')
    expect(TOAST).toContain('dismiss: []')
    expect(TOAST).toContain('expire: []')
    expect(TOAST).toContain('default?: () => unknown')
    expect(TOAST).toContain('lead?: () => unknown')
    expect(TOAST).toContain('action?: (props: { disabled: boolean; busy: boolean }) => unknown')
    expect(TOAST).toContain('defineExpose({ pause, resume, reset, clear, dismiss })')
  })

  it('imports its base siblings explicitly and reads the dismiss word from ui.text', () => {
    expect(TOAST).toContain("import UiIcon from './Icon.vue'")
    expect(TOAST).toContain("import { useUiText } from '../../composables/useUiText'")
    expect(TOAST).toContain("import { createToastTimer, type ToastTimer } from '../../utils/toastTimer'")
    expect(TOAST).toContain('uiText.value.dismiss')
    expect(TOAST).toContain(':aria-label="dismissText"')
    expect(TOAST).toContain(':title="dismissText"')
  })

  it('keeps the status wrapper mounted outside the Transition around the open pill', () => {
    const template = TOAST.slice(TOAST.indexOf('<template>'))
    const status = template.indexOf('role="status"')
    const transition = template.indexOf('<Transition name="undo-toast">')
    const pill = template.indexOf('v-if="open"')
    expect(status).toBeGreaterThanOrEqual(0)
    expect(status).toBeLessThan(transition)
    expect(transition).toBeLessThan(pill)
    expect(template).toContain(
      'class="undo-toast-place pointer-events-none fixed inset-x-ms z-30 mx-auto flex max-w-(--size-max-content) justify-center"',
    )
    expect(template).toContain(
      'class="pointer-events-auto flex w-auto max-w-full min-h-(--size-touch) items-center gap-sm rounded-pill bg-surface-raised py-xs pr-xs pl-md text-subhead text-ink shadow-raised edge"',
    )
    expect(TOAST).toContain('bottom: calc(var(--float-bottom) + var(--size-tab-bar) + var(--spacing-sm) - var(--viewport-pan, 0px));')
    expect(TOAST).toContain('.undo-toast-place {')
  })

  it('renders slots, action and dismiss with the documented test ids and states', () => {
    expect(TOAST).toContain('<slot name="lead" />')
    expect(TOAST).toContain('<slot>{{ text }}</slot>')
    expect(TOAST).toContain('<slot name="action" :disabled="actionOff" :busy="actionBusy">{{ action }}</slot>')
    expect(TOAST).toContain(':data-testid="testid"')
    expect(TOAST).toContain(':data-testid="`${testid}.text`"')
    expect(TOAST).toContain(':data-testid="`${testid}.action`"')
    expect(TOAST).toContain(':data-testid="`${testid}.dismiss`"')
    expect(TOAST).toContain(':disabled="actionDisabled || actionBusy"')
    expect(TOAST).toContain(':aria-busy="actionBusy || undefined"')
    expect(TOAST).toContain('name="close"')
    expect(TOAST).toContain(':size="16"')
    expect(TOAST).toContain('wrap-anywhere')
    expect(TOAST).not.toContain('truncate')
  })

  it('uses token-only enter/leave motion, Reduce Motion, and no hand-rolled curves', () => {
    expect(TOAST).toContain('opacity var(--duration-standard) var(--ease-standard)')
    expect(TOAST).toContain('translate var(--duration-standard) var(--ease-standard)')
    expect(TOAST).toContain('opacity var(--duration-exit) var(--ease-exit)')
    expect(TOAST).toContain('@media (prefers-reduced-motion: reduce)')
    expect(TOAST).not.toContain('transition: all')
    expect(TOAST).not.toContain('cubic-bezier(')
  })

  it('ships stories covering every required state and locale', () => {
    for (const name of [
      'export const Default',
      'export const PlainToast',
      'export const ActionBusy',
      'export const ActionDisabled',
      'export const TimerExpires',
      'export const PauseResumeHooks',
      'export const ReplacementResetsTimer',
      'export const LongTextAt320',
      'export const Slots',
      'export const Night',
      'export const ReducedMotion',
      'export const German',
    ]) {
      expect(STORY, name).toContain(name)
    }
    expect(STORY).toContain("title: 'Base/UndoToast'")
    expect(STORY).toContain("globals: { theme: 'night' }")
    expect(STORY).toContain("globals: { locale: 'de' }")
    expect(STORY).toContain("globals: { motion: 'reduce' }")
    expect(STORY).toContain("viewport: { value: 'iphone5', isRotated: false }")
  })
})
