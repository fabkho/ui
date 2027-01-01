import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const read = (name: string) => readFileSync(fileURLToPath(new URL(`../app/components/ui/${name}`, import.meta.url)), 'utf8')
const BELL = read('BellToggle.vue')
const STORY = read('BellToggle.stories.ts')

/**
 * UiBellToggle's base fixes (v0.20.0): attributes fall through to the inner button while class and style stay
 * on the root wrapper, every size metric is rem so the pill follows the root font size, and long labels wrap
 * instead of being clipped. Static scan; the stories check the DOM and computed styles in a browser.
 */
describe('UiBellToggle attributes', () => {
  it('forwards fallthrough attrs to the button and keeps only class/style on the root', () => {
    expect(BELL).toContain('defineOptions({ inheritAttrs: false })')
    expect(BELL).toContain('const attrs = useAttrs()')
    expect(BELL).toMatch(/const buttonAttrs = computed\(\(\) => \{[\s\S]*?\.\.\.rest[\s\S]*?return rest[\s\S]*?\}\)/)
    expect(BELL).toMatch(/const \{ class: \w+, style: \w+, \.\.\.rest \} = attrs/)
    expect(BELL).toContain(':class="[className, attrs.class]"')
    expect(BELL).toContain(':style="[rootStyle, attrs.style]"')
    expect(BELL).toMatch(/<button[\s\S]*?v-bind="buttonAttrs"[\s\S]*?>/)
    expect(BELL).toMatch(/<motion\.span[\s\S]*?class="bell"[\s\S]*?>/)
    // root keeps its own hooks
    expect(BELL).toContain(':data-on="on ? \'true\' : \'false\'"')
    expect(BELL).toContain(':data-disabled="disabled ? \'\' : undefined"')
  })

  it('checks the forwarding in a story', () => {
    expect(STORY).toContain('export const AttrsForwarded')
    expect(STORY).toContain('data-testid="bell.md"')
    expect(STORY).toContain('data-foo="bar"')
    expect(STORY).toContain('id="notify-toggle"')
    expect(STORY).toContain('aria-describedby="notify-hint"')
    expect(STORY).toContain("expect(root.hasAttribute('data-testid')).toBe(false)")
  })
})

describe('UiBellToggle rem scaling', () => {
  it('converts the px metrics to rem', () => {
    expect(BELL).toContain('const rem = (px: number) => `${px / 16}rem`')
    expect(BELL).toContain("'--bt-radius': rem(props.radius)")
    expect(BELL).toContain("'--bt-h': rem(sizeValues.value[0])")
    expect(BELL).toContain("'--bt-fs': rem(sizeValues.value[1])")
    expect(BELL).toContain("'--bt-icon': rem(sizeValues.value[2])")
    expect(BELL).toContain("'--bt-px': rem(sizeValues.value[3])")
    expect(BELL).toContain("'--bt-gap': rem(sizeValues.value[4])")
    expect(BELL).not.toMatch(/'--bt-(?:radius|h|fs|icon|px|gap)':\s*`[^`]*px`/)
    expect(BELL).not.toContain('sizeValues.value[0]}px')
    expect(BELL).not.toContain('props.radius}px')
    // numeric defaults unchanged so 16 px root renders exactly as before
    expect(BELL).toContain('sm: [36, 12.5, 14, 15, 8]')
    expect(BELL).toContain('md: [44, 13.5, 16, 19, 9]')
    expect(BELL).toContain('lg: [52, 15, 18, 23, 10]')
    expect(BELL).toContain('radius: 22')
  })

  it('scales labels, badge, waves and icon CSS with rem', () => {
    expect(BELL).toContain('line-height: 1.125rem;')
    expect(BELL).not.toContain('height: 18px;')
    expect(BELL).not.toContain('line-height: 18px;')
    expect(BELL).not.toContain('font-size: 9.5px;')
    expect(BELL).toContain('top: -0.375rem;')
    expect(BELL).toContain('right: -0.4375rem;')
    expect(BELL).toContain('min-width: 0.875rem;')
    expect(BELL).toContain('height: 0.875rem;')
    expect(BELL).toContain('padding: 0 0.1875rem;')
    expect(BELL).toContain('border-radius: 0.4375rem;')
    expect(BELL).toContain('font-size: 0.59375rem;')
    expect(BELL).toContain('top: -0.1875rem;')
    expect(BELL).toContain('width: 0.875rem;')
    expect(BELL).toContain('right: calc(100% - 0.125rem);')
    expect(BELL).toContain('left: calc(100% - 0.125rem);')
    expect(BELL).toContain('width: var(--bt-icon);')
    expect(BELL).toContain('height: var(--bt-icon);')
  })

  it('checks large text grows the pill in a story', () => {
    expect(STORY).toContain('export const LargeText')
    expect(STORY).toContain('decorators: [largeText]')
    expect(STORY).toContain('fitsTheScreen()')
    expect(STORY).toContain('textIsWhole')
    expect(STORY).toContain('export const DefaultSizes')
    expect(STORY).toContain('{ height: 36, fontSize: 12.5 }')
    expect(STORY).toContain('{ height: 44, fontSize: 13.5 }')
    expect(STORY).toContain('{ height: 52, fontSize: 15 }')
  })
})

describe('UiBellToggle long labels', () => {
  it('wraps labels inside the pill and lets the root and button shrink', () => {
    expect(BELL).toContain('white-space: normal;')
    expect(BELL).not.toContain('white-space: nowrap;')
    expect(BELL).toContain('min-height: var(--bt-h);')
    expect(BELL).not.toContain('\n  height: var(--bt-h);')
    expect(BELL).toContain('grid-template-columns: minmax(0, max-content);')
    expect(BELL).toContain('overflow-wrap: anywhere;')
    expect(BELL).toContain('text-wrap: balance;')
    const bell = /\.bell \{([\s\S]*?)\}/.exec(BELL)?.[1] ?? ''
    expect(bell).toContain('max-width: 100%;')
    const button = /\.bell-button \{([\s\S]*?)\}/.exec(BELL)?.[1] ?? ''
    expect(button).toContain('max-width: 100%;')
    expect(button).toContain('min-width: 0;')
    const labels = /\.labels \{([\s\S]*?)\}/.exec(BELL)?.[1] ?? ''
    expect(labels).toContain('min-width: 0;')
    expect(labels).toContain('max-width: 100%;')
    expect(labels).toContain('grid-template-columns: minmax(0, max-content);')
    expect(labels).not.toMatch(/^\s*height:/m)
    expect(BELL).toContain('grid-area: 1 / 1;')
  })

  it('checks wrapping in a 320 px column in a story', () => {
    expect(STORY).toContain('export const LongLabels')
    expect(STORY).toContain('Benachrichtige mich über jedes neue Kapitel')
    expect(STORY).toContain('Du wirst über jedes neue Kapitel benachrichtigt')
    expect(STORY).toContain('width: 320px')
    expect(STORY).toContain("getComputedStyle(offLabel).whiteSpace).toBe('normal')")
    expect(STORY).toContain('scrollWidth')
  })
})

describe('UiBellToggle existing behaviour', () => {
  it('keeps reduced motion, ARIA, clipped reveal, accessible names, waves and clapper', () => {
    expect(BELL).toContain('useReducedMotion()')
    expect(BELL).toContain(':aria-pressed="on"')
    expect(BELL).toContain(':aria-label="accessibleName"')
    expect(BELL).toContain(':disabled="disabled"')
    expect(BELL).toContain('clip-path: inset(0 var(--bt-clip, 0px) 0 0 round var(--bt-radius))')
    expect(BELL).toContain('@media (prefers-reduced-motion: reduce)')
    expect(BELL).toContain('custom.includes(currentLabel.value)')
    expect(BELL).toContain('showBadge.value ? `${base}, ${badgeText.value}` : base')
    expect(BELL).toContain('v-if="waves"')
    expect(BELL).toContain('v-if="clapper"')
    expect(BELL).toContain('ref="clapperRef"')
    expect(BELL).toContain("const BELL_BODY = 'M6 16.5V10a6 6 0 0 1 12 0v6.5l1.6 2.3H4.4L6 16.5z'")
    expect(BELL).toContain('new ResizeObserver(measureWidths)')
    expect(BELL).toContain('useMotionValue(')
    expect(BELL).toContain('animate(')
    // New stories alongside the unchanged ones
    expect(STORY).toContain('export const Sizes')
    expect(STORY).toContain('export const Night')
  })
})
