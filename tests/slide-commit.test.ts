import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { layerContract } from '../testing/contract.mjs'
import {
  SLIDE_COMMIT_MIN_PENDING,
  clampSlideCommit,
  parseSlideCommitColor,
  slideCommitGeometry,
  slideCommitOnColor,
  slideCommitPercent,
  slideCommitSpring,
  slideCommitVelocity,
  slideCommitWidthCss,
} from '../app/utils/slideCommit'

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8')
const COMPONENT = read('app/components/ui/SlideCommit.vue')
const STORY = read('app/components/ui/SlideCommit.stories.ts')
const README = read('README.md')
const tokensCss = read('tests/fixtures/tokens.css')
const storybookTokens = read('.storybook/tokens.css')
const sheetTouch = read('app/composables/useSheetTouch.ts')
const swipeDown = read('app/composables/useSwipeDown.ts')

/** Vue Bits SlideCommit geometry, colour and spring helpers (pure). */
describe('SlideCommit geometry and width', () => {
  it('keeps Vue Bits’ numeric geometry pixel-identical', () => {
    expect(slideCommitGeometry(280, 56, 28)).toEqual({ gripSize: 48, inner: 272, travel: 224, corner: 28, gripR: 24 })
    expect(slideCommitGeometry(400, 52, 26)).toEqual({ gripSize: 44, inner: 392, travel: 348, corner: 26, gripR: 22 })
    expect(slideCommitGeometry(350.5, 56, 28).travel).toBeCloseTo(294.5, 5)
  })

  it('clamps radius and travel for tiny tracks', () => {
    const tiny = slideCommitGeometry(30, 20, 99)
    expect(tiny.corner).toBe(10)
    expect(tiny.gripR).toBe(6)
    expect(tiny.travel).toBeGreaterThanOrEqual(1)
    expect(clampSlideCommit(5, 0, 4)).toBe(4)
  })

  it('turns width into CSS: numbers are px, CSS widths pass through, block fills', () => {
    expect(slideCommitWidthCss(280)).toBe('280px')
    expect(slideCommitWidthCss('100%')).toBe('100%')
    expect(slideCommitWidthCss('20rem')).toBe('20rem')
    expect(slideCommitWidthCss('320')).toBe('320px')
    expect(slideCommitWidthCss('100%', true)).toBe('100%')
    expect(slideCommitWidthCss('', false)).toBe('280px')
  })
})

describe('SlideCommit colours and contrast', () => {
  it('parses hex and rgb(a) like Vue Bits (alpha ignored)', () => {
    expect(parseSlideCommitColor('#262626')).toEqual([38, 38, 38])
    expect(parseSlideCommitColor('#fff')).toEqual([255, 255, 255])
    expect(parseSlideCommitColor('#00000080')).toEqual([0, 0, 0])
    expect(parseSlideCommitColor('rgb(28 25 21 / 0.5)')).toEqual([28, 25, 21])
    expect(parseSlideCommitColor('rgba(255, 255, 255, 0.2)')).toEqual([255, 255, 255])
    expect(parseSlideCommitColor('not-a-colour')).toBeNull()
  })

  it('uses the YIQ rule for hex overrides exactly as the source did', () => {
    expect(slideCommitOnColor('#f5f5f5')).toBe('#111111')
    expect(slideCommitOnColor('#262626')).toBe('#ffffff')
    expect(slideCommitOnColor('#fff')).toBe('#111111')
    expect(slideCommitOnColor('#000')).toBe('#ffffff')
    expect(slideCommitOnColor('rgb(250, 250, 250)')).toBe('#111111')
    expect(slideCommitOnColor('rgb(10, 10, 10)')).toBe('#ffffff')
  })

  it('pairs CSS variables with the matching ink/on-ink theme token', () => {
    expect(slideCommitOnColor('var(--color-ink)')).toBe('var(--color-on-ink)')
    expect(slideCommitOnColor('var(--color-success)')).toBe('var(--color-on-ink)')
    expect(slideCommitOnColor('var(--color-error)')).toBe('var(--color-on-ink)')
    expect(slideCommitOnColor('var(--color-surface-raised)')).toBe('var(--color-ink)')
    expect(slideCommitOnColor('var(--color-fill-strong)')).toBe('var(--color-ink)')
    expect(slideCommitOnColor('var(--color-unknown)', 'var(--color-fallback)')).toBe('var(--color-fallback)')
  })
})

describe('SlideCommit motion helpers', () => {
  it('computes velocity and percentage like Vue Bits', () => {
    expect(slideCommitVelocity([])).toBe(0)
    expect(slideCommitVelocity([[0, 10]])).toBe(0)
    expect(slideCommitVelocity([[0, 0], [100, 50]])).toBe(500)
    expect(slideCommitVelocity([[0, 0], [0, 20]])).toBe(20000)
    expect(slideCommitPercent(0, 224)).toBe(0)
    expect(slideCommitPercent(112, 224)).toBe(50)
    expect(slideCommitPercent(224, 224)).toBe(100)
    expect(slideCommitPercent(999, 224)).toBe(100)
    expect(slideCommitPercent(10, 0)).toBe(0)
  })

  it('builds Vue Bits’ springs from speed and returnBounce', () => {
    const commit = slideCommitSpring(50, 0.38, false)
    const critical = 2 * Math.sqrt(580 * 0.9)
    expect(commit.stiffness).toBeCloseTo(580, 5)
    expect(commit.damping).toBeCloseTo(critical, 5)
    expect(commit.mass).toBe(0.9)
    const home = slideCommitSpring(50, 0.38, true)
    expect(home.damping).toBeCloseTo(critical * (1 - 0.38), 5)
    expect(slideCommitSpring(-20, 0.9, false).stiffness).toBe(260)
    expect(slideCommitSpring(200, 0.9, false).stiffness).toBe(900)
    expect(slideCommitSpring(50, 0.9, true).damping).toBeCloseTo(critical * 0.5, 5)
  })
})

/** The public API, theming and safety contracts of the component (the states are driven in its stories). */
describe('UiSlideCommit API', () => {
  it('exports SlideCommitPhase and declares every Vue Bits prop with semantic token defaults', () => {
    expect(COMPONENT).toContain("export type SlideCommitPhase = 'idle' | 'pending' | 'done' | 'error'")
    for (const prop of [
      'label?: string',
      'doneLabel?: string',
      'errorLabel?: string',
      'workingLabel?: string',
      'onConfirm?: () => void | Promise<unknown>',
      'trackColor?: string',
      'handleColor?: string',
      'successColor?: string',
      'dangerColor?: string',
      'width?: number | string',
      'height?: number',
      'radius?: number',
      'speed?: number',
      'returnBounce?: number',
      'landingDip?: number',
      'holdMs?: number',
      'disabled?: boolean',
      'block?: boolean',
      'className?: string',
      'testid?: string',
    ]) {
      expect(COMPONENT, prop).toContain(prop)
    }
    for (const entry of [
      "label: 'Slide to pay'",
      "doneLabel: 'Paid'",
      "errorLabel: 'Payment failed'",
      "workingLabel: 'Working'",
      "trackColor: 'var(--color-fill-strong)'",
      "handleColor: 'var(--color-ink)'",
      "successColor: 'var(--color-success)'",
      "dangerColor: 'var(--color-error)'",
      'width: 280',
      'height: 56',
      'radius: 28',
      'speed: 50',
      'returnBounce: 0.38',
      'landingDip: 0.026',
      'holdMs: 1500',
      'disabled: false',
      'block: false',
      "className: ''",
      "testid: 'slideCommit'",
    ]) {
      expect(COMPONENT, entry).toContain(entry)
    }
    expect(COMPONENT).toContain('const emit = defineEmits<{ done: []; error: [reason: unknown] }>()')
    expect(COMPONENT).toContain('defineSlots<{ icon?: () => unknown }>()')
    expect(COMPONENT).toContain('<slot name="icon">')
    expect(COMPONENT).toMatch(/<HugeiconsIcon\s+:icon="ArrowRight02Icon"/)
    expect(COMPONENT).toMatch(/<HugeiconsIcon\s+:icon="Tick02Icon"/)
  })

  it('imports its base helpers and uses motion-v without app imports or new dependencies', () => {
    expect(COMPONENT).toContain("from 'motion-v'")
    expect(COMPONENT).toContain('useReducedMotion')
    expect(COMPONENT).toContain('motionValue')
    expect(COMPONENT).toContain("from '../../utils/motion'")
    expect(COMPONENT).toContain("from '../../utils/slideCommit'")
    expect(COMPONENT).not.toMatch(/from ['"](~|@|~~)\//)
    expect(COMPONENT).not.toMatch(/useI18n|stores\//)
    expect(COMPONENT).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(STORY).not.toContain('@storybook/addon-actions')
  })

  it('keeps the promise commit lifecycle with min pending, race guard and cleaned-up timers on unmount', () => {
    expect(COMPONENT).toContain('SLIDE_COMMIT_MIN_PENDING')
    expect(SLIDE_COMMIT_MIN_PENDING).toBe(300)
    expect(COMPONENT).toContain('props.onConfirm?.()')
    expect(COMPONENT).toContain('try {')
    expect(COMPONENT).toContain('reject(reason)')
    expect(COMPONENT).toContain('Promise.resolve(out as PromiseLike<unknown>).then(')
    expect(COMPONENT).toContain('if (id === run) fn()')
    expect(COMPONENT).toContain('if (id === run)')
    expect(COMPONENT).toContain('const id = ++run')
    expect(COMPONENT).toContain('run += 1')
    expect(COMPONENT).toContain('if (props.holdMs > 0)')
    expect(COMPONENT).toContain('Math.max(props.holdMs, 1500)')
    expect(COMPONENT).toContain('const clearHold = () => {')
    expect(COMPONENT).toContain('const clearHome = () => {')
    expect(COMPONENT).toContain('const clearPending = () => {')
    expect(COMPONENT).toMatch(/onUnmounted\(\(\) => \{[\s\S]*clearHold\(\)[\s\S]*clearHome\(\)[\s\S]*clearPending\(\)[\s\S]*releaseGrip\(\)[\s\S]*run \+= 1[\s\S]*offs\.forEach[\s\S]*mv\.stop\(\)/)
    expect(COMPONENT).toContain('resizeObserver?.disconnect()')
    expect(COMPONENT).toContain("window.removeEventListener('pointermove', onMove)")
    expect(COMPONENT).toContain("window.removeEventListener('pointerup', onUp)")
    expect(COMPONENT).toContain("window.removeEventListener('pointercancel', onCancel)")
  })

  it('blocks input while disabled/pending/done, cancels a disabled drag, and guards no double commit', () => {
    expect(COMPONENT).toContain('if (props.disabled || grip || phase.value === \'pending\' || phase.value === \'done\' || e.button !== 0) return')
    expect(COMPONENT).toContain('if (props.disabled || phase.value === \'pending\' || phase.value === \'done\') return')
    expect(COMPONENT).toContain('if (props.disabled || phase.value === \'pending\' || phase.value === \'done\') return')
    expect(COMPONENT).toMatch(/watch\(\s*\(\) => props\.disabled,[\s\S]*releaseGrip\(\)[\s\S]*goHome\(0\)/)
    expect(COMPONENT).toContain('capsuleRef.value?.focus?.({ preventScroll: true })')
    expect(COMPONENT).toContain('@pointerdown="down"')
    expect(COMPONENT).toContain('releaseGrip()')
  })

  it('supports the full keyboard map and avoids commits from pending/done', () => {
    expect(COMPONENT).toContain("e.key === 'End'")
    expect(COMPONENT).toContain("e.key === 'ArrowRight' || e.key === 'ArrowUp'")
    expect(COMPONENT).toContain("e.key === 'ArrowLeft' || e.key === 'ArrowDown'")
    expect(COMPONENT).toContain("e.key === 'Home' || e.key === 'Escape'")
    expect(COMPONENT).toContain('e.preventDefault()')
    expect(COMPONENT).toContain('const step = travel.value / 10')
    expect(COMPONENT).toContain('commit(true)')
    expect(COMPONENT).toContain('commit(false)')
    expect(COMPONENT).toContain('x.get() >= travel.value - 1e-6')
  })

  it('measures the rendered track width with a ResizeObserver and uses it for drag, clip and percent', () => {
    expect(COMPONENT).toContain('new ResizeObserver((entries) =>')
    expect(COMPONENT).toContain('resizeObserver.observe(trackRef.value)')
    expect(COMPONENT).toContain('const layoutWidth = computed')
    expect(COMPONENT).toContain('measured.value')
    expect(COMPONENT).toContain('slideCommitGeometry(layoutWidth.value, props.height, props.radius)')
    expect(COMPONENT).toContain('slideCommitWidthCss(props.width, props.block)')
    expect(COMPONENT).toContain('const local = (clientX: number)')
    expect(COMPONENT).toContain('const percent = slideCommitPercent(v, T)')
    expect(COMPONENT).toContain('cap.style.clipPath =')
    expect(COMPONENT).toContain('touch-action: none;')
    expect(COMPONENT).toContain("window.addEventListener('resize', measure)")
  })

  it('implements the slider a11y and reduced-motion contracts', () => {
    expect(COMPONENT).toContain('role="slider"')
    expect(COMPONENT).toContain(':tabindex="disabled ? -1 : 0"')
    expect(COMPONENT).toContain(':aria-label="labelText"')
    expect(COMPONENT).toContain('aria-valuemin="0"')
    expect(COMPONENT).toContain('aria-valuemax="100"')
    expect(COMPONENT).toContain('aria-valuenow="0"')
    expect(COMPONENT).toContain(':aria-valuetext="initialAriaText"')
    expect(COMPONENT).toContain('aria-orientation="horizontal"')
    expect(COMPONENT).toContain(':aria-busy="phase === \'pending\' || undefined"')
    expect(COMPONENT).toContain(':aria-disabled="disabled || undefined"')
    expect(COMPONENT).toContain('cap.setAttribute(\'aria-valuenow\', String(percent))')
    expect(COMPONENT).toContain('cap.setAttribute(\'aria-valuetext\', text)')
    expect(COMPONENT).toContain(':data-reduce="reduce ? \'\' : undefined"')
    expect(COMPONENT).toContain('.slide-commit[data-reduce] .sc-spinner')
    expect(COMPONENT).toContain('@media (prefers-reduced-motion: reduce)')
    expect(COMPONENT).toContain('animation-name: sc-breathe')
    expect(COMPONENT).toContain('.sc-capsule:focus-visible')
    expect(COMPONENT).toContain('box-shadow: inset 0 0 0 var(--stroke-focus) currentColor')
    expect(COMPONENT).toContain('aria-live="polite"')
    expect(COMPONENT).toContain("phase.value === 'pending'")
    expect(COMPONENT).toContain('props.workingLabel')
    expect(COMPONENT).not.toContain("'Working' ?")
    expect(COMPONENT).toContain('reduce.value')
  })

  it('keeps data-no-swipe on the control and track so UiSheet ignores horizontal slides', () => {
    expect(COMPONENT.match(/data-no-swipe/g)!.length).toBeGreaterThanOrEqual(3)
    expect(COMPONENT).toMatch(/<div[\s\S]*class="slide-commit"[\s\S]*data-no-swipe/)
    expect(COMPONENT).toMatch(/ref="trackRef"[\s\S]*data-no-swipe/)
    expect(COMPONENT).toMatch(/ref="capsuleRef"[\s\S]*data-no-swipe/)
    expect(sheetTouch).toContain('[data-no-swipe]')
    expect(swipeDown).toContain('[data-no-swipe]')
  })

  it('forwards attributes, class and style to the root with <testid> hooks', () => {
    expect(COMPONENT).not.toContain('inheritAttrs: false')
    expect(COMPONENT).toContain(':class="[className, block ? \'block\' : \'\']"')
    expect(COMPONENT).toContain(':style="rootStyle"')
    expect(COMPONENT).toContain(':data-testid="testid"')
    expect(COMPONENT).toContain(':data-testid="`${testid}.track`"')
    expect(COMPONENT).toContain(':data-testid="`${testid}.handle`"')
    expect(COMPONENT).toContain(':data-testid="`${testid}.status`"')
    expect(STORY).toContain('export const Attrs')
    expect(STORY).toContain("testid: 'finish.submit'")
    expect(STORY).toContain('data-testid="finish.submit.track"')
    expect(STORY).toContain('id="finish-slide"')
  })
})

/** Token/contract checks: the component reads only tokens the apps define and writes no curves of its own. */
describe('UiSlideCommit tokens and contract', () => {
  it('satisfies the layer contract against the fixture and Storybook tokens', () => {
    const fixture = layerContract({ tokensCss })
    expect(fixture.importsFromApp).toEqual([])
    expect(fixture.missingVariables).toEqual([])
    expect(fixture.missingCloths).toEqual([])
    expect(fixture.rawCurves).toEqual([])
    const storybook = layerContract({ tokensCss: storybookTokens })
    expect(storybook.missingVariables).toEqual([])
    expect(storybook.rawCurves).toEqual([])
  })

  it('names the tokens it reads and documents the theme tokens / full-width / sheet safety', () => {
    for (const token of ['--color-fill-strong', '--color-ink', '--color-on-ink', '--color-success', '--color-error']) {
      expect(COMPONENT).toContain(token)
      expect(storybookTokens).toContain(token)
    }
    expect(README).toContain('UiSlideCommit')
    expect(README).toContain('SlideCommit')
    expect(README).toContain('data-no-swipe')
    expect(README).toContain('workingLabel')
    expect(README).toContain('width')
    expect(README).toContain('ResizeObserver')
  })
})

describe('UiSlideCommit stories', () => {
  it('ships the required states, German labels, full width, disabled and night', () => {
    for (const name of [
      'export const Idle',
      'export const DragCommit',
      'export const PendingResolve',
      'export const ErrorReject',
      'export const KeyboardEnd',
      'export const HomeEscape',
      'export const ReducedMotion',
      'export const FullWidth320',
      'export const LongLabels',
      'export const Disabled',
      'export const Night',
    ]) {
      expect(STORY, name).toContain(name)
    }
    expect(STORY).toContain("globals: { motion: 'reduce' }")
    expect(STORY).toContain("globals: { theme: 'night' }")
    expect(STORY).toContain("width: '100%'")
    expect(STORY).toContain('block: true')
    expect(STORY).toContain('Zum Abschließen nach rechts wischen')
    expect(STORY).toContain("Promise.reject(new Error('declined'))")
    expect(STORY).toContain('Resolve')
  })
})
