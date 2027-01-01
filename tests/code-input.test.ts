import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const CODE_INPUT = readFileSync(new URL('../app/components/ui/CodeInput.vue', import.meta.url), 'utf8')

/**
 * Source contracts for UiCodeInput: one real, transparent input over drawn cells so the
 * keyboard's one-time-code suggestion fills it. API stays compatible with Libellus/Trappist.
 */
describe('UiCodeInput API', () => {
  it('declares id, length (default 6), invalid, the string model and an exposed focus', () => {
    expect(CODE_INPUT).toContain('defineOptions({ inheritAttrs: false })')
    expect(CODE_INPUT).toContain('const props = withDefaults(defineProps<{ id: string; length?: number; invalid?: boolean }>(), {')
    expect(CODE_INPUT).toContain('length: 6,')
    expect(CODE_INPUT).toContain("const value = defineModel<string>({ required: true })")
    expect(CODE_INPUT).toContain('defineExpose({ focus: () => input.value?.focus() })')
    expect(CODE_INPUT).toContain("const input = useTemplateRef<HTMLInputElement>('input')")
    expect(CODE_INPUT).toContain('const digits = computed(() => value.value.slice(0, props.length))')
    expect(CODE_INPUT).toContain('const active = (index: number) => focused.value && index === digits.value.length')
  })

  it('imports nothing from an app or store', () => {
    expect(CODE_INPUT).not.toMatch(/from ['"](~|@|~~)\//)
    expect(CODE_INPUT).not.toMatch(/useI18n|stores\//)
  })
})

describe('UiCodeInput field and cells', () => {
  it('forwards all fall-through attributes to the real input after its explicit attributes', () => {
    expect(CODE_INPUT).toContain(':id="id"')
    expect(CODE_INPUT).toContain('ref="input"')
    expect(CODE_INPUT).toContain('v-model="value"')
    expect(CODE_INPUT).toContain('type="text"')
    expect(CODE_INPUT).toContain('inputmode="numeric"')
    expect(CODE_INPUT).toContain('autocomplete="one-time-code"')
    expect(CODE_INPUT).toContain('autocapitalize="off"')
    expect(CODE_INPUT).toContain('autocorrect="off"')
    expect(CODE_INPUT).toContain('spellcheck="false"')
    expect(CODE_INPUT).toContain('enterkeyhint="go"')
    expect(CODE_INPUT).toContain(':maxlength="length"')
    expect(CODE_INPUT).toContain(':aria-invalid="invalid ? true : undefined"')
    expect(CODE_INPUT).toContain('v-bind="$attrs"')
    const attrsAt = CODE_INPUT.indexOf('v-bind="$attrs"')
    expect(attrsAt).toBeGreaterThan(CODE_INPUT.indexOf(':aria-invalid="invalid ? true : undefined"'))
    expect(attrsAt).toBeLessThan(CODE_INPUT.indexOf('class="absolute inset-0 h-full w-full bg-transparent'))
    expect(CODE_INPUT).toContain('@focus="focused = true"')
    expect(CODE_INPUT).toContain('@blur="focused = false"')
  })

  it('keeps the real input present and transparent, not hidden or display:none', () => {
    expect(CODE_INPUT).not.toContain('type="hidden"')
    expect(CODE_INPUT).not.toMatch(/display:\s*none/)
    expect(CODE_INPUT).not.toContain('sr-only')
    expect(CODE_INPUT).toContain('absolute inset-0 h-full w-full bg-transparent')
    expect(CODE_INPUT).toContain('text-transparent')
    expect(CODE_INPUT).not.toContain('opacity-0')
  })

  it('draws the aria-hidden cells with digits, active and invalid borders and the caret', () => {
    expect(CODE_INPUT).toContain('<div class="flex gap-sm" aria-hidden="true">')
    expect(CODE_INPUT).toContain('v-for="cell in length"')
    expect(CODE_INPUT).toContain('flex h-(--size-query) flex-1 items-center justify-center rounded-md border bg-fill figures text-title text-ink transition-colors duration-(--duration-quick) ease-standard')
    expect(CODE_INPUT).toContain(":class=\"invalid ? 'border-error' : active(cell - 1) ? 'border-accent bg-accent-soft' : 'border-hairline'\"")
    expect(CODE_INPUT).toContain('{{ digits[cell - 1] }}')
    expect(CODE_INPUT).toContain('<span v-if="active(cell - 1)" class="caret absolute h-lg w-(--stroke-focus) rounded-pill bg-accent" />')
  })

  it('blinks the caret with the caret duration token and no raw curve', () => {
    expect(CODE_INPUT).toContain('animation: blink var(--duration-caret) steps(1) infinite;')
    expect(CODE_INPUT).toContain('@keyframes blink {')
    expect(CODE_INPUT).toContain('50% {')
    expect(CODE_INPUT).toContain('opacity: 0;')
    expect(CODE_INPUT).not.toMatch(/cubic-bezier\(/)
    expect(CODE_INPUT).not.toMatch(/\b(ease-in|ease-out|ease-in-out)\b/)
  })
})
