import { describe, expect, it } from 'vitest'
import { pressable, type PressLinkGesture } from '../app/utils/pressLink'

const plain: PressLinkGesture = { button: 0 }

describe('pressable', () => {
  it('takes a plain primary activation of a same-page link', () => {
    expect(pressable(plain)).toBe(true)
    expect(pressable({ ...plain, target: '' })).toBe(true)
    expect(pressable({ ...plain, target: '_self' })).toBe(true)
  })

  it('leaves modified, middle and right clicks to the browser', () => {
    for (const key of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const) {
      expect(pressable({ ...plain, [key]: true }), key).toBe(false)
    }
    expect(pressable({ ...plain, button: 1 })).toBe(false)
    expect(pressable({ ...plain, button: 2 })).toBe(false)
  })

  it('leaves another target, a download and a disabled link to the browser', () => {
    expect(pressable({ ...plain, target: '_blank' })).toBe(false)
    expect(pressable({ ...plain, target: 'notes' })).toBe(false)
    expect(pressable({ ...plain, download: true })).toBe(false)
    expect(pressable({ ...plain, disabled: true })).toBe(false)
  })
})
