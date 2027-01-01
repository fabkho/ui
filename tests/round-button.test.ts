import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const read = (name: string) => readFileSync(fileURLToPath(new URL(`../app/components/ui/${name}`, import.meta.url)), 'utf8')
const ROUND = read('RoundButton.vue')
const STORY = read('RoundButton.stories.ts')

/**
 * UiRoundButton's optional pressed state (the Collections sort): a plain action button when `pressed` is
 * absent, a toggle with `aria-pressed` and an accent-filled face when it is given. Static scan; the story
 * checks the attribute and the click in a browser.
 */
describe('UiRoundButton pressed state', () => {
  it('is an optional toggle: plain without pressed, aria-pressed when given', () => {
    expect(ROUND).toContain('pressed?: boolean')
    // Explicit undefined default: Vue's Boolean casting must not turn absent into false.
    expect(ROUND).toContain('{ pressed: undefined }')
    expect(ROUND).toContain(':aria-pressed="pressed"')
    expect(ROUND).toContain(':aria-label="label"')
  })

  it('fills the face with the accent and puts the icon on ink', () => {
    expect(ROUND).toContain('background-color: var(--color-accent)')
    expect(ROUND).toContain("pressed ? 'text-on-ink' : 'text-ink'")
    expect(ROUND).toContain('var(--duration-quick)')
  })

  it('shows the sort icon, the pressed state and the toggle in its stories', () => {
    expect(STORY).toContain("icon: 'sort'")
    expect(STORY).toContain('pressed: true')
    expect(STORY).toContain('aria-pressed')
    expect(STORY).toContain('export const Pressed')
    expect(STORY).toContain('export const SortToggle')
  })
})
