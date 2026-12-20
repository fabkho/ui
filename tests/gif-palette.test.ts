import { readFileSync } from 'node:fs'
import { ref, watch } from 'vue'
import { describe, expect, it, onTestFinished } from 'vitest'
import { syncLayerInert } from '../app/utils/layerInert'

const PICKER = readFileSync(new URL('../app/components/ui/GifPalette.vue', import.meta.url), 'utf8')

describe('syncLayerInert', () => {
  it('marks the leaving palette inert and hidden from assistive tech, then lifts both on reopen', () => {
    const attrs = new Map<string, string>()
    const layer = {
      setAttribute: (name: string, value: string) => attrs.set(name, value),
      removeAttribute: (name: string) => attrs.delete(name),
    } as unknown as Element
    const open = ref(true)
    syncLayerInert(layer, open.value)
    const stop = watch(open, active => syncLayerInert(layer, active), { flush: 'sync' })
    onTestFinished(stop)
    open.value = false
    // Synchronous: still inert before any microtask or render flush.
    expect(attrs.get('inert')).toBe('')
    expect(attrs.get('aria-hidden')).toBe('true')
    open.value = true
    expect(attrs.has('inert')).toBe(false)
    expect(attrs.has('aria-hidden')).toBe(false)
  })

  it('does nothing without an element', () => {
    expect(() => syncLayerInert(null, false)).not.toThrow()
    expect(() => syncLayerInert(undefined, true)).not.toThrow()
  })
})

describe('the GIF palette, drawn and closed', () => {
  it('makes the leaving panel inert and keeps a second tap in the fade from sending again', () => {
    expect(PICKER).toMatch(/<div v-if="open"[^>]*:inert="!open"/)
    expect(PICKER).toMatch(/<section[\s\S]*?:inert="!open"[\s\S]*?:data-testid="`\$\{testid\}\.gifPicker`"/)
    expect(PICKER).toMatch(/\.palette-leave-active \.panel \{\n  pointer-events: none;\n\}/)
    expect(PICKER).toMatch(/\.palette-leave-active \{\n  transition: opacity var\(--duration-exit\) var\(--ease-exit\);\n  pointer-events: none;\n\}/)
    expect(PICKER).toContain("watch(open, active => syncLayerInert(layer.value, active), { flush: 'sync' })")
  })

  it('keeps Escape working from the page body and returns focus to the results when Retry or Load more disappears', () => {
    expect(PICKER).toContain("window.addEventListener('keydown', onWindowKeydown)")
    expect(PICKER).toContain("window.removeEventListener('keydown', onWindowKeydown)")
    expect(PICKER).toContain("if (event.key !== 'Escape' || event.defaultPrevented || !open.value) return")
    expect(PICKER).toContain('@keydown.esc.stop.prevent="close"')
    expect(PICKER).toContain("if (document.activeElement === document.body) results.value?.focus({ preventScroll: true })")
    expect(PICKER).toContain(':tabindex="scrollable ? 0 : -1"')
    expect(PICKER).toContain('watch(\n  [error, next],')
  })

  it('uses the modal layer, swipe down, keyboard viewport, measured dock, scrollable results and inert helper', () => {
    expect(PICKER).toContain('useModalLayer(open, { elements: () => [layer.value], initialFocus: () => panel.value, close })')
    expect(PICKER).toContain('useSwipeDown(close)')
    expect(PICKER).toContain("useKeyboardViewport(() => open.value, { pin: true })")
    expect(PICKER).toContain('new ResizeObserver(measure)')
    expect(PICKER).not.toContain('syncNotesGifLayer')
    expect(PICKER).toContain('useScrollable(results)')
  })

  it('draws three columns, topic pills, attribution slot and a configurable default chat testid', () => {
    expect(PICKER).toContain('grid grid-cols-3 gap-xs')
    expect(PICKER).toContain('role="radiogroup"')
    expect(PICKER).toContain('<slot name="attribution">{{ attribution }}</slot>')
    expect(PICKER).toContain("testid: 'chat'")
    expect(PICKER).toContain('useGifSearch(open, props.search')
    expect(PICKER).toContain('fillWords(words.results, { q: topic })')
    expect(PICKER).toContain('fillWords(words.none, { q: topic })')
    expect(PICKER).toContain('fillWords(words.pickTitled, { title: gif.title })')
    expect(PICKER).toContain('fillWords(words.pick, { n: i + 1 })')
    expect(PICKER).not.toContain('notesThread')
    expect(PICKER).not.toContain('useI18n')
    expect(PICKER).not.toMatch(/from ['"]~\//)
  })

  it('lets topic pills grow with large text and shrinks the attribution in a narrow container', () => {
    const topic = /\.topic \{([\s\S]*?)\}/.exec(PICKER)?.[1] ?? ''
    expect(topic).toContain('min-width: max-content;')
    expect(topic).toContain('padding-inline: var(--spacing-sm);')
    expect(topic).toContain('white-space: nowrap;')
    expect(PICKER).toContain('@container (width < 20rem)')
    expect(PICKER).toContain('@container (width < 19rem)')
    expect(PICKER).toContain('@container (height < 19rem)')
  })

  it('adds the palette hint and close words with translations alongside the existing gifPicker words', async () => {
    ;(globalThis as { defineAppConfig?: unknown }).defineAppConfig = (config: unknown) => config
    const config = ((await import('../app/app.config')).default as { ui: { text: { chat: { gifPicker: Record<string, string> } } } }).ui
    expect(config.text.chat.gifPicker).toMatchObject({
      title: 'Send a GIF',
      search: 'Search GIFs',
      feedsLabel: 'GIF topics',
      results: 'For “{q}”',
      none: 'No GIF for “{q}”.',
      more: 'Load more',
      loading: 'Loading GIFs',
      hint: 'Tap a GIF to send',
      close: 'Close',
      pick: 'Send GIF {n}',
      pickTitled: 'Send GIF: {title}',
      retry: 'Try again',
    })
  })
})
