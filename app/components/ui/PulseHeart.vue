<script setup lang="ts">
import { FavouriteIcon, StarIcon, ThumbsUpIcon } from '@hugeicons/core-free-icons'
import { computed, onUnmounted, ref, watch, type CSSProperties } from 'vue'

// A like button with the Vue Bits PulseHeart behavior: a heart, star or thumb (or its `icon` slot)
// that swells on a like with a little overshoot, the pill beats in and the count rolls like an
// odometer. `liked`/`defaultLiked` work controlled or uncontrolled; `@change` carries the next
// liked state and the next count. The accessible name says "Like, 12" (or just the label when the
// count is hidden) and `aria-pressed` says whether it is lit. Colours default to the theme's
// tokens (`accent` liked, `ink-faint` idle, `surface-raised` pill, `ink` text) and every one can
// be overridden. Reduce Motion flips the state at once, without the pointer animation. A coarse
// pointer gets at least a 44 px target.
export type PulseHeartIcon = 'heart' | 'star' | 'thumb'

const props = withDefaults(
  defineProps<{
    /** Whether it is liked (controlled); leave undefined for `defaultLiked`. */
    liked?: boolean
    /** Initial state when `liked` is not given. Default: `false`. */
    defaultLiked?: boolean
    /** The count shown beside it (and in its accessible name). Default: 0. */
    count?: number
    /** Show the count beside the glyph. Default: `true`. */
    showCount?: boolean
    /** Which glyph to draw: `heart`, `star` or `thumb`. Default: `heart`. */
    icon?: PulseHeartIcon
    /** Draw an outline when unliked (`false` fills the glyph always). Default: `true`. */
    idleOutline?: boolean
    /** Glyph size in px (also scales the pill and the count). Default: 40. */
    size?: number
    /** Pill corner radius in px. Default: 32. */
    corner?: number
    /** Liked colour; default theme token `--color-accent`. */
    likedColor?: string
    /** Unliked outline colour; default theme token `--color-ink-faint`. */
    idleColor?: string
    /** Pill background; default theme token `--color-surface-raised`. */
    pillColor?: string
    /** Count and contrast colour; default theme token `--color-ink`. */
    textColor?: string
    /** Pop animation length in ms. Default: 560. */
    duration?: number
    /** Smallest glyph scale the pop shrinks to, 0–1. Default: 0.3. */
    dotSize?: number
    /** Overshoot amount of the pop's back curve. Default: 1.7. */
    overshoot?: number
    /** Percentage the pill beats in by while the glyph pops. Default: 3. */
    beat?: number
    /** Count roll length in ms. Default: 350. */
    rollDuration?: number
    /** Disabled, and dimmed. Default: `false`. */
    disabled?: boolean
    /** Accessible name without the count; the count is appended after a comma. Default: `Like`. */
    label?: string
    /** Extra class on the button. Default: none. */
    className?: string
  }>(),
  {
    liked: undefined,
    defaultLiked: false,
    count: 0,
    showCount: true,
    icon: 'heart',
    idleOutline: true,
    size: 40,
    corner: 32,
    likedColor: 'var(--color-accent)',
    idleColor: 'var(--color-ink-faint)',
    pillColor: 'var(--color-surface-raised)',
    textColor: 'var(--color-ink)',
    duration: 560,
    dotSize: 0.3,
    overshoot: 1.7,
    beat: 3,
    rollDuration: 350,
    disabled: false,
    label: 'Like',
    className: '',
  },
)

const emit = defineEmits<{ change: [liked: boolean, count: number] }>()

type IconData = readonly (readonly [string, { readonly [key: string]: string | number }])[]
type Roll = { a: string; b: string; at: number; up: boolean }
type Cell = { ch: string } | { top: string; bottom: string }

const OUT = 0.4
const ICONS: Record<PulseHeartIcon, IconData> = {
  heart: FavouriteIcon as IconData,
  star: StarIcon as IconData,
  thumb: ThumbsUpIcon as IconData,
}

const back = (k: number, c: number) => {
  const u = k - 1
  return 1 + (c + 1) * u ** 3 + c * u ** 2
}
const swellOf = (t: number, c: number) =>
  t <= 0 ? 0 : t < OUT ? 1 - (1 - t / OUT) ** 3 : 1 - back((t - OUT) / (1 - OUT), c)
const format = (n: number) => new Intl.NumberFormat().format(n)
const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const controlled = computed(() => props.liked !== undefined)
const inner = ref(props.defaultLiked)
const total = ref(props.count)
const liked = computed(() => (controlled.value ? !!props.liked : inner.value))
const shown = ref({ liked: liked.value, count: props.count })
const roll = ref<Roll | null>(null)
const pressed = ref(false)

const rootRef = ref<HTMLButtonElement | null>(null)
const pillRef = ref<HTMLSpanElement | null>(null)
const heartRef = ref<HTMLSpanElement | null>(null)
const glyphRef = ref<SVGGElement | null>(null)
const roller: { el: HTMLSpanElement | null } = { el: null }
let raf = 0
let rollTimer: ReturnType<typeof setTimeout> | undefined
let viaPointer = false
let shownNow = shown.value
const setRoller = (el: unknown) => {
  roller.el = el as HTMLSpanElement | null
}

watch(
  () => props.count,
  (c) => (total.value = c),
)

watch(
  [liked, total],
  () => {
    if (raf) return
    if (shownNow.liked === liked.value && shownNow.count === total.value) return
    shownNow = { liked: liked.value, count: total.value }
    shown.value = shownNow
  },
  { flush: 'post' },
)

watch(
  shown,
  () => {
    const root = rootRef.value
    if (!root || root.dataset.instant === undefined) return
    root.getBoundingClientRect()
    delete root.dataset.instant
  },
  { flush: 'post' },
)

watch(
  roll,
  (next) => {
    const el = roller.el
    if (!el || !next) return
    el.style.transition = 'none'
    el.style.transform = `translateY(${next.up ? '0' : '-1em'})`
    el.getBoundingClientRect()
    el.style.transition = ''
    el.style.transform = `translateY(${next.up ? '-1em' : '0'})`
  },
  { flush: 'post' },
)

onUnmounted(() => {
  if (raf) cancelAnimationFrame(raf)
  clearTimeout(rollTimer)
})

const startRoll = (from: number, to: number) => {
  if (from === to) return
  const a = format(from)
  const b = format(to)
  const changed = a.length === b.length ? [...b].flatMap((ch, i) => (ch !== a[i] ? [i] : [])) : []
  roll.value = { a, b, at: changed.length === 1 ? changed[0] : -1, up: to > from }
  clearTimeout(rollTimer)
  rollTimer = setTimeout(() => (roll.value = null), props.rollDuration)
}

const run = (nextLiked: boolean, nextCount: number) => {
  const root = rootRef.value
  const heart = heartRef.value
  const pill = pillRef.value
  if (!root || !heart || !pill) return
  const glyph = glyphRef.value
  root.dataset.running = ''
  let swapped = false
  let prev = 0
  const t0 = performance.now()
  const tick = (now: number) => {
    const { duration: D, dotSize: dot, overshoot: c, beat: B } = props
    const t = Math.min(1, (now - t0) / D)
    const step = prev ? now - prev : 1000 / 60
    prev = now
    const s = swellOf(t, c)
    const k = 1 - (1 - dot) * s
    if (glyph) glyph.setAttribute('transform', `translate(12 12) scale(${k}) translate(-12 -12)`)
    else heart.style.transform = `scale(${k})`
    pill.style.transform = `scale(${1 - (B / 100) * s})`
    if (!swapped && t + step / 2 / D >= OUT) {
      swapped = true
      root.dataset.liked = String(nextLiked)
      startRoll(shownNow.count, nextCount)
      shownNow = { liked: nextLiked, count: nextCount }
      shown.value = shownNow
    }
    if (t < 1) {
      raf = requestAnimationFrame(tick)
      return
    }
    raf = 0
    if (glyph) glyph.removeAttribute('transform')
    heart.style.transform = ''
    pill.style.transform = ''
    delete root.dataset.running
    if (liked.value !== shownNow.liked || total.value !== shownNow.count) {
      shownNow = { liked: liked.value, count: total.value }
      shown.value = shownNow
    }
  }
  raf = requestAnimationFrame(tick)
}

const handlePointerDown = (e: PointerEvent) => {
  if (e.button !== 0 || props.disabled) return
  viaPointer = true
  if (!reducedMotion()) pressed.value = true
}
const handlePointerUp = () => {
  pressed.value = false
}
const handlePointerCancel = () => {
  viaPointer = false
  handlePointerUp()
}
const handleKeyDown = () => {
  viaPointer = false
}
const handleClick = (e: MouseEvent) => {
  if (props.disabled || raf) return
  const pointer = viaPointer && e.detail !== 0
  viaPointer = false
  pressed.value = false
  const nextLiked = !liked.value
  const nextCount = total.value + (nextLiked ? 1 : -1)
  if (!controlled.value) inner.value = nextLiked
  total.value = nextCount
  emit('change', nextLiked, nextCount)
  if (pointer && !reducedMotion()) run(nextLiked, nextCount)
  else if (rootRef.value) rootRef.value.dataset.instant = ''
}

const paths = computed(() => ICONS[props.icon] || ICONS.heart)
const text = computed(() => format(shown.value.count))
const cells = computed<Cell[]>(() => {
  const r = roll.value
  if (!r) return [...text.value].map((ch) => ({ ch }))
  if (r.at === -1) return [{ top: r.up ? r.a : r.b, bottom: r.up ? r.b : r.a }]
  return [...r.b].map((ch, i) => (i === r.at ? { top: r.up ? r.a[i]! : ch, bottom: r.up ? ch : r.a[i]! } : { ch }))
})

const rootStyle = computed(
  () =>
    ({
      '--ph-size': `${props.size}px`,
      '--ph-corner': `${props.corner}px`,
      '--ph-pill': props.pillColor,
      '--ph-idle': props.idleColor,
      '--ph-liked': props.likedColor,
      '--ph-text': props.textColor,
      '--ph-roll': `${props.rollDuration}ms`,
      '--ph-stroke': `${(1.5 * props.size) / 24}px`,
    }) as CSSProperties,
)
</script>

<template>
  <button
    ref="rootRef"
    type="button"
    class="pulse"
    :class="className"
    :style="rootStyle"
    :aria-pressed="liked"
    :disabled="disabled"
    :data-liked="String(shown.liked)"
    :data-solid="idleOutline ? undefined : ''"
    :data-no-count="showCount ? undefined : ''"
    :data-pressed="pressed || undefined"
    @pointerdown="handlePointerDown"
    @pointerup="handlePointerUp"
    @pointerleave="handlePointerUp"
    @pointercancel="handlePointerCancel"
    @keydown="handleKeyDown"
    @click="handleClick"
  >
    <span ref="pillRef" class="pill">
      <span ref="heartRef" class="glyph" aria-hidden="true">
        <slot name="icon">
          <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <g ref="glyphRef">
              <path
                v-for="[, attrs] in paths"
                :key="String(attrs.key)"
                :d="String(attrs.d)"
                vector-effect="non-scaling-stroke"
              />
            </g>
          </svg>
        </slot>
      </span>
      <span v-if="showCount" class="count" aria-hidden="true">
        <template v-for="(cell, i) in cells" :key="'ch' in cell ? `c${i}` : `r${i}`">
          <span v-if="'ch' in cell">{{ cell.ch }}</span>
          <span v-else class="roll">
            <span :ref="setRoller" class="roller">
              <span>{{ cell.top }}</span>
              <span>{{ cell.bottom }}</span>
            </span>
          </span>
        </template>
      </span>
      <span class="sr-only">{{ showCount ? `${label}, ${format(total)}` : label }}</span>
    </span>
  </button>
</template>

<style scoped>
.pulse {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--ph-corner);
  background: transparent;
  color: var(--ph-text);
  font-family: inherit;
  cursor: pointer;
  user-select: none;
  touch-action: manipulation;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  outline: none;
  transition: transform var(--duration-quick) var(--ease-standard);
}
.pulse:disabled {
  opacity: 0.55;
  cursor: default;
}
.pulse[data-pressed] {
  transform: scale(0.97);
}
.pulse:focus-visible {
  outline: var(--stroke-focus) solid color-mix(in srgb, var(--ph-liked) 60%, transparent);
  outline-offset: 3px;
}
@media (pointer: coarse) {
  .pulse {
    min-width: var(--size-touch);
    min-height: var(--size-touch);
  }
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--ph-size) * 0.25);
  padding: calc(var(--ph-size) * 0.3);
  padding-inline-end: calc(var(--ph-size) * 0.4);
  border-radius: var(--ph-corner);
  background: var(--ph-pill);
  transform-origin: center;
}
.pulse[data-no-count] .pill {
  padding-inline-end: calc(var(--ph-size) * 0.3);
}
@media (prefers-contrast: more) {
  .pill {
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ph-text) 25%, transparent);
  }
}

.glyph {
  display: block;
  width: var(--ph-size);
  height: var(--ph-size);
  color: var(--ph-idle);
  transform-origin: center;
  transition: color var(--duration-quick) var(--ease-standard);
}
.glyph :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  fill: none;
  stroke: currentColor;
  stroke-width: var(--ph-stroke);
  stroke-linecap: round;
  stroke-linejoin: round;
}
.pulse[data-liked='true'] .glyph,
.pulse[data-solid] .glyph {
  color: var(--ph-liked);
}
.pulse[data-liked='true'] .glyph :deep(svg),
.pulse[data-solid] .glyph :deep(svg) {
  fill: currentColor;
}
.pulse[data-instant] .glyph,
.pulse[data-running] .glyph {
  transition: none;
}
@media (hover: hover) and (pointer: fine) {
  .pulse:not(:disabled):hover[data-liked='false'] .glyph {
    color: color-mix(in srgb, var(--ph-idle) 45%, var(--ph-liked));
  }
}

.count {
  display: inline-flex;
  color: var(--ph-text);
  font-size: calc(var(--ph-size) * 0.5);
  font-weight: var(--font-weight-semibold);
  font-variant-numeric: tabular-nums;
  line-height: 1;
  letter-spacing: -0.1px;
}
.count > span {
  display: block;
  height: 1em;
}
.roll {
  position: relative;
  display: inline-flex;
  overflow: hidden;
}
.roller {
  display: flex;
  flex-direction: column;
  transition: transform var(--ph-roll) var(--ease-standard);
}
.roller > span {
  display: block;
  height: 1em;
  line-height: 1;
}

@media (prefers-reduced-motion: reduce) {
  .pulse,
  .glyph,
  .roller {
    transition: none;
  }
  .pulse[data-pressed] {
    transform: none;
  }
}
</style>
