import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const PALETTE = readFileSync(new URL('../app/components/ui/SearchPalette.vue', import.meta.url), 'utf8')
const STORIES = readFileSync(new URL('../app/components/ui/SearchPalette.stories.ts', import.meta.url), 'utf8')

/**
 * A tap aimed at the palette card while its transform transition runs (riding the keyboard, springing back
 * from a swipe) is swallowed in the base, before it reaches a control, and the tap's pointerdown default is
 * prevented so the field keeps its keyboard. Based on Einkauf's AddEntryPalette fix (caa1e85).
 */
describe('UiSearchPalette tap-while-moving guard', () => {
  it('tracks transform transitions on the card and marks it data-moving', () => {
    expect(PALETTE).toContain('@transitionrun="onTransitionRun"')
    expect(PALETTE).toContain('@transitionend="onTransitionStop"')
    expect(PALETTE).toContain('@transitioncancel="onTransitionStop"')
    expect(PALETTE).toContain("event.target !== palette.value || event.propertyName !== 'transform'")
    expect(PALETTE).toContain("palette.value?.setAttribute('data-moving', '')")
    expect(PALETTE).toContain("palette.value?.removeAttribute('data-moving')")
    expect(PALETTE).toContain('movingTransitions')
  })

  it('swallows pointer/touch/mouse/click while the card moves, keeping the keyboard', () => {
    for (const event of ['pointerdown', 'touchstart', 'mousedown', 'click']) {
      expect(PALETTE).toContain(`@${event}.capture="swallowWhileMoving"`)
    }
    expect(PALETTE).toContain("if (!palette.value?.hasAttribute('data-moving')) return")
    expect(PALETTE).toContain('event.preventDefault()')
    expect(PALETTE).toContain('event.stopPropagation()')
    // The guard never touches keydown/input: the field keeps its keyboard input.
    expect(PALETTE).not.toContain('@keydown.capture="swallowWhileMoving"')
  })

  it('resets when the card settles closed, opens again or unmounts', () => {
    expect(PALETTE).toContain("if (direction === 'close') resetMoving()")
    expect(PALETTE).toContain('function resetMoving()')
    expect(PALETTE.match(/resetMoving\(\)/g)!.length).toBeGreaterThanOrEqual(4)
  })

  it('ships a story that proves the guard and the field keyboard', () => {
    expect(STORIES).toContain('export const MovingCardSwallowsTaps')
    expect(STORIES).toContain("new TransitionEvent('transitionrun', { propertyName: 'transform', bubbles: true })")
    expect(STORIES).toContain('defaultPrevented')
    expect(STORIES).toContain("await expect(input).toHaveFocus()")
  })
})
