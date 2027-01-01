/**
 * Pure geometry, colour and spring helpers behind `UiSlideCommit` (Vue Bits SlideCommit).
 * The interaction itself lives in the component; these are the pieces worth holding to
 * exact numbers in a Node test: the travel maths, the YIQ contrast rule for hex overrides,
 * the token pairings for CSS variables, and the Vue Bits spring constants.
 */

/** Inner padding between the track and the handle, in px (Vue Bits' 4). */
export const SLIDE_COMMIT_PAD = 4
/** Maximum horizontal squash while pulling the handle back past the track's left edge. */
export const SLIDE_COMMIT_SQUASH_MAX = 0.08
export const SLIDE_COMMIT_SQUASH_DIV = 110
/** Hover swell on a fine pointer (mouse only). */
export const SLIDE_COMMIT_SWELL = 1.03
/** The handle waits at least this long on a promise before resolving or rejecting, in ms. */
export const SLIDE_COMMIT_MIN_PENDING = 300
/** Spring mass shared by the commit and return springs. */
export const SLIDE_COMMIT_MASS = 0.9
/** Default width in px (Vue Bits' 280), used before a CSS width is measured. */
export const SLIDE_COMMIT_WIDTH = 280

export type SlideCommitRgb = [number, number, number]

export const clampSlideCommit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Root width CSS: numbers are px (Vue Bits' numeric width), strings may be any CSS length (`100%`). */
export function slideCommitWidthCss(width: number | string | undefined, block = false): string {
  if (block) return '100%'
  if (typeof width === 'number' && Number.isFinite(width)) return `${width}px`
  const value = typeof width === 'string' ? width.trim() : ''
  if (!value) return `${SLIDE_COMMIT_WIDTH}px`
  return /^\d+(?:\.\d+)?$/.test(value) ? `${value}px` : value
}

export interface SlideCommitGeometry {
  /** Drawn handle diameter (height less the track's inner padding), px. */
  gripSize: number
  /** Inner track width between the paddings, px. */
  inner: number
  /** Usable handle travel (inner width less the handle), px. */
  travel: number
  /** Track corner radius clamped to the track height, px. */
  corner: number
  /** Handle/capsule corner radius (corner less padding), px. */
  gripR: number
}

/**
 * Geometry from the actual rendered track width. With a numeric width equal to Vue Bits' width
 * this gives the exact Vue Bits numbers; with `width="100%"` it follows the measured track so
 * the handle reaches 100 % at the real right edge.
 */
export function slideCommitGeometry(width: number, height: number, radius: number): SlideCommitGeometry {
  const gripSize = Math.max(0, height - SLIDE_COMMIT_PAD * 2)
  const inner = Math.max(0, width - SLIDE_COMMIT_PAD * 2)
  const travel = Math.max(1, inner - gripSize)
  const corner = clampSlideCommit(radius, 0, height / 2)
  const gripR = Math.max(0, corner - SLIDE_COMMIT_PAD)
  return { gripSize, inner, travel, corner, gripR }
}

/** Vue Bits' `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()` and `rgba()` parser (rgba alpha ignored, as in the source). */
export function parseSlideCommitColor(input: string): SlideCommitRgb | null {
  const value = input.trim()
  if (value.startsWith('#')) {
    let hex = value.slice(1)
    if (hex.length === 3 || hex.length === 4) hex = [...hex.slice(0, 3)].map((ch) => ch + ch).join('')
    else if (hex.length === 6 || hex.length === 8) hex = hex.slice(0, 6)
    else return null
    if (!/^[0-9a-f]+$/i.test(hex)) return null
    const n = parseInt(hex, 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const match = /^rgba?\(\s*([\d.]+%?)[,\s]+([\d.]+%?)[,\s]+([\d.]+%?)(?:[,/\s]+[\d.]+%?)?\s*\)$/i.exec(value)
  if (!match) return null
  const channel = (raw: string) => (raw.endsWith('%') ? (parseFloat(raw) / 100) * 255 : parseFloat(raw))
  const rgb = [channel(match[1]!), channel(match[2]!), channel(match[3]!)] as SlideCommitRgb
  if (rgb.some((part) => !Number.isFinite(part))) return null
  return rgb.map((part) => clampSlideCommit(part, 0, 255)) as SlideCommitRgb
}

/** Background tokens whose readable foreground is the dark/light `--color-ink`. */
const INK_ON_TOKENS = [
  '--color-surface',
  '--color-surface-raised',
  '--color-surface-sheet',
  '--color-fill',
  '--color-fill-strong',
  '--color-glass',
  '--color-on-ink',
]
/** Background tokens whose readable foreground is the contrasting `--color-on-ink`. */
const ON_INK_TOKENS = [
  '--color-ink',
  '--color-ink-muted',
  '--color-ink-faint',
  '--color-accent',
  '--color-accent-ink',
  '--color-success',
  '--color-error',
]

/**
 * The readable foreground for a slide-commit fill. Hex/rgb colours use Vue Bits' YIQ rule
 * (`#111111` on light, `#ffffff` on dark); CSS variables use the matching theme token pair
 * so paper and night both stay legible, falling back to `--color-on-ink`.
 */
export function slideCommitOnColor(color: string, fallback = 'var(--color-on-ink)'): string {
  const rgb = parseSlideCommitColor(color)
  if (rgb) {
    const yiq = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000
    return yiq >= 128 ? '#111111' : '#ffffff'
  }
  const token = /^var\(\s*(--[\w-]+)/.exec(color.trim())?.[1]
  if (token) {
    if (INK_ON_TOKENS.includes(token)) return 'var(--color-ink)'
    if (ON_INK_TOKENS.includes(token)) return 'var(--color-on-ink)'
  }
  return fallback
}

/** Vue Bits' velocity from the last drag samples, px/s (samples are `[time, x]`). */
export function slideCommitVelocity(hist: readonly (readonly [number, number])[]): number {
  if (hist.length < 2) return 0
  const [t0, x0] = hist[0]!
  const [t1, x1] = hist[hist.length - 1]!
  return ((x1 - x0) / Math.max(1, t1 - t0)) * 1000
}

/** How far along the track the handle is, 0–100. */
export function slideCommitPercent(x: number, travel: number): number {
  if (travel <= 0) return 0
  return Math.round((clampSlideCommit(x, 0, travel) / travel) * 100)
}

export interface SlideCommitSpring {
  stiffness: number
  damping: number
  mass: number
}

/** Vue Bits' spring constants: stiffness 260–900 by `speed`, critical damping reduced by `returnBounce` on the way home. */
export function slideCommitSpring(speed: number, returnBounce: number, home = false): SlideCommitSpring {
  const stiffness = 260 + (clampSlideCommit(speed, 0, 100) / 100) * 640
  const critical = 2 * Math.sqrt(stiffness * SLIDE_COMMIT_MASS)
  const damping = critical * (home ? 1 - clampSlideCommit(returnBounce, 0, 0.5) : 1)
  return { stiffness, damping, mass: SLIDE_COMMIT_MASS }
}
