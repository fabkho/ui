import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { bundledLucideIcons, isOwnIcon, lucideIconId, lucideIcons, ownIconNames } from '../app/utils/icons'

/**
 * `UiIcon` is one set, the union of BetterReads' and Bookretreats' icons: every name in `IconName` is drawn
 * either by a Lucide icon (`app/utils/icons.ts`, bundled by `@nuxt/icon`) or by the layer's own drawing for
 * the reader's line and margin steps; every mapped Lucide id exists in the local `@iconify-json/lucide`
 * data, the icons story shows each name, and the icon data ships in the client bundle without the Iconify
 * API. Static scan and the local collection; nothing is rendered here.
 */
const require = createRequire(import.meta.url)
const lucide = require('@iconify-json/lucide/icons.json') as { prefix: string; icons: Record<string, unknown> }
const read = (name: string) => readFileSync(fileURLToPath(new URL(`../app/components/ui/${name}`, import.meta.url)), 'utf8')
const readRoot = (name: string) => readFileSync(fileURLToPath(new URL(`../${name}`, import.meta.url)), 'utf8')
const icon = read('Icon.vue')
const story = read('Icon.stories.ts')
const config = readRoot('nuxt.config.ts')

const union = icon.slice(icon.indexOf('export type IconName'), icon.indexOf('</script>'))
const names = [...union.matchAll(/^\s*\| '([A-Za-z0-9]+)'/gm)].map(m => m[1]!)
const listed = [...story.slice(story.indexOf('const NAMES'), story.indexOf('const meta')).matchAll(/'([A-Za-z0-9]+)'/g)].map(m => m[1]!)
const mappedNames = Object.keys(lucideIcons)

describe('the icon set', () => {
  it('has a name once', () => {
    expect(names.length).toBeGreaterThan(80)
    expect(new Set(names).size).toBe(names.length)
  })

  it('draws every name: a Lucide id or the layer\'s own drawing, and nothing else', () => {
    const own = [...ownIconNames] as string[]
    expect(mappedNames.filter(name => !names.includes(name))).toEqual([])
    expect(own.filter(name => !names.includes(name))).toEqual([])
    expect(names.filter(name => !mappedNames.includes(name) && !own.includes(name))).toEqual([])
    for (const name of names) {
      if (isOwnIcon(name)) expect(lucideIconId(name)).toBeNull()
      else expect(lucideIconId(name)).toMatch(/^lucide:[a-z0-9-]+$/)
    }
  })

  it('maps every Lucide id to an icon in the local collection', () => {
    for (const [name, id] of Object.entries(lucideIcons)) {
      expect(lucide.icons[id], `${name} → lucide:${id}`).toBeDefined()
    }
    expect(new Set(bundledLucideIcons).size).toBe(bundledLucideIcons.length)
    expect(bundledLucideIcons).toEqual(mappedNames.map(name => `lucide:${lucideIcons[name as keyof typeof lucideIcons]}`))
  })

  it('draws the kept own glyphs in Icon.vue, and renders Lucide through @nuxt/icon', () => {
    for (const name of ownIconNames) {
      // `margins3` is the margins branch's `v-else`; the rest are named in their own branch.
      if (name !== 'margins3') expect(icon).toContain(`name === '${name}'`)
    }
    expect(icon).toContain("name.startsWith('margins')")
    expect(icon).toContain('<Icon')
    expect(icon).toContain(':customize="customize"')
    // Lucide ships stroke-width 2; customize drops it so the outer svg's --stroke-icon / --stroke-icon-bold apply.
    expect(icon).toContain('stroke-width')
  })

  it('shows every name in the story', () => {
    expect(names.filter(name => !listed.includes(name))).toEqual([])
  })

  it('carries BetterReads\' share, bookmarks and formats beside Bookretreats\' marks', () => {
    for (const name of ['share', 'bookmark', 'bookmarkPlus', 'hardcover', 'paperback', 'tablet', 'audiobook', 'map', 'orga', 'feed']) {
      expect(names).toContain(name)
    }
  })

  it('draws the sort glyph for Collections from Lucide', () => {
    expect(lucideIconId('sort')).toBe('lucide:arrow-up-down')
    expect(listed).toContain('sort')
  })

  it('draws phone and bellOff from Lucide', () => {
    expect(lucideIconId('phone')).toBe('lucide:phone')
    expect(lucideIconId('bellOff')).toBe('lucide:bell-off')
    for (const name of ['phone', 'bellOff']) {
      expect(names).toContain(name)
      expect(listed).toContain(name)
    }
    expect(bundledLucideIcons).toContain('lucide:phone')
    expect(bundledLucideIcons).toContain('lucide:bell-off')
  })

  it('lets an app draw a name itself through ui.icons, before the layer drawing', () => {
    expect(icon).toContain('v-if="override"')
    expect(icon).toContain('useAppConfig().ui')
    expect(readRoot('app/app.config.ts')).toContain('icons:')
  })

  it('ships the mapped icons in the client bundle with no Iconify API fallback', () => {
    expect(config).toContain("modules: ['@nuxt/icon']")
    expect(config).toContain('clientBundle')
    expect(config).toContain('icons: bundledLucideIcons')
    expect(config).toContain("provider: 'none'")
    expect(config).toContain('fallbackToApi: false')
    expect(config).toContain('serverBundle: false')
    expect(config).toContain("mode: 'svg'")
    expect(bundledLucideIcons.length).toBe(mappedNames.length)
    expect(bundledLucideIcons.length).toBeLessThan(Object.keys(lucide.icons).length)
  })
})
