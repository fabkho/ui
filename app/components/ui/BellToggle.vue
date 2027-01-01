<script setup lang="ts">
import { Notification03Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/vue'
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  type AnimationPlaybackControls,
} from 'motion-v'
import { computed, onMounted, onUnmounted, ref, useAttrs, watch, type CSSProperties } from 'vue'
import { easingToken } from '../../utils/motion'

defineOptions({ inheritAttrs: false })

// The notifications toggle from Vue Bits' BellToggle: "Notify me" / "You'll be notified" in a
// clipped pill whose width follows the longer label (measured with a ResizeObserver), the label
// cross-fading while the pill spring-resizes; switching on rings the bell with waves, and a new
// count wobbles it while the badge pops (9+ past nine). `pressed`/`defaultPressed` work controlled
// or uncontrolled, `@change` carries the next state. `aria-pressed` carries the state; the accessible
// name is the current visible label (or `label` plus it when `label` does not contain it), with the
// badge number while it shows, so WCAG 2.5.3 Label in Name holds. Colours default
// to the theme's tokens (`ink`/`fill-strong` off, `on-ink`/`ink` on, `error`/`on-ink` badge) and can
// be overridden. Reduce Motion jumps the state and the clip without spring or ring; the label still
// crossfades (instantly, with the layer's Reduce Motion rule). A `sm`/`md`/`lg` size scales the pill,
// glyph and type; size metrics (height, font, icon, padding, gap, radius, labels, badge, waves) are rem, so
// they follow the root font size with defaults unchanged at 100 % (16 px); 44 px touch targets are the
// caller's to keep where a size is smaller. Labels wrap inside the pill rather than being cut off on one
// line. Attributes (`data-testid`, `id`, `aria-*`, listeners, …) go to the inner `<button>`; `class` and
// `style` stay on the root wrapper.
export type BellToggleSize = 'sm' | 'md' | 'lg'

const props = withDefaults(
  defineProps<{
    /** Label while off. Default: `Notify me`. */
    offLabel?: string
    /** Label while on. Default: `You'll be notified`. */
    onLabel?: string
    /** Accessible name prefix; the visible label (and badge while shown) are kept in the name (WCAG 2.5.3). Default: none. */
    label?: string
    /** Off text colour; default theme token `--color-ink`. */
    color?: string
    /** Off background; default theme token `--color-fill-strong`. */
    background?: string
    /** On text colour; default theme token `--color-on-ink`. */
    onColor?: string
    /** On background; default theme token `--color-ink`. */
    onBackground?: string
    /** `sm`, `md` or `lg`. Default: `md`. */
    size?: BellToggleSize
    /** Pill corner radius in px at 100 % (rendered in rem). Default: 22. */
    radius?: number
    /** Ring swing amplitude in degrees. Default: 17. */
    ringAmplitude?: number
    /** Ring swings before settling. Default: 5. */
    ringPasses?: number
    /** How fast the swings decay. Default: 1. */
    ringDecay?: number
    /** Ring length in ms. Default: 820. */
    ringDuration?: number
    /** Ring pivot from the top, in percent. Default: 16. */
    ringPivot?: number
    /** Label crossfade in ms. Default: 200. */
    crossfadeMs?: number
    /** Spring bounce of the reveal, 0–1. Default: 0. */
    revealBounce?: number
    /** Badge count; past nine shows `9+`. Default: 0. */
    count?: number
    /** Show the badge while on and count > 0. Default: `true`. */
    badge?: boolean
    /** Badge background; default theme token `--color-error`. */
    badgeColor?: string
    /** Badge text; default theme token `--color-on-ink`. */
    badgeTextColor?: string
    /** Draw sound waves while the bell rings. Default: `true`. */
    waves?: boolean
    /** Draw the bell with a separate swinging clapper. Default: `false`. */
    clapper?: boolean
    /** Whether it is on (controlled); leave undefined for `defaultPressed`. */
    pressed?: boolean
    /** Initial state when `pressed` is not given. Default: `false`. */
    defaultPressed?: boolean
    /** Disabled, and dimmed. Default: `false`. */
    disabled?: boolean
    /** Extra class on the root. Default: none. */
    className?: string
  }>(),
  {
    offLabel: 'Notify me',
    onLabel: "You'll be notified",
    label: undefined,
    color: 'var(--color-ink)',
    background: 'var(--color-fill-strong)',
    onColor: 'var(--color-on-ink)',
    onBackground: 'var(--color-ink)',
    size: 'md',
    radius: 22,
    ringAmplitude: 17,
    ringPasses: 5,
    ringDecay: 1,
    ringDuration: 820,
    ringPivot: 16,
    crossfadeMs: 200,
    revealBounce: 0,
    count: 0,
    badge: true,
    badgeColor: 'var(--color-error)',
    badgeTextColor: 'var(--color-on-ink)',
    waves: true,
    clapper: false,
    pressed: undefined,
    defaultPressed: false,
    disabled: false,
    className: '',
  },
)

const emit = defineEmits<{ change: [pressed: boolean] }>()

// `useAttrs` is a shallow-reactive object; the computed re-reads it when the fallthrough attrs change.
const attrs = useAttrs()
// `class` and `style` stay on the root wrapper; everything else falls through to the inner button.
const buttonAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})
const SPRING_UI = { type: 'spring' as const, duration: 0.3, bounce: 0 }
const WARP = 0.6
const SIZES: Record<string, [number, number, number, number, number]> = {
  sm: [36, 12.5, 14, 15, 8],
  md: [44, 13.5, 16, 19, 9],
  lg: [52, 15, 18, 23, 10],
}
/** Converts a px metric to rem at the 16 px base, so the pill follows the root font size. */
const rem = (px: number) => `${px / 16}rem`
const WOBBLE = { amplitude: 0.4, passes: 3, duration: 420 }
const BELL_BODY = 'M6 16.5V10a6 6 0 0 1 12 0v6.5l1.6 2.3H4.4L6 16.5z'

const passOffset = (k: number, passes: number) => 1 - Math.pow(1 - (k + 2 / 3) / (passes + 1), WARP)
const ringKeyframes = (from: number, amplitude: number, passes: number, decay: number): Keyframe[] => {
  const ease = easingToken('standard')
  const frames: Keyframe[] = [{ transform: `rotate(${from}deg)`, offset: 0, easing: ease }]
  for (let k = 0; k < passes; k++) {
    const angle = amplitude * Math.pow(1 - k / passes, decay) * (k % 2 ? 1 : -1)
    frames.push({ transform: `rotate(${angle.toFixed(2)}deg)`, offset: passOffset(k, passes), easing: ease })
  }
  frames.push({ transform: 'rotate(0deg)', offset: 1 })
  return frames
}
const liveAngle = (el: Element) => {
  const tf = getComputedStyle(el).transform
  if (!tf || tf === 'none') return 0
  const m = new DOMMatrix(tf)
  return (Math.atan2(m.b, m.a) * 180) / Math.PI
}

const inner = ref(props.defaultPressed)
const on = computed(() => props.pressed ?? inner.value)
const reduce = useReducedMotion()
const pressed = ref(false)

const glyphRef = ref<HTMLSpanElement | null>(null)
const clapperRef = ref<HTMLSpanElement | null>(null)
const waveLeft = ref<SVGSVGElement | null>(null)
const waveRight = ref<SVGSVGElement | null>(null)
const offRef = ref<HTMLSpanElement | null>(null)
const onRef = ref<HTMLSpanElement | null>(null)

let lastInput: 'pointer' | 'keyboard' = 'pointer'
let pending: 'pointer' | 'keyboard' | null = null
let spring: AnimationPlaybackControls | null = null
let prevCount = props.count

const sizeValues = computed(() => SIZES[props.size] ?? SIZES.md)

const t = useMotionValue(on.value ? 1 : 0)
const wOff = ref(0)
const wOn = ref(0)
const clip = ref('0px')
const updateClip = () => {
  const v = t.get()
  const a = wOff.value
  const b = wOn.value
  clip.value = `${Math.max(a, b) - (a + (b - a) * v)}px`
}
const offT = t.on('change', updateClip)
watch([wOff, wOn], updateClip)

let widthObserver: ResizeObserver | null = null

const measureWidths = () => {
  if (offRef.value) wOff.value = offRef.value.offsetWidth
  if (onRef.value) wOn.value = onRef.value.offsetWidth
}

const setupWidthObserver = () => {
  widthObserver?.disconnect()
  measureWidths()
  if (typeof ResizeObserver !== 'undefined') {
    widthObserver = new ResizeObserver(measureWidths)
    if (offRef.value) widthObserver.observe(offRef.value)
    if (onRef.value) widthObserver.observe(onRef.value)
  }
  if (typeof document !== 'undefined') document.fonts?.ready.then(measureWidths)
}

onMounted(() => setupWidthObserver())
onUnmounted(() => {
  widthObserver?.disconnect()
  spring?.stop()
  offT()
})
watch(
  () => [props.offLabel, props.onLabel, props.size],
  () => setupWidthObserver(),
  { flush: 'post' },
)

const swing = (amplitude: number, passes: number, duration: number) => {
  const el = glyphRef.value
  if (!el || typeof el.animate !== 'function') return
  el.getAnimations().forEach((a) => a.cancel())
  el.animate(ringKeyframes(liveAngle(el), amplitude, passes, props.ringDecay), { duration, easing: 'linear' })
  const c = clapperRef.value
  if (c && typeof c.animate === 'function') {
    c.getAnimations().forEach((a) => a.cancel())
    c.animate(ringKeyframes(liveAngle(c), amplitude * 1.6, passes, props.ringDecay), {
      duration,
      delay: 70,
      easing: 'linear',
    })
  }
  if (!props.waves) return
  for (let k = 0; k < passes; k++) {
    const side = k % 2 ? waveRight.value : waveLeft.value
    if (!side || typeof side.animate !== 'function') continue
    const strength = Math.pow(1 - k / passes, props.ringDecay)
    side.animate(
      [
        { opacity: 0, transform: 'scale(0.55)' },
        { opacity: 0.9 * strength, offset: 0.3 },
        { opacity: 0, transform: 'scale(1.25)' },
      ],
      { duration: 380, delay: passOffset(k, passes) * duration, easing: 'linear' },
    )
  }
}

watch(on, () => {
  const pointer = pending === 'pointer' && !reduce.value
  pending = null
  spring?.stop()
  if (pointer) spring = animate(t, on.value ? 1 : 0, { ...SPRING_UI, bounce: props.revealBounce })
  else t.jump(on.value ? 1 : 0)
  if (on.value && pointer) swing(props.ringAmplitude, props.ringPasses, props.ringDuration)
})

watch(
  () => props.count,
  () => {
    const was = prevCount
    prevCount = props.count
    if (props.count > was && on.value && !reduce.value) {
      swing(props.ringAmplitude * WOBBLE.amplitude, WOBBLE.passes, WOBBLE.duration)
    }
  },
)

const toggle = () => {
  if (props.disabled) return
  pending = lastInput
  const wasOn = on.value
  if (props.pressed === undefined) inner.value = !wasOn
  emit('change', !wasOn)
}
const press = (e: PointerEvent) => {
  lastInput = 'pointer'
  if (e.button === 0 && !props.disabled) pressed.value = true
}
const release = () => {
  pressed.value = false
}
const key = (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') lastInput = 'keyboard'
}

const showBadge = computed(() => props.badge && on.value && props.count > 0)
const badgeText = computed(() => (props.count > 9 ? '9+' : String(props.count)))
// The accessible name includes the visible text (WCAG 2.5.3 Label in Name): the current state's
// label on its own (or `label` plus that label when `label` does not already contain it), and the
// badge number while the badge shows.
const currentLabel = computed(() => (on.value ? props.onLabel : props.offLabel))
const accessibleName = computed(() => {
  const custom = props.label
  const base = custom ? (custom.includes(currentLabel.value) ? custom : `${custom}: ${currentLabel.value}`) : currentLabel.value
  return showBadge.value ? `${base}, ${badgeText.value}` : base
})
const iconSize = computed(() => sizeValues.value[2])

const rootStyle = computed(
  () =>
    ({
      '--bt-clip': clip.value,
      '--bt-color': props.color,
      '--bt-bg': props.background,
      '--bt-on-color': props.onColor,
      '--bt-on-bg': props.onBackground,
      '--bt-badge': props.badgeColor,
      '--bt-badge-ink': props.badgeTextColor,
      '--bt-radius': rem(props.radius),
      '--bt-fade': `${props.crossfadeMs}ms`,
      '--bt-pivot': `${props.ringPivot}%`,
      '--bt-h': rem(sizeValues.value[0]),
      '--bt-fs': rem(sizeValues.value[1]),
      '--bt-icon': rem(sizeValues.value[2]),
      '--bt-px': rem(sizeValues.value[3]),
      '--bt-gap': rem(sizeValues.value[4]),
    }) as unknown as CSSProperties & Record<string, unknown>,
)
</script>

<template>
  <motion.span
    class="bell"
    :class="[className, attrs.class]"
    :data-on="on ? 'true' : 'false'"
    :data-disabled="disabled ? '' : undefined"
    :data-pressed="pressed ? '' : undefined"
    :style="[rootStyle, attrs.style]"
  >
    <button
      type="button"
      class="bell-button"
      v-bind="buttonAttrs"
      :aria-pressed="on"
      :aria-label="accessibleName"
      :disabled="disabled"
      @pointerdown="press"
      @pointerup="release"
      @pointercancel="release"
      @pointerleave="release"
      @keydown="key"
      @click="toggle"
    >
      <span class="labels" aria-hidden="true">
        <span ref="offRef" class="label-off">{{ offLabel }}</span>
        <span ref="onRef" class="label-on">{{ onLabel }}</span>
      </span>{{ ' ' }}
      <span class="icon-wrap" aria-hidden="true">
        <span ref="glyphRef" class="glyph">
          <svg
            v-if="clapper"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path :d="BELL_BODY" />
            <path d="M12 2.5V4" />
          </svg>
          <slot v-else name="icon">
            <HugeiconsIcon :icon="Notification03Icon" :size="iconSize" :stroke-width="2" />
          </slot>
        </span>
        <span v-if="clapper" ref="clapperRef" class="clapper">
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="20.4" r="1.7" fill="currentColor" />
          </svg>
        </span>
        <template v-if="waves">
          <svg ref="waveLeft" class="wave wave-left" viewBox="0 0 14 14">
            <path d="M14 8a6 6 0 0 0-6 6" />
            <path d="M14 4A10 10 0 0 0 4 14" />
          </svg>
          <svg ref="waveRight" class="wave wave-right" viewBox="0 0 14 14">
            <path d="M0 8a6 6 0 0 1 6 6" />
            <path d="M0 4a10 10 0 0 1 10 10" />
          </svg>
        </template>
        <span v-if="badge" class="badge" :data-show="showBadge ? '' : undefined">
          <span :key="count" class="badge-count">{{ badgeText }}</span>
        </span>
      </span>
    </button>
  </motion.span>
</template>

<style scoped>
.bell {
  position: relative;
  display: inline-grid;
  grid-template-columns: minmax(0, max-content);
  max-width: 100%;
  min-width: 0;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  transition: transform var(--duration-quick) var(--ease-standard);
}
.bell[data-disabled] {
  opacity: 0.55;
}
.bell[data-pressed] {
  transform: scale(0.97);
}
.bell[data-disabled][data-pressed] {
  transform: none;
}

.bell-button {
  display: inline-flex;
  grid-area: 1 / 1;
  align-items: center;
  gap: var(--bt-gap);
  box-sizing: border-box;
  min-height: var(--bt-h);
  max-width: 100%;
  min-width: 0;
  margin: 0;
  padding: 0.125rem var(--bt-px);
  border: 0;
  border-radius: var(--bt-radius);
  background: var(--bt-bg);
  color: var(--bt-color);
  font-family: inherit;
  font-size: var(--bt-fs);
  font-weight: var(--font-weight-medium);
  line-height: 1;
  letter-spacing: 0.01em;
  white-space: normal;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  outline: none;
  clip-path: inset(0 var(--bt-clip, 0px) 0 0 round var(--bt-radius));
  transition:
    background-color var(--bt-fade) var(--ease-standard),
    color var(--bt-fade) var(--ease-standard);
}
.bell[data-on='true'] .bell-button {
  background: var(--bt-on-bg);
  color: var(--bt-on-color);
}
.bell-button:disabled {
  cursor: default;
}
.bell-button:focus-visible {
  outline: var(--stroke-focus) solid var(--color-accent-ink);
  outline-offset: 2px;
}
@media (hover: hover) and (pointer: fine) {
  .bell-button:enabled:hover {
    background: color-mix(in srgb, var(--bt-color) 6%, var(--bt-bg));
  }
  .bell[data-on='true'] .bell-button:enabled:hover {
    background: color-mix(in srgb, var(--bt-on-color) 6%, var(--bt-on-bg));
  }
}

.icon-wrap {
  position: relative;
  order: -1;
  display: inline-grid;
  flex: none;
  width: var(--bt-icon);
  height: var(--bt-icon);
}
.glyph {
  display: inline-grid;
  grid-area: 1 / 1;
  place-items: center;
  width: var(--bt-icon);
  height: var(--bt-icon);
  transform-origin: 50% var(--bt-pivot);
}
.glyph :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
}
.clapper {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transform-origin: 50% var(--bt-pivot);
}
.clapper svg {
  display: block;
  width: 100%;
  height: 100%;
}

.wave {
  position: absolute;
  top: -0.1875rem;
  width: 0.875rem;
  height: 0.875rem;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 1.6;
  opacity: 0;
  pointer-events: none;
}
.wave-left {
  right: calc(100% - 0.125rem);
  transform-origin: bottom right;
}
.wave-right {
  left: calc(100% - 0.125rem);
  transform-origin: bottom left;
}

.badge {
  position: absolute;
  top: -0.375rem;
  right: -0.4375rem;
  box-sizing: border-box;
  display: grid;
  place-items: center;
  min-width: 0.875rem;
  height: 0.875rem;
  padding: 0 0.1875rem;
  border-radius: 0.4375rem;
  background: var(--bt-badge);
  color: var(--bt-badge-ink);
  font-size: 0.59375rem;
  font-weight: var(--font-weight-semibold);
  line-height: 1;
  pointer-events: none;
  opacity: 0;
  transform: translateY(0.3125rem) scale(0.6);
  transition:
    transform var(--duration-quick) var(--ease-standard),
    opacity var(--duration-quick) var(--ease-standard);
}
.badge[data-show] {
  opacity: 1;
  transform: translateY(0) scale(1);
  transition:
    transform var(--duration-standard) var(--ease-standard),
    opacity var(--duration-instant) var(--ease-standard);
}
.badge-count {
  display: block;
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity var(--duration-exit) var(--ease-standard),
    transform var(--duration-exit) var(--ease-standard);
}
@starting-style {
  .badge-count {
    opacity: 0;
    transform: translateY(0.3125rem);
  }
}

.labels {
  display: inline-grid;
  grid-template-columns: minmax(0, max-content);
  align-items: center;
  min-width: 0;
  max-width: 100%;
  line-height: 1.125rem;
}
.label-off,
.label-on {
  grid-area: 1 / 1;
  justify-self: start;
  align-self: center;
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
  text-wrap: balance;
  opacity: 0;
  filter: blur(2px);
  transition:
    opacity var(--bt-fade) var(--ease-standard),
    filter var(--bt-fade) var(--ease-standard);
}
.bell[data-on='false'] .label-off,
.bell[data-on='true'] .label-on {
  opacity: 1;
  filter: none;
}

@media (prefers-reduced-motion: reduce) {
  .bell,
  .bell[data-pressed] {
    transition: none;
    transform: none;
  }
  .badge,
  .badge[data-show] {
    transform: none;
    transition: opacity var(--duration-quick) var(--ease-standard);
  }
  .badge-count {
    transform: none;
    transition: opacity var(--duration-quick) var(--ease-standard);
  }
  .label-off,
  .label-on {
    filter: none;
    transition: opacity var(--bt-fade) var(--ease-standard);
  }
}
</style>
