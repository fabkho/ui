<script lang="ts">
import type { RouteLocationRaw } from 'vue-router'

/** A destination an activation takes: the link's own `to`, or a `data-press-to` part's address. */
export type PressTarget = RouteLocationRaw
/** Handled hook: return true when the caller took the activation (opened a sheet) instead of navigating. */
export type PressTake = (to: PressTarget, link: HTMLElement) => boolean
/** Preload hook: return true when the caller preloaded (or chose not to preload) the destination itself. */
export type PressPreload = (to: PressTarget, link: HTMLElement) => boolean
</script>

<script setup lang="ts">
// A link that starts on touch-down (NuxtBooks' pattern). The moment a finger or the mouse goes down, the
// destination's code is preloaded and `press` is emitted so the caller can start loading its data (and
// prepare whatever the arrival will use: the link element comes with the event). A mouse press navigates
// right away; a finger navigates on the tap (its click), because the same touch-down may turn into a
// scroll. Modified clicks (open in a new tab) and links that name another `target` or are a `download`
// stay the browser's.
//
// A caller may take an activation with `take`: it is asked synchronously once, with the destination and
// the anchor, before the click's default and before navigation or route preload, and true means the
// caller handled it (e.g. opened a Book sheet). A handled activation suppresses the default and emits no
// `navigate`, and the page is neither navigated to nor preloaded; `press` still fires on the way down so
// data prefetch and the caller's own warm-up run. A touch-down asks the optional `preload` hook instead,
// because a touch may still become a scroll: return true there to skip the route preload (or warm
// something else), false for the ordinary preload. Return false from `take` for normal navigation.
//
// `navigate` is emitted just before the link takes its destination, with the link element, so the caller
// can hand the element over to a transition (a cover that flies into the page it opens).
// A part of the link marked `data-press-to` (a row's author line) goes to its own address instead: tapped
// there, the row opens that address, with no `navigate`; the link itself (keyboard, assistive tech) stays
// the link's own. `take` and `preload` are asked with that part's address when it is what is activated.
// A link marked disabled (`aria-disabled="true"` or `disabled`) does nothing: no activation, no route.
// A real anchor: Enter follows it, it has its role and its name from its content. Classes and attributes
// land on the `<a>`.
import { pressable } from '../../utils/pressLink'

const props = defineProps<{
  /** Where the link goes, as a router location (resolved to the anchor's `href`). */
  to: RouteLocationRaw
  /**
   * Called synchronously once per activation (on a mouse press, or on the click of a touch tap, pen or Enter),
   * with the destination taken and the anchor, before navigation or route preload. Return true when the caller
   * handled the activation: the click's default, route navigation and route preload are suppressed and no
   * `navigate` is emitted. Return false for normal navigation.
   */
  take?: PressTake
  /**
   * Called on touch-down or a mouse press with the destination that would be taken, in place of the default
   * route component preload. Return true when the hook preloaded (or deliberately skipped) the destination;
   * false lets the link preload the route as usual.
   */
  preload?: PressPreload
}>()
const emit = defineEmits<{
  /** On touch-down (or on the press of a mouse), with the link: preload the destination and start its data. */
  press: [link: HTMLElement]
  /** Just before the link takes its destination, with the link (hand it to a transition). */
  navigate: [link: HTMLElement]
}>()
/** The link's content; the anchor gets the classes and attributes given to the component. */
defineSlots<{ default?: () => unknown }>()

const router = useRouter()
const href = computed(() => router.resolve(props.to).href)

// Set when a mouse press already took the activation (navigated or handled), so its click does not do it twice.
let pressed = false

function anchorOf(target: EventTarget | null): HTMLAnchorElement | null {
  return target instanceof HTMLAnchorElement ? target : null
}

/** A link the browser must not activate: it says it is disabled. */
function disabled(link: HTMLAnchorElement) {
  return link.getAttribute('aria-disabled') === 'true' || link.hasAttribute('disabled')
}

/** Whether the link is this page's to intercept (primary button, no modifier, same target, not disabled). */
function canIntercept(event: MouseEvent, link: HTMLAnchorElement) {
  return pressable({
    button: event.button,
    metaKey: event.metaKey,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    target: link.target,
    download: link.hasAttribute('download'),
    disabled: disabled(link),
  })
}

/** The address of the part of the link the event is on, if that part goes elsewhere. */
function partTo(event: Event, link: HTMLElement): string | null {
  const part = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-press-to]') : null
  if (!part || !link.contains(part)) return null
  return part.dataset.pressTo || null
}

/** Preload the destination through the optional hook, or the router's own preload when the hook is absent or declines. */
function preloadFor(target: RouteLocationRaw, link: HTMLAnchorElement) {
  if (props.preload?.(target, link)) return
  void preloadRouteComponents(target)
}

function onPointerdown(event: PointerEvent) {
  pressed = false
  const link = anchorOf(event.currentTarget)
  if (!link || !canIntercept(event, link)) return
  const part = partTo(event, link)
  const target = part ?? props.to
  const mouse = event.pointerType === 'mouse'
  // A mouse press activates at once; a touch may still be a scroll, so only its click activates.
  if (mouse && props.take?.(target, link)) {
    pressed = true
    if (!part) emit('press', link)
    return
  }
  if (part) {
    preloadFor(part, link)
    if (mouse) {
      pressed = true
      void navigateTo(part)
    }
    return
  }
  preloadFor(props.to, link)
  emit('press', link)
  if (mouse) {
    pressed = true
    go(link)
  }
}

function onClick(event: MouseEvent) {
  const link = anchorOf(event.currentTarget)
  if (!link) return
  if (disabled(link)) {
    event.preventDefault()
    return
  }
  if (!canIntercept(event, link)) return
  event.preventDefault()
  if (pressed) {
    pressed = false
    return
  }
  const part = partTo(event, link)
  const target = part ?? props.to
  if (props.take?.(target, link)) return
  if (part) void navigateTo(part)
  else go(link)
}

function go(link: HTMLAnchorElement) {
  emit('navigate', link)
  void navigateTo(props.to)
}
</script>

<template>
  <a :href="href" @pointerdown="onPointerdown" @click="onClick"><slot /></a>
</template>
