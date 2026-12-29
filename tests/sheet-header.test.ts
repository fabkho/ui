import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SHEET = readFileSync(new URL('../app/components/ui/Sheet.vue', import.meta.url), 'utf8')
const HEADER = readFileSync(new URL('../app/components/ui/SheetHeader.vue', import.meta.url), 'utf8')
const ROUND = readFileSync(new URL('../app/components/ui/RoundButton.vue', import.meta.url), 'utf8')

describe('the standard sheet header', () => {
  it('is opt-in through the base config, with legacy as the default', async () => {
    ;(globalThis as { defineAppConfig?: unknown }).defineAppConfig = (config: unknown) => config
    const config = ((await import('../app/app.config')).default as { ui: { sheet: { headerMode: string }; text: { close: string; sheet: string } } }).ui
    expect(config.sheet.headerMode).toBe('legacy')
    expect(config.text.close).toBe('Close')
    expect(config.text.sheet).toBe('Sheet')
  })

  it('renders the standard header from UiSheet in fixed/overlay mode, outside the body, and forwards its slots and events', () => {
    expect(SHEET).toContain("import UiSheetHeader from './SheetHeader.vue'")
    expect(SHEET).toContain("props.headerMode ?? (appConfig.ui as { sheet?: { headerMode?: 'legacy' | 'fixed' | 'overlay' } }).sheet?.headerMode ?? 'legacy'")
    expect(SHEET).toContain('<UiSheetHeader')
    expect(SHEET).toContain(':heading-id="titleId"')
    expect(SHEET).toContain('@close="close"')
    expect(SHEET).toContain('@action="emit(\'action\')"')
    expect(SHEET).toContain('@back="emit(\'back\')"')
    expect(SHEET).toContain(':data-header-mode="standard ? resolvedHeaderMode : undefined"')
    expect(SHEET).toContain("size === 'full' && 'sheet-full'")
    expect(SHEET).toContain(':aria-labelledby="titleId"')
    expect(SHEET).toContain('data-sheet-body')
    // The header's own markup is before the body in the panel, not in it.
    const template = SHEET.slice(SHEET.indexOf('<template>'))
    expect(template.indexOf('<UiSheetHeader')).toBeLessThan(template.indexOf('data-sheet-body'))
  })

  it('keeps the round close always left, the actions slot winning over the action prop, and no raw header escape hatch', () => {
    expect(HEADER).toContain('<UiRoundButton')
    expect(HEADER).toContain('icon="close"')
    expect(HEADER).toContain(':label="closeText"')
    expect(HEADER).toContain(':data-testid="`${testid}.close`"')
    expect(HEADER).toContain("uiText.value.close")
    expect(HEADER).toContain("uiText.value.sheet || 'Sheet'")
    expect(HEADER).toContain('v-if="$slots.actions"')
    expect(HEADER).toContain('v-else-if="action"')
    expect(HEADER).toContain(':aria-busy="actionBusy || undefined"')
    expect(HEADER).toContain(':data-testid="`${testid}.back`"')
    expect(HEADER.indexOf('testid}.close')).toBeLessThan(HEADER.indexOf('testid}.action'))
    expect(HEADER).not.toContain('name="header"')
    expect(HEADER).not.toContain('default?: () => unknown')

    expect(ROUND).toContain('size-(--size-touch)')
    expect(ROUND).toContain('rounded-pill')
    expect(ROUND).toContain('focus-visible:outline')
  })
})
