<script setup lang="ts">
import { ArrowRight02Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import { animate, motionValue, useReducedMotion, type MotionValue } from 'motion-v'
import { computed, nextTick, onMounted, onUnmounted, ref, watch, watchPostEffect, type CSSProperties } from 'vue'
import { easingToken } from '../../utils/motion'
import {
  SLIDE_COMMIT_PAD,
  SLIDE_COMMIT_MIN_PENDING,
  SLIDE_COMMIT_SQUASH_DIV,
  SLIDE_COMMIT_SQUASH_MAX,
  SLIDE_COMMIT_SWELL,
  clampSlideCommit,
  slideCommitGeometry,
  slideCommitOnColor,
  slideCommitPercent,
  slideCommitSpring,
  slideCommitVelocity,
  slideCommitWidthCss,
} from '../../utils/slideCommit'

// Vue Bits' SlideCommit: a slide-to-confirm pill. The handle drags along the track with
// velocity, squash past the left edge and a fine-pointer hover swell; on release at the end
// `onConfirm` runs. A returned promise keeps the handle in a spinner for at least 300 ms,
// then resolves into the unfurled done state (`@done`, hold for `holdMs`; 0 holds) or rejects
// with a red error state, shake and a spring home (`@error` with the reason). A sync throw
// rejects at once. Keyboard: End commits, Arrow keys step 10 % of the travel, Home/Escape
// resets; pending/done ignore input and `disabled` cancels a drag in progress. The slider
// role carries aria-valuemin/max/now/text and aria-busy while pending; labels and the polite
// announcement come from props (label, doneLabel, errorLabel, workingLabel), so an app passes
// its translations.
//
// Defaults are the theme's semantic tokens (`--color-fill-strong` track, `--color-ink` handle
// with `--color-on-ink`, `--color-success`/`--color-error` with `--color-on-ink`), readable in
// paper and night; hex colour overrides use Vue Bits' YIQ rule and token overrides pair with
// the matching ink/on-ink token. `width` takes a number (Vue Bits, pixel-identical) or any CSS
// width such as `100%`; the drag, clip, capsule and percentage maths use the measured track
// width (ResizeObserver), so a full-width control reaches 100 % at the real right edge.
// Reduce Motion snaps states without spring, dip or shake and turns the spinner into a breathe.
// The root and track carry `data-no-swipe` so UiSheet's swipe-down touch handler ignores a
// horizontal slide inside a sheet. Root/test ids: `<testid>` on the root, `<testid>.track`,
// `<testid>.handle` and `<testid>.status`; fallthrough attrs, class and style go to the root.

export type SlideCommitPhase = 'idle' | 'pending' | 'done' | 'error'

export interface SlideCommitProps {
  /** Text in the track before sliding, and the slider's accessible name; an empty label names it `Slide to confirm`. Default: `Slide to pay` (Vue Bits). */
  label?: string
  /** Text in the capsule once confirmed. Default: `Paid`. */
  doneLabel?: string
  /** Text in the track when the promise rejects. Default: `Payment failed`. */
  errorLabel?: string
  /** Polite screen-reader announcement while the promise is pending (pass a translation). Default: `Working`. */
  workingLabel?: string
  /** Called on commit; a returned promise shows the pending spinner (at least 300 ms), resolves to done or rejects to error. */
  onConfirm?: () => void | Promise<unknown>
  /** Track background; default theme token `--color-fill-strong`. */
  trackColor?: string
  /** Handle and fill colour; default theme token `--color-ink`. */
  handleColor?: string
  /** Success fill; default theme token `--color-success`. */
  successColor?: string
  /** Error fill; default theme token `--color-error`. */
  dangerColor?: string
  /** Width in px, or any CSS width (`100%`, `20rem`, …) measured with a ResizeObserver. Default: 280. */
  width?: number | string
  /** Height in px. Default: 56 (52 with radius 26 gives a 44 px handle). */
  height?: number
  /** Track corner radius in px. Default: 28. */
  radius?: number
  /** Spring speed 0–100 (Vue Bits). Default: 50. */
  speed?: number
  /** Return spring bounce 0–0.5 (less critical damping on the way home). Default: 0.38. */
  returnBounce?: number
  /** Landing dip on a pointer commit, 0 turns it off. Default: 0.026. */
  landingDip?: number
  /** How long done/error holds before returning to idle, in ms; `0` holds the done state. Default: 1500. */
  holdMs?: number
  /** Ignore input and dim. Default: `false`. */
  disabled?: boolean
  /** Fill the available width and sit block-level (same as width `100%` with a block root). Default: `false`. */
  block?: boolean
  /** Extra class on the root. Default: none. */
  className?: string
  /** Test id base: root `<testid>`, track `<testid>.track`, handle `<testid>.handle`, status `<testid>.status`. Default: `slideCommit`. */
  testid?: string
}

type Sample = [number, number]
type Grip = { id: number; grab: number | null; moved: boolean; hist: Sample[] }
type MoveEvent = { pointerId: number; clientX: number; timeStamp: number }
type UpEvent = { pointerId: number }

const SHAKE = [0, -5, 5, -3, 3, -1, 0]

const props = withDefaults(defineProps<SlideCommitProps>(), {
  label: 'Slide to pay',
  doneLabel: 'Paid',
  errorLabel: 'Payment failed',
  workingLabel: 'Working',
  onConfirm: undefined,
  trackColor: 'var(--color-fill-strong)',
  handleColor: 'var(--color-ink)',
  successColor: 'var(--color-success)',
  dangerColor: 'var(--color-error)',
  width: 280,
  height: 56,
  radius: 28,
  speed: 50,
  returnBounce: 0.38,
  landingDip: 0.026,
  holdMs: 1500,
  disabled: false,
  block: false,
  className: '',
  testid: 'slideCommit',
})

const emit = defineEmits<{ done: []; error: [reason: unknown] }>()
defineSlots<{ icon?: () => unknown }>()

const reduce = useReducedMotion()
const phase = ref<SlideCommitPhase>('idle')
const held = ref(false)
const hot = ref(false)
const measured = ref(0)

const trackRef = ref<HTMLDivElement | null>(null)
const capsuleRef = ref<HTMLDivElement | null>(null)
const contentRef = ref<HTMLDivElement | null>(null)
const sayRef = ref<HTMLSpanElement | null>(null)
const arrowRef = ref<HTMLSpanElement | null>(null)
const spinRef = ref<HTMLSpanElement | null>(null)

let grip: Grip | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let homeTimer: ReturnType<typeof setTimeout> | undefined
let pendingTimer: ReturnType<typeof setTimeout> | undefined
let run = 0
let unwatch: (() => void) | null = null
let resizeObserver: ResizeObserver | null = null
let lastPercent = -1
let lastValueText = ''
const offs: (() => void)[] = []

const labelText = computed(() => props.label || 'Slide to confirm')
const initialAriaText = `${labelText.value}, 0%`
const announcement = computed(() =>
  phase.value === 'pending'
    ? props.workingLabel
    : phase.value === 'done'
      ? props.doneLabel
      : phase.value === 'error'
        ? props.errorLabel
        : '',
)

const widthCss = computed(() => slideCommitWidthCss(props.width, props.block))
// Numeric widths keep Vue Bits' exact numbers before measuring; a CSS width uses the rendered
// track width (ResizeObserver) once known.
const layoutWidth = computed(() => {
  if (measured.value > 0) return measured.value
  return typeof props.width === 'number' && !props.block ? props.width : 280
})
const geometry = computed(() => slideCommitGeometry(layoutWidth.value, props.height, props.radius))
const gripSize = computed(() => geometry.value.gripSize)
const inner = computed(() => geometry.value.inner)
const travel = computed(() => geometry.value.travel)
const corner = computed(() => geometry.value.corner)
const gripR = computed(() => geometry.value.gripR)
const fontSize = computed(() => clampSlideCommit(Math.round(props.height * 0.25), 13, 17))
const iconSize = computed(() => Math.round(gripSize.value * 0.42))
const doneIconSize = computed(() => Math.round(gripSize.value * 0.38))

const commitSpring = () => {
  const { stiffness, damping, mass } = slideCommitSpring(props.speed, props.returnBounce, false)
  return { type: 'spring' as const, stiffness, damping, mass }
}
const homeSpring = () => {
  const { stiffness, damping, mass } = slideCommitSpring(props.speed, props.returnBounce, true)
  return { type: 'spring' as const, stiffness, damping, mass }
}

const x = motionValue(0)
const anchor = motionValue(0)
const shown = motionValue(1)
const spin = motionValue(0)
const pulse = motionValue(1)
const shake = motionValue(0)

const finePointer = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches

// The one curve used for the landing dip and the shake; read from the theme's easing token
// (the Web Animations / motion-v `ease` option wants a bezier tuple or a motion name).
const easeOut = (): [number, number, number, number] => {
  const match = /cubic-bezier\(([^)]+)\)/.exec(easingToken('standard'))
  const values = match?.[1]?.split(',').map(Number)
  return values?.length === 4 && values.every(Number.isFinite) ? (values as [number, number, number, number]) : [0, 0, 1, 1]
}

// Every derived value is written by hand, so a drag never waits on a Vue render.
const paint = () => {
  const label = labelText.value
  const W = inner.value
  const G = gripSize.value
  const T = travel.value
  if (W <= 0) return
  const v = clampSlideCommit(x.get(), 0, T)
  const edge = v + G + clampSlideCommit(anchor.get() - v, 0, T)
  const swell = hot.value && !held.value && phase.value === 'idle' && !reduce.value && !props.disabled ? SLIDE_COMMIT_SWELL : 1
  const q = 1 - Math.min(SLIDE_COMMIT_SQUASH_MAX, Math.max(0, -x.get()) / SLIDE_COMMIT_SQUASH_DIV)
  const cap = capsuleRef.value
  if (cap) {
    cap.style.clipPath = `inset(0 ${Math.max(0, W - edge)}px 0 0 round ${gripR.value}px)`
    cap.style.transform = `scale(${q * swell}, ${swell / q})`
    cap.style.transformOrigin = `${v}px 50%`
    const percent = slideCommitPercent(v, T)
    const text = `${label}, ${percent}%`
    if (percent !== lastPercent || text !== lastValueText) {
      lastPercent = percent
      lastValueText = text
      cap.setAttribute('aria-valuenow', String(percent))
      cap.setAttribute('aria-valuetext', text)
    }
  }
  if (contentRef.value) contentRef.value.style.transform = `translateX(${(v + edge) / 2 - W / 2}px)`
  if (sayRef.value) sayRef.value.style.opacity = String(clampSlideCommit(1 - v / (T * 0.55), 0, 1))
  if (arrowRef.value) {
    arrowRef.value.style.opacity = String(shown.get() * clampSlideCommit(1 - (v - T * 0.55) / (T * 0.4), 0, 1))
  }
  if (spinRef.value) spinRef.value.style.opacity = String(spin.get())
  if (trackRef.value) trackRef.value.style.transform = `translateX(${shake.get()}px) scale(${pulse.get()})`
}
watchPostEffect(paint)

const clearHold = () => {
  clearTimeout(timer)
  timer = undefined
}
const clearHome = () => {
  clearTimeout(homeTimer)
  homeTimer = undefined
}
const clearPending = () => {
  clearTimeout(pendingTimer)
  pendingTimer = undefined
}

const fade = (mv: MotionValue<number>, target: number, duration: number, delay = 0) => {
  mv.stop()
  if (reduce.value) {
    mv.set(target)
    return
  }
  animate(mv, target, { duration, delay })
}

const measure = () => {
  const el = trackRef.value
  if (!el) return
  const width = el.clientWidth || el.getBoundingClientRect().width
  if (width > 0) measured.value = width
}

onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && trackRef.value) {
    resizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width
      if (typeof width === 'number' && width > 0) measured.value = width
    })
    resizeObserver.observe(trackRef.value)
  } else if (typeof window !== 'undefined') {
    window.addEventListener('resize', measure)
  }
  ;[x, anchor, shown, spin, pulse, shake].forEach((mv) => offs.push(mv.on('change', paint)))
  paint()
})

watch(
  () => [props.width, props.block],
  async () => {
    await nextTick()
    measure()
  },
)

onUnmounted(() => {
  clearHold()
  clearHome()
  clearPending()
  releaseGrip()
  run += 1
  unwatch?.()
  resizeObserver?.disconnect()
  if (typeof window !== 'undefined') window.removeEventListener('resize', measure)
  offs.forEach((off) => off())
  ;[x, anchor, shown, spin, pulse, shake].forEach((mv) => mv.stop())
})

const local = (clientX: number) => {
  const rect = trackRef.value?.getBoundingClientRect()
  if (!rect) return 0
  const width = layoutWidth.value || rect.width
  return (clientX - rect.left) / (rect.width / width || 1)
}

const goHome = (velocity: number) => {
  x.stop()
  if (reduce.value) {
    x.set(0)
    return
  }
  animate(x, 0, { ...homeSpring(), velocity: Math.min(0, velocity) })
}

const settle = () => {
  phase.value = 'idle'
  fade(shown, 1, 0.2, 0.12)
  if (reduce.value) {
    anchor.stop()
    anchor.set(0)
    return
  }
  anchor.stop()
  animate(anchor, 0, { type: 'spring', duration: 0.3, bounce: 0 })
}

const resolve = (viaKey: boolean) => {
  phase.value = 'done'
  anchor.stop()
  anchor.set(x.get())
  fade(spin, 0, 0.12)
  if (reduce.value) {
    x.stop()
    x.set(0)
  } else {
    x.stop()
    animate(x, 0, commitSpring())
    if (!viaKey && props.landingDip > 0) {
      pulse.stop()
      animate(pulse, [1, 1 - props.landingDip, 1], {
        duration: 0.46,
        times: [0, 0.62, 1],
        ease: easeOut(),
        delay: 0.1,
      })
    }
  }
  emit('done')
  clearHold()
  if (props.holdMs > 0) {
    timer = setTimeout(() => {
      timer = undefined
      settle()
    }, props.holdMs)
  }
}

const reject = (reason: unknown) => {
  phase.value = 'error'
  emit('error', reason)
  fade(spin, 0, 0.12)
  fade(shown, 1, 0.2, 0.12)
  clearHold()
  clearHome()
  if (reduce.value) {
    x.stop()
    x.set(0)
  } else {
    shake.stop()
    animate(shake, SHAKE, { duration: 0.45, ease: easeOut() })
    homeTimer = setTimeout(() => {
      homeTimer = undefined
      if (!grip) goHome(0)
    }, 300)
  }
  timer = setTimeout(() => {
    timer = undefined
    if (phase.value === 'error') phase.value = 'idle'
  }, Math.max(props.holdMs, 1500))
}

const commit = (viaKey: boolean) => {
  if (props.disabled || phase.value === 'pending' || phase.value === 'done') return
  releaseGrip()
  clearHold()
  clearHome()
  clearPending()
  const id = ++run
  x.stop()
  anchor.stop()
  anchor.set(0)
  shake.stop()
  shake.set(0)
  pulse.stop()
  pulse.set(1)
  x.set(travel.value)
  let out: void | Promise<unknown>
  try {
    out = props.onConfirm?.()
  } catch (reason) {
    reject(reason)
    return
  }
  const pending = !!out && typeof (out as PromiseLike<unknown>).then === 'function'
  if (!pending) {
    fade(shown, 0, 0.12)
    resolve(viaKey)
    return
  }
  phase.value = 'pending'
  fade(shown, 0, 0.2)
  fade(spin, 1, 0.2)
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
  const t0 = now()
  const later = (fn: () => void) => {
    if (id !== run) return
    const wait = Math.max(0, SLIDE_COMMIT_MIN_PENDING - (now() - t0))
    pendingTimer = setTimeout(() => {
      pendingTimer = undefined
      if (id === run) fn()
    }, wait)
  }
  Promise.resolve(out as PromiseLike<unknown>).then(
    () => later(() => resolve(viaKey)),
    (reason) => later(() => reject(reason)),
  )
}

const move = (e: MoveEvent) => {
  const g = grip
  if (!g || g.id !== e.pointerId) return
  const at = local(e.clientX)
  if (g.grab === null) {
    g.grab = at - x.get()
    return
  }
  const next = clampSlideCommit(at - g.grab, 0, travel.value)
  if (Math.abs(next - x.get()) > 0.5) g.moved = true
  g.hist.push([e.timeStamp, next])
  if (g.hist.length > 4) g.hist.shift()
  x.set(next)
}

const releaseGrip = () => {
  const g = grip
  if (!g) return null
  grip = null
  held.value = false
  unwatch?.()
  try {
    trackRef.value?.releasePointerCapture?.(g.id)
  } catch {
    // already released
  }
  return g
}

const cancelGrip = (e?: { pointerId?: number }) => {
  const g = grip
  if (!g) return
  if (e?.pointerId !== undefined && e.pointerId !== g.id) return
  releaseGrip()
  goHome(0)
}

const up = (e: UpEvent) => {
  const g = grip
  if (!g || g.id !== e.pointerId) return
  releaseGrip()
  if (x.get() >= travel.value - 1e-6) commit(false)
  else if (g.moved) goHome(slideCommitVelocity(g.hist))
}

const resetError = () => {
  if (phase.value !== 'error') return
  clearHold()
  clearHome()
  phase.value = 'idle'
  shake.stop()
  shake.set(0)
  pulse.stop()
  pulse.set(1)
  anchor.stop()
  anchor.set(0)
  x.stop()
  x.set(0)
}

const down = (e: PointerEvent) => {
  if (props.disabled || grip || phase.value === 'pending' || phase.value === 'done' || e.button !== 0) return
  resetError()
  clearHome()
  x.stop()
  shake.stop()
  shake.set(0)
  pulse.stop()
  pulse.set(1)
  grip = { id: e.pointerId, grab: null, moved: false, hist: [] }
  held.value = true
  hot.value = false
  capsuleRef.value?.focus?.({ preventScroll: true })
  try {
    trackRef.value?.setPointerCapture?.(e.pointerId)
  } catch {
    // capture unavailable
  }
  unwatch?.()
  const onMove = (ev: PointerEvent) => move(ev)
  const onUp = (ev: PointerEvent) => up(ev)
  const onCancel = (ev: PointerEvent) => cancelGrip(ev)
  const onBlur = () => cancelGrip()
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onCancel)
  window.addEventListener('blur', onBlur)
  unwatch = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('blur', onBlur)
    unwatch = null
  }
}

const onKeyDown = (e: KeyboardEvent) => {
  if (props.disabled || phase.value === 'pending' || phase.value === 'done') return
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const step = travel.value / 10
  if (e.key === 'End') {
    e.preventDefault()
    commit(true)
  } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
    e.preventDefault()
    resetError()
    x.stop()
    const next = Math.min(travel.value, x.get() + step)
    x.set(next)
    if (next >= travel.value - 1e-6) commit(true)
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
    e.preventDefault()
    resetError()
    x.stop()
    x.set(Math.max(0, x.get() - step))
  } else if (e.key === 'Home' || e.key === 'Escape') {
    e.preventDefault()
    resetError()
    releaseGrip()
    clearHome()
    x.stop()
    anchor.stop()
    anchor.set(0)
    x.set(0)
  }
}

const onCapsuleEnter = (e: PointerEvent) => {
  if (!props.disabled && e.pointerType === 'mouse' && finePointer()) hot.value = true
}

watch(
  () => props.disabled,
  (disabled) => {
    if (!disabled) return
    hot.value = false
    if (!grip) return
    releaseGrip()
    goHome(0)
  },
)

const rootStyle = computed(
  () =>
    ({
      '--sc-width': widthCss.value,
      height: `${props.height}px`,
      '--sc-track': props.trackColor,
      '--sc-ink': props.handleColor,
      '--sc-ok': props.successColor,
      '--sc-no': props.dangerColor,
      '--sc-on-ink': slideCommitOnColor(props.handleColor, 'var(--color-on-ink)'),
      '--sc-on-ok': slideCommitOnColor(props.successColor, 'var(--color-on-ink)'),
      '--sc-on-no': slideCommitOnColor(props.dangerColor, 'var(--color-on-ink)'),
      '--sc-radius': `${corner.value}px`,
      '--sc-grip-r': `${gripR.value}px`,
      '--sc-pad': `${SLIDE_COMMIT_PAD}px`,
      '--sc-font': `${fontSize.value}px`,
    }) as CSSProperties,
)
</script>

<template>
  <div
    class="slide-commit"
    :class="[className, block ? 'block' : '']"
    :style="rootStyle"
    :data-phase="phase"
    :data-held="held ? '' : undefined"
    :data-disabled="disabled ? '' : undefined"
    :data-reduce="reduce ? '' : undefined"
    :data-testid="testid"
    data-no-swipe
  >
    <div
      ref="trackRef"
      class="sc-track"
      :data-testid="`${testid}.track`"
      data-no-swipe
      @pointerdown="down"
    >
      <span ref="sayRef" class="sc-say" aria-hidden="true">
        <span class="sc-label">{{ label }}</span>
        <span class="sc-error">{{ errorLabel }}</span>
      </span>
      <div
        ref="capsuleRef"
        class="sc-capsule"
        role="slider"
        :tabindex="disabled ? -1 : 0"
        :aria-label="labelText"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow="0"
        :aria-valuetext="initialAriaText"
        aria-orientation="horizontal"
        :aria-busy="phase === 'pending' || undefined"
        :aria-disabled="disabled || undefined"
        :data-testid="`${testid}.handle`"
        data-no-swipe
        @pointerenter="onCapsuleEnter"
        @pointerleave="hot = false"
        @keydown="onKeyDown"
      >
        <div ref="contentRef" class="sc-content">
          <span ref="arrowRef" class="sc-face sc-arrow" aria-hidden="true">
            <slot name="icon">
              <HugeiconsIcon :icon="ArrowRight02Icon" :size="iconSize" :stroke-width="2" />
            </slot>
          </span>
          <span ref="spinRef" class="sc-face sc-spin" style="opacity: 0" aria-hidden="true">
            <svg class="sc-spinner" :width="iconSize" :height="iconSize" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-opacity="0.25" />
              <path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
            </svg>
          </span>
          <span class="sc-face sc-done" aria-hidden="true">
            <HugeiconsIcon :icon="Tick02Icon" :size="doneIconSize" :stroke-width="2.5" />
            {{ doneLabel }}
          </span>
        </div>
      </div>
      <span class="sr-only" aria-live="polite" :data-testid="`${testid}.status`">{{ announcement }}</span>
    </div>
  </div>
</template>

<style scoped>
.slide-commit {
  position: relative;
  display: inline-block;
  box-sizing: border-box;
  max-width: 100%;
  min-width: 0;
  vertical-align: middle;
  font-family: inherit;
  -webkit-tap-highlight-color: transparent;
}

/* In the base layer so a width utility on the root (class="w-full") can override the default. */
@layer base {
  .slide-commit {
    width: var(--sc-width, 280px);
  }
}
.slide-commit.block {
  display: block;
  width: 100%;
}
.slide-commit[data-disabled] {
  opacity: 0.55;
  pointer-events: none;
}

.sc-track {
  position: relative;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: var(--sc-radius);
  background: var(--sc-track);
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
.slide-commit[data-held] .sc-track {
  cursor: grabbing;
}
.slide-commit[data-phase='pending'] .sc-track,
.slide-commit[data-phase='done'] .sc-track {
  cursor: default;
}

.sc-say {
  position: absolute;
  inset: 0;
  display: grid;
  box-sizing: border-box;
  padding-inline: var(--sc-pad);
  place-items: center;
  overflow: hidden;
  color: color-mix(in srgb, var(--sc-ink) 72%, transparent);
  font-size: var(--sc-font);
  font-weight: var(--font-weight-medium);
  line-height: 1;
  letter-spacing: -0.006em;
  white-space: nowrap;
  pointer-events: none;
}
.sc-label,
.sc-error {
  grid-area: 1 / 1;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition:
    opacity var(--duration-exit) var(--ease-standard),
    filter var(--duration-exit) var(--ease-standard);
}
.sc-error {
  color: var(--sc-no);
  opacity: 0;
  filter: blur(2px);
}
.slide-commit[data-phase='error'] .sc-label {
  opacity: 0;
  filter: blur(2px);
}
.slide-commit[data-phase='error'] .sc-error {
  opacity: 1;
  filter: none;
}

.sc-capsule {
  position: absolute;
  top: var(--sc-pad);
  left: var(--sc-pad);
  box-sizing: border-box;
  width: calc(100% - var(--sc-pad) * 2);
  height: calc(100% - var(--sc-pad) * 2);
  border-radius: var(--sc-grip-r);
  background: var(--sc-ink);
  color: var(--sc-on-ink);
  cursor: grab;
  touch-action: none;
  outline: none;
  transition:
    background-color var(--duration-exit) var(--ease-standard),
    color var(--duration-exit) var(--ease-standard);
}
.slide-commit[data-held] .sc-capsule {
  cursor: grabbing;
}
.slide-commit[data-phase='pending'] .sc-capsule,
.slide-commit[data-phase='done'] .sc-capsule {
  cursor: default;
}
.slide-commit[data-phase='done'] .sc-capsule {
  background: var(--sc-ok);
  color: var(--sc-on-ok);
}
.slide-commit[data-phase='error'] .sc-capsule {
  background: var(--sc-no);
  color: var(--sc-on-no);
}
.sc-capsule:focus-visible {
  box-shadow: inset 0 0 0 var(--stroke-focus) currentColor;
}

.sc-content {
  position: absolute;
  inset: 0;
}
.sc-face {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-sm);
  font-size: var(--sc-font);
  font-weight: var(--font-weight-semibold);
  line-height: 1;
  letter-spacing: -0.006em;
  white-space: nowrap;
  pointer-events: none;
}
.sc-face :deep(svg) {
  display: block;
  flex: none;
}
.sc-arrow {
  transition: filter var(--duration-exit) var(--ease-standard);
}
.slide-commit[data-phase='pending'] .sc-arrow {
  filter: blur(2px);
}
.sc-spin {
  filter: blur(2px);
  transition: filter var(--duration-exit) var(--ease-standard);
}
.slide-commit[data-phase='pending'] .sc-spin {
  filter: none;
}
.sc-done {
  opacity: 0;
  transform: scale(0.95);
  transition:
    opacity var(--duration-exit) var(--ease-standard),
    transform var(--duration-exit) var(--ease-standard);
}
.slide-commit[data-phase='done'] .sc-done {
  opacity: 1;
  transform: scale(1);
}

.sc-spinner {
  display: block;
}
@keyframes sc-spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes sc-breathe {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.4;
  }
}
.sc-track .sc-spinner {
  animation: sc-spin var(--duration-caret) linear infinite;
  animation-play-state: paused;
}
.slide-commit[data-phase='pending'] .sc-spinner {
  animation-play-state: running;
}

/* Reduce Motion: states flip at once, no spring/dip/shake, and the pending spinner breathes. */
.slide-commit[data-reduce] .sc-spinner {
  animation-name: sc-breathe;
  animation-duration: var(--duration-wave);
  animation-timing-function: var(--ease-wave);
}
.slide-commit[data-reduce] .sc-capsule,
.slide-commit[data-reduce] .sc-label,
.slide-commit[data-reduce] .sc-error,
.slide-commit[data-reduce] .sc-face,
.slide-commit[data-reduce][data-phase='done'] .sc-done {
  transition: none;
  transform: none;
}
@media (prefers-reduced-motion: reduce) {
  .sc-spinner {
    animation-name: sc-breathe;
    animation-duration: var(--duration-wave);
    animation-timing-function: var(--ease-wave);
  }
  .sc-capsule,
  .sc-label,
  .sc-error,
  .sc-face,
  .slide-commit[data-phase='done'] .sc-done {
    transition: none;
    transform: none;
  }
}
</style>
