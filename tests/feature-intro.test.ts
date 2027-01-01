import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const FEATURE_INTRO = readFileSync(new URL('../app/components/ui/FeatureIntro.vue', import.meta.url), 'utf8')

/**
 * Source contracts for UiFeatureIntro: the shared intro sheet shell. Copy, art, eligibility and
 * seen storage stay app-side; the base owns the layer, top-only Escape, focus, inertness and
 * the shared markup/tokens.
 */
describe('UiFeatureIntro public API', () => {
  it('exports the tip and intro data types and declares the props, model, emits and slots', () => {
    expect(FEATURE_INTRO).toContain('export interface FeatureIntroTip {\n  id: string\n  title: string\n  text: string\n  art?: string\n}')
    expect(FEATURE_INTRO).toContain('export interface FeatureIntroData {')
    expect(FEATURE_INTRO).toContain('eyebrow: string')
    expect(FEATURE_INTRO).toContain('title: string')
    expect(FEATURE_INTRO).toContain('tips: readonly FeatureIntroTip[]')
    expect(FEATURE_INTRO).toContain('dismissLabel: string')
    expect(FEATURE_INTRO).toContain('closeLabel?: string')
    expect(FEATURE_INTRO).toContain("const open = defineModel<boolean>('open', { required: true })")
    expect(FEATURE_INTRO).toContain('intro: FeatureIntroData')
    expect(FEATURE_INTRO).toContain('testid?: string')
    expect(FEATURE_INTRO).toContain("{ testid: 'featureIntro' }")
    expect(FEATURE_INTRO).toContain('dismiss: []')
    expect(FEATURE_INTRO).toContain('action: []')
    expect(FEATURE_INTRO).toContain('art?: (props: { tip: FeatureIntroTip }) => unknown')
    expect(FEATURE_INTRO).toContain('tip?: (props: { tip: FeatureIntroTip; index: number }) => unknown')
  })

  it('imports its base siblings explicitly and nothing from an app or store', () => {
    expect(FEATURE_INTRO).toContain("import { useModalLayer } from '../../composables/useModalLayer'")
    expect(FEATURE_INTRO).toContain("import { useUiText } from '../../composables/useUiText'")
    expect(FEATURE_INTRO).toContain("import UiButton from './Button.vue'")
    expect(FEATURE_INTRO).toContain("import UiIcon from './Icon.vue'")
    expect(FEATURE_INTRO).not.toMatch(/from ['"](~|@|~~)\//)
    expect(FEATURE_INTRO).not.toMatch(/useI18n|stores\/|useFeatureIntro|localStorage/)
  })
})

describe('UiFeatureIntro layer, focus and close paths', () => {
  it('builds on useModalLayer with sibling elements, title focus, stack levels and afterLeave', () => {
    expect(FEATURE_INTRO).toContain('const { afterLeave, level, isTop } = useModalLayer(open, {')
    expect(FEATURE_INTRO).toContain('elements: () => [scrim.value, panel.value]')
    expect(FEATURE_INTRO).toContain('initialFocus: () => title.value ?? panel.value')
    expect(FEATURE_INTRO).toContain('close,')
    expect(FEATURE_INTRO).toContain('const layerRank = computed(() => Math.max(0, level.value))')
    expect(FEATURE_INTRO).toContain('const scrimStyle = computed(() => ({ zIndex: 40 + layerRank.value * 20 }))')
    expect(FEATURE_INTRO).toContain('const panelStyle = computed(() => ({ zIndex: 50 + layerRank.value * 20 }))')
    expect(FEATURE_INTRO).toContain('@after-leave="afterLeave"')
    expect(FEATURE_INTRO).toContain('<Teleport to="body">')
    expect(FEATURE_INTRO).not.toContain('z-40')
    expect(FEATURE_INTRO).not.toContain('z-50')
  })

  it('names the dialog by its heading, focuses the heading and keeps it out of the tab order', () => {
    expect(FEATURE_INTRO).toContain('role="dialog"')
    expect(FEATURE_INTRO).toContain('aria-modal="true"')
    expect(FEATURE_INTRO).toContain(':aria-labelledby="titleId"')
    expect(FEATURE_INTRO).toContain('const titleId = useId()')
    expect(FEATURE_INTRO).toContain(':id="titleId"')
    expect(FEATURE_INTRO).toContain('ref="title"')
    expect(FEATURE_INTRO).toContain('tabindex="-1"')
    expect(FEATURE_INTRO).toContain('focus:outline-none')
    expect(FEATURE_INTRO).toContain('const title = useTemplateRef<HTMLElement>(\'title\')')
  })

  it('closes on dismiss and runs action after close so dismiss fires first', () => {
    expect(FEATURE_INTRO).toContain("function close() {\n  if (!open.value) return\n  open.value = false\n  emit('dismiss')\n}")
    expect(FEATURE_INTRO).toContain("function act() {\n  close()\n  emit('action')\n}")
    expect(FEATURE_INTRO).toContain('@click="close"')
    expect(FEATURE_INTRO).toContain('@click="act"')
  })

  it('handles Escape only at the top live layer, ignoring composition and handled events', () => {
    expect(FEATURE_INTRO).toContain("if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return")
    expect(FEATURE_INTRO).toContain('if (!isTop()) return')
    expect(FEATURE_INTRO).toContain('event.stopImmediatePropagation()')
    expect(FEATURE_INTRO).toContain("window.addEventListener('keydown', onKeydown)")
    expect(FEATURE_INTRO).toContain("window.removeEventListener('keydown', onKeydown)")
    expect(FEATURE_INTRO).toContain('onMounted(() => {')
    expect(FEATURE_INTRO).toContain('onUnmounted(() => {')
  })

  it('uses the configured close word as the fallback for the round close button', () => {
    expect(FEATURE_INTRO).toContain('const closeLabel = computed(() => props.intro.closeLabel?.trim() || uiText.value.close)')
    expect(FEATURE_INTRO).toContain(':aria-label="closeLabel"')
    expect(FEATURE_INTRO).toContain(':title="closeLabel"')
    expect(FEATURE_INTRO).toContain('<UiIcon name="close" :size="20" aria-hidden="true" />')
  })
})

describe('UiFeatureIntro markup, slots and motion', () => {
  it('draws the scrim, panel, grabber, header, tips, art circles and action with the configured test ids', () => {
    expect(FEATURE_INTRO).toContain('class="fixed inset-0 bg-scrim"')
    expect(FEATURE_INTRO).toContain('aria-hidden="true"')
    expect(FEATURE_INTRO).toContain('mx-auto mt-sm mb-md h-(--size-grabber-height) w-(--size-grabber) shrink-0 rounded-pill bg-ink-ghost')
    expect(FEATURE_INTRO).toContain('class="eyebrow text-accent-ink"')
    expect(FEATURE_INTRO).toContain('mt-xxs font-serif text-large-title font-medium text-ink wrap-anywhere focus:outline-none')
    expect(FEATURE_INTRO).toContain('class="mt-md flex flex-col px-ml"')
    expect(FEATURE_INTRO).toContain('class="flex items-center gap-ms border-t-(length:--stroke-hairline) border-hairline py-ms"')
    expect(FEATURE_INTRO).toContain('class="flex size-(--spacing-xxxl) shrink-0 items-center justify-center overflow-hidden rounded-pill border border-hairline bg-surface p-xs"')
    expect(FEATURE_INTRO).toContain(':data-art="tip.art"')
    expect(FEATURE_INTRO).toContain(':data-tip-id="tip.id"')
    expect(FEATURE_INTRO).toContain('class="mt-md shrink-0 px-ml pb-[max(var(--spacing-lg),var(--safe-area-bottom))]"')
    expect(FEATURE_INTRO).toContain('<UiButton block size="lg"')
    expect(FEATURE_INTRO).toContain('{{ intro.dismissLabel }}')
    for (const part of ['scrim', 'grabber', 'eyebrow', 'title', 'close', 'tips', 'tip', 'art', 'tipTitle', 'tipText', 'action']) {
      expect(FEATURE_INTRO).toContain(`\`\${testid}.${part}\``)
    }
    expect(FEATURE_INTRO).toContain(':data-testid="testid"')
  })

  it('provides the art and tip slots with the default row and empty art fallback', () => {
    expect(FEATURE_INTRO).toContain('<slot name="tip" :tip="tip" :index="index">')
    expect(FEATURE_INTRO).toContain('<slot name="art" :tip="tip" />')
    expect(FEATURE_INTRO).toContain('v-for="(tip, index) in intro.tips"')
    expect(FEATURE_INTRO).toContain(':data-testid="`${testid}.tipTitle`"')
    expect(FEATURE_INTRO).toContain(':data-testid="`${testid}.tipText`"')
  })

  it('uses token-based sheet and scrim motion with a Reduce Motion override', () => {
    expect(FEATURE_INTRO).toContain('transition: transform var(--duration-sheet) var(--ease-sheet);')
    expect(FEATURE_INTRO).toContain('transition: transform var(--duration-sheet-exit) var(--ease-exit);')
    expect(FEATURE_INTRO).toContain('transition: opacity var(--duration-sheet) var(--ease-standard);')
    expect(FEATURE_INTRO).toContain('transition: opacity var(--duration-sheet-exit) var(--ease-exit);')
    expect(FEATURE_INTRO).toContain('transform: translateY(100%);')
    expect(FEATURE_INTRO).toContain('opacity: 0;')
    expect(FEATURE_INTRO).toContain('@media (prefers-reduced-motion: reduce)')
    expect(FEATURE_INTRO).toContain('transition: none;')
    expect(FEATURE_INTRO).toContain('transform: none;')
    expect(FEATURE_INTRO).not.toMatch(/cubic-bezier\(/)
  })
})
