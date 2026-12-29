/**
 * The pure part of `UiPressLink`: whether an activation is the app's to follow, or the browser's own.
 * `button` is the mouse button (0 is the primary one); any modifier opens another tab or window. A link
 * naming another target or downloading a file, or a link marked disabled (`aria-disabled="true"` or
 * `disabled`), stays the browser's: the link never intercepts it.
 */
export interface PressLinkGesture {
  button: number
  metaKey?: boolean
  ctrlKey?: boolean
  shiftKey?: boolean
  altKey?: boolean
  /** The anchor's `target`: '' or `_self` is this page; `_blank` and named targets are another context. */
  target?: string | null
  download?: boolean
  disabled?: boolean
}

/** Whether UiPressLink intercepts this activation (primary button, no modifier, same context, not disabled). */
export function pressable(gesture: PressLinkGesture): boolean {
  if (gesture.button !== 0 || gesture.disabled) return false
  if (gesture.metaKey || gesture.ctrlKey || gesture.shiftKey || gesture.altKey) return false
  if (gesture.download) return false
  const target = gesture.target ?? ''
  return target === '' || target === '_self'
}
