import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const RAIL = readFileSync(new URL('../app/components/ui/ComposerRail.vue', import.meta.url), 'utf8')
const CSS = readFileSync(new URL('../app/assets/css/ui.css', import.meta.url), 'utf8')

describe('the composer rail', () => {
  it('is one fixed 34 px row that scrolls sideways with a trailing fade and stays keyboard reachable', () => {
    expect(RAIL).toMatch(/\.rail-frame \{\n  height: 34px;/)
    expect(RAIL).toContain('overflow-x: auto;')
    expect(RAIL).toContain('white-space: nowrap;')
    expect(RAIL).toContain('mask-image: linear-gradient(90deg, #000 0 calc(100% - 26px), transparent);')
    expect(RAIL).toContain('tabindex="0"')
    expect(RAIL).toContain('role="group"')
    expect(RAIL).toContain('new ResizeObserver(measure)')
  })

  it('animates chips through one TransitionGroup with enter, leave and FLIP move tokens and no height animation', () => {
    expect(RAIL).toContain('<TransitionGroup tag="div" name="rail-chip" class="rail-row composer-rail-row" :appear="false">')
    expect(CSS).toMatch(/\.composer-rail-row \.rail-chip-enter-active \{[\s\S]*?var\(--duration-standard\) var\(--ease-standard\)/)
    expect(CSS).toMatch(/\.composer-rail-row \.rail-chip-leave-active \{[\s\S]*?var\(--duration-exit\) var\(--ease-exit\)/)
    expect(CSS).toMatch(/\.composer-rail-row \.rail-chip-move \{[\s\S]*?transition: transform var\(--duration-standard\) var\(--ease-standard\)/)
    expect(RAIL).not.toMatch(/\.rail-frame[^{]*\{[^}]*transition:/)
  })

  it('offers generic slots for leading chips, extra tools and the announcement, with no app state', () => {
    expect(RAIL).toContain('<slot name="lead" />')
    expect(RAIL).toContain('<slot name="tools" />')
    expect(RAIL).toContain('<slot name="announce">{{ announcement }}</slot>')
    expect(RAIL).toContain('role="status"')
    expect(RAIL).toContain('aria-live="polite"')
    expect(RAIL).not.toContain('useI18n')
    expect(RAIL).not.toContain('pageRefs')
    expect(RAIL).not.toContain('pageRefChips')
    expect(RAIL).not.toContain('notesThread')
    expect(RAIL).not.toMatch(/from ['"]~\//)
  })

  it('renders the standard Photo, GIF and Spoiler chips with disabled support and a configurable testid', () => {
    expect(RAIL).toContain("testid: 'chat'")
    expect(RAIL).toContain(':data-testid="`${testid}.rail.photo`"')
    expect(RAIL).toContain(':data-testid="`${testid}.rail.gif`"')
    expect(RAIL).toContain(':data-testid="`${testid}.rail.spoiler`"')
    expect(RAIL).toContain('aria-haspopup="dialog"')
    expect(RAIL).toContain(':aria-expanded="gifOpen"')
    expect(RAIL).toContain(':aria-pressed="spoiler"')
    expect(RAIL).toContain(':disabled="photoDisabled"')
    expect(RAIL).toContain(':disabled="gifDisabled"')
    expect(RAIL).toContain(':disabled="spoilerDisabled"')
    expect(RAIL).toContain('useUiText()')
    expect(RAIL).toContain('uiText.value.composerRail')
  })

  it('adds the rail words and the trending icon to the layer defaults', async () => {
    ;(globalThis as { defineAppConfig?: unknown }).defineAppConfig = (config: unknown) => config
    const config = ((await import('../app/app.config')).default as { ui: { text: { composerRail: Record<string, string> } } }).ui
    expect(config.text.composerRail).toEqual({
      label: 'Composer tools',
      photo: 'Photo',
      photoLabel: 'Add a photo',
      gif: 'GIF',
      gifLabel: 'Find and send a GIF',
      spoiler: 'Spoiler',
      spoilerLabel: 'Mark this as a spoiler',
    })
    const { lucideIcons } = await import('../app/utils/icons')
    expect(lucideIcons.trendingUp).toBe('trending-up')
  })

  it('renders the Photo chip icon-only with the picture glyph and no visible words', () => {
    expect(RAIL).not.toContain('{{ text.photo }}')
    expect(RAIL).not.toContain('icon="camera"')
    expect(RAIL).toContain('<template #icon>')
    expect(RAIL).toContain('width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"')
    expect(RAIL).toContain('<rect x="3" y="3" width="18" height="18" rx="3" />')
    expect(RAIL).toContain('<circle cx="9" cy="9" r="2" />')
    expect(RAIL).toContain('<path d="m4 20 9-9a2 2 0 0 1 3 0l5 5" />')
    // `photoText` stays accepted (no breaking TS API) but is no longer rendered or read for the chip's text.
    expect(RAIL).toContain('photoText?: string')
    expect(RAIL).not.toContain('props.photoText')
    // The picture-only chip has one icon child: no gap between icon and words to leave.
    expect(RAIL).toContain('.rail-row .photo {\n  gap: 0;\n}')
  })

  it('applies the rail tool chip styles to slotted .tool chips and leaves other slotted chips alone', () => {
    expect(RAIL).toContain('.rail-row :deep(.tool) {')
    expect(RAIL).toContain(".rail-row :deep(.tool[aria-expanded='true'])")
    expect(RAIL).toContain(".rail-row :deep(.tool[aria-pressed='true'])")
  })
})
