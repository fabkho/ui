<script setup lang="ts">
import { Tick02Icon } from '@hugeicons/core-free-icons'
import { animate, motionValue, useReducedMotion, type AnimationPlaybackControls } from 'motion-v'
import { computed, onMounted, onUnmounted, onUpdated, ref, watch, watchPostEffect, type CSSProperties } from 'vue'

// A consent or a choice that is ticked (added for Bookretreats; the check of Libellus' import
// shelves as a component), now with the Vue Bits SpringCheck motion: the fill swells from the
// box's centre, the tick draws, the words can take a strike rule that lags behind, and the box
// presses in. The native checkbox lies over the drawn box, so assistive technology and a test
// tick it as usual, Space ticks, Enter ticks (added here), and attributes (data-testid, required,
// …) go to it. The words are the default slot (they may hold a link). The row is at least 44 px.
//
// `v-model` is the boolean state (the Vue Bits `checked`/`defaultChecked` pair is this model).
// Colours default to the theme's tokens (`ink-muted`, `accent`, `on-ink`) and can be overridden
// per instance; the geometry and motion defaults are Vue Bits' SpringCheck (`boxSize` 28,
// `boxRadius` 9, `fontSize` 18, `bounce` 0.2, `strikeLag` 0.12, `strike` left). `doneOpacity`
// defaults to 1 rather than 0.42 so checked copy keeps WCAG AA contrast; lower it for a
// decorative done state. Reduce Motion jumps straight to the new state and skips the press scale.
// The strike rule is an overlay decoration (pointer-events none), so links in the slot keep
// working. UiCheckList passes `strike="none"` to keep its selection rows unstruck.
defineOptions({ inheritAttrs: false })

export type StrikeSide = 'left' | 'center' | 'right' | 'none'

const props = withDefaults(
  defineProps<{
    /** Centre the box on the row's height (a row with a face beside the words) instead of at the first line. Default: `false`. */
    center?: boolean
    /** Fallback words when the default slot is empty. Default: none. */
    label?: string
    /** Tick box size in px. Default: 28. */
    boxSize?: number
    /** Tick box corner radius in px. Default: 9. */
    boxRadius?: number
    /** Label font size in px (also scales the strike rule). Default: 18. */
    fontSize?: number
    /** Spring bounciness, 0–1 (0 is critically damped). Default: 0.2. */
    bounce?: number
    /** How far into the tick the strike rule waits before drawing, 0–1. Default: 0.12. */
    strikeLag?: number
    /** Opacity the words settle at when ticked, 0–1. Default: 1 (keeps full contrast). */
    doneOpacity?: number
    /** Where the strike rule starts from, or `none` for no rule. Default: `left`. */
    strike?: StrikeSide
    /** Ink colour for the words, ring and focus; default theme token `--color-ink-muted`. */
    color?: string
    /** Tick fill colour; default theme token `--color-accent`. */
    fillColor?: string
    /** Tick colour; default theme token `--color-on-ink`. */
    checkColor?: string
    /** Accessible name for the checkbox; without it the label words name it. Default: none. */
    ariaLabel?: string
    /** Extra class on the row. Default: none. */
    className?: string
    /** Disabled, and drawn at half opacity. Default: `false`. */
    disabled?: boolean
  }>(),
  {
    center: false,
    label: '',
    boxSize: 28,
    boxRadius: 9,
    fontSize: 18,
    bounce: 0.2,
    strikeLag: 0.12,
    doneOpacity: 1,
    strike: 'left',
    color: 'var(--color-ink-muted)',
    fillColor: 'var(--color-accent)',
    checkColor: 'var(--color-on-ink)',
    ariaLabel: undefined,
    className: '',
    disabled: false,
  },
)

/** Whether it is ticked (a two-way `modelValue`); the words beside it are the default slot. */
const checked = defineModel<boolean>({ required: true })
const emit = defineEmits<{ change: [checked: boolean] }>()

const VISUAL_DURATION = 0.2
const RULE_END = 0.84
const SWELL = 0.35
const TICK_PATH = String((Tick02Icon as unknown as [string, { d: string }][])[0][1].d)
const ORIGIN: Record<StrikeSide, string> = {
  left: 'left center',
  center: 'center',
  right: 'right center',
  none: 'left center',
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const zetaOf = (bounce: number) =>
  bounce <= 0 ? 1 : -Math.log(bounce) / Math.sqrt(Math.PI ** 2 + Math.log(bounce) ** 2)

const readings = (t: number, doneOpacity: number, strikeLag: number) => {
  const held = clamp01(t)
  return {
    fill: `scale(${Math.max(t, 0)})`,
    box: `scale(${1 + SWELL * Math.max(0, t - 1)})`,
    tickDash: 1 - held,
    word: 1 - (1 - doneOpacity) * held,
    rule: `scaleX(${clamp01((held - strikeLag) / (RULE_END - strikeLag))})`,
  }
}

const on = computed(() => !!checked.value)
const reduce = useReducedMotion()
const t = motionValue(on.value ? 1 : 0)
let viaPointer = false
let instant = false
let controls: AnimationPlaybackControls | null = null
let off: (() => void) | undefined

const boxRef = ref<HTMLSpanElement | null>(null)
const fillRef = ref<HTMLSpanElement | null>(null)
const tickRef = ref<SVGPathElement | null>(null)
const wordRef = ref<HTMLSpanElement | null>(null)
const ruleRef = ref<HTMLSpanElement | null>(null)
const pressed = ref(false)

// The first render (server or client) already shows the state the model is in; after that the
// fill, tick, word and rule follow the spring by hand so the swell never waits on a render.
// The template's `initial` styles only seed SSR and the first paint. A parent re-render patches
// those stale setup-time values back over the imperative DOM, so `onUpdated(write)` puts the
// current spring readings back after every update (including while the parent re-renders with
// the model unchanged).
const initial = readings(on.value ? 1 : 0, props.doneOpacity, props.strikeLag)

const write = () => {
  const r = readings(t.get(), props.doneOpacity, props.strikeLag)
  if (fillRef.value) fillRef.value.style.transform = r.fill
  if (boxRef.value) boxRef.value.style.transform = r.box
  if (tickRef.value) tickRef.value.style.strokeDashoffset = String(r.tickDash)
  if (wordRef.value) wordRef.value.style.opacity = String(r.word)
  if (ruleRef.value) ruleRef.value.style.transform = r.rule
}

watchPostEffect(write)
onMounted(() => {
  off = t.on('change', write)
  write()
})
onUpdated(write)
onUnmounted(() => {
  off?.()
  controls?.stop()
})

watch(
  [on, reduce, () => props.bounce],
  () => {
    const target = on.value ? 1 : 0
    controls?.stop()
    if (reduce.value || instant) {
      instant = false
      t.jump(target)
      return
    }
    if (t.get() === target && t.getVelocity() === 0) return
    controls = animate(t, target, {
      type: 'spring',
      visualDuration: VISUAL_DURATION,
      bounce: 1 - zetaOf(props.bounce),
    })
  },
  { flush: 'post' },
)

const handlePointerDown = (e: PointerEvent) => {
  if (e.button !== 0 || props.disabled) return
  viaPointer = true
  if (!reduce.value) pressed.value = true
}
const handlePointerUp = () => {
  pressed.value = false
}
const handlePointerCancel = () => {
  viaPointer = false
  handlePointerUp()
}
const handleKeyDown = (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') viaPointer = false
}
const handleEnter = (e: KeyboardEvent) => {
  if (props.disabled) return
  e.preventDefault()
  viaPointer = false
  instant = true
  const next = !on.value
  checked.value = next
  emit('change', next)
}
const handleChange = (e: Event) => {
  const next = (e.target as HTMLInputElement).checked
  const wasPointer = viaPointer
  viaPointer = false
  pressed.value = false
  instant = !wasPointer
  checked.value = next
  emit('change', next)
}

const cssVars = computed(() => {
  const ring = props.boxSize >= 24 ? 2 : 1.5
  const gap = Math.min(16, Math.max(8, Math.round(props.boxSize * 0.43)))
  const ruleHeight = Math.max(1.5, Math.round(props.fontSize / 6) / 2)
  return {
    '--sc-ink': props.color,
    '--sc-fill': props.fillColor,
    '--sc-check': props.checkColor,
    '--sc-box': `${props.boxSize}px`,
    '--sc-radius': `${props.boxRadius}px`,
    '--sc-font': `${props.fontSize}px`,
    '--sc-ring': `${ring}px`,
    '--sc-gap': `${gap}px`,
    '--sc-row': `${Math.max(44, props.boxSize + 16)}px`,
    '--sc-rule': `${ruleHeight}px`,
    '--sc-origin': ORIGIN[props.strike] || ORIGIN.left,
  } as CSSProperties
})
</script>

<template>
  <label
    class="ui-check"
    :class="[className, { center }]"
    :style="cssVars"
    :data-pressed="pressed || undefined"
    :data-disabled="disabled || undefined"
    @pointerdown="handlePointerDown"
    @pointerup="handlePointerUp"
    @pointercancel="handlePointerCancel"
    @pointerleave="handlePointerCancel"
    data-no-swipe
  >
    <span class="box-wrap">
      <input
        v-bind="$attrs"
        type="checkbox"
        class="input"
        :checked="checked"
        :disabled="disabled"
        :aria-label="ariaLabel"
        @change="handleChange"
        @keydown="handleKeyDown"
        @keydown.enter="handleEnter"
      />
      <span ref="boxRef" class="box" :style="{ transform: initial.box }" aria-hidden="true">
        <span class="ring" />
        <span ref="fillRef" class="fill" :style="{ transform: initial.fill }" />
        <svg class="tick" viewBox="0 0 24 24">
          <path
            ref="tickRef"
            :d="TICK_PATH"
            pathLength="1"
            stroke-dasharray="1"
            :style="{ strokeDashoffset: String(initial.tickDash) }"
          />
        </svg>
      </span>
    </span>
    <span class="words">
      <span ref="wordRef" class="word" :style="{ opacity: initial.word }"><slot>{{ label }}</slot></span>
      <span v-if="strike !== 'none'" ref="ruleRef" class="rule" :style="{ transform: initial.rule }" aria-hidden="true" />
    </span>
  </label>
</template>

<style scoped>
.ui-check {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: var(--sc-gap);
  min-height: var(--sc-row);
  padding-block: var(--spacing-xs);
  color: var(--sc-ink);
  font-size: var(--sc-font);
  line-height: 1.2;
  letter-spacing: -0.01em;
  text-align: left;
  cursor: pointer;
  user-select: none;
  touch-action: manipulation;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
.ui-check.center {
  align-items: center;
}
.ui-check[data-disabled] {
  cursor: not-allowed;
  opacity: 0.5;
}

.box-wrap {
  position: relative;
  display: block;
  flex: none;
  width: var(--sc-box);
  height: var(--sc-box);
  transform-origin: center;
  transition: transform var(--duration-quick) var(--ease-standard);
}
.ui-check[data-pressed] .box-wrap {
  transform: scale(0.95);
}

.input {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  opacity: 0;
  cursor: inherit;
  appearance: none;
}
.input:disabled {
  cursor: not-allowed;
}
.input:focus-visible + .box {
  outline: var(--stroke-focus) solid var(--color-accent-ink);
  outline-offset: 2px;
}

.box {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: var(--sc-radius);
  transform-origin: center;
}
.ring {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 var(--sc-ring) var(--sc-ink);
  opacity: 0.55;
  transition: opacity var(--duration-quick) var(--ease-standard);
}
@media (hover: hover) and (pointer: fine) {
  .ui-check:not([data-disabled]):hover .ring {
    opacity: 0.85;
  }
}
.fill {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--sc-fill);
  transform-origin: center;
}
.tick {
  position: relative;
  width: 68%;
  height: 68%;
  overflow: visible;
  fill: none;
  stroke: var(--sc-check);
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.words {
  position: relative;
  display: inline-block;
  min-width: 0;
}
.ui-check:not(.center) .words {
  padding-top: max(0px, calc((var(--sc-box) - 1.2em) / 2));
}
.word {
  display: inline-block;
}
.rule {
  position: absolute;
  top: 46%;
  right: 0;
  left: 0;
  height: var(--sc-rule);
  border-radius: 2px;
  background: currentColor;
  pointer-events: none;
  transform-origin: var(--sc-origin);
}

@media (prefers-reduced-motion: reduce) {
  .box-wrap,
  .ring {
    transition: none;
  }
  .ui-check[data-pressed] .box-wrap {
    transform: none;
  }
}
</style>
