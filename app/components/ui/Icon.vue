<script lang="ts">
/** Every icon the layer draws: the union of BetterReads' set (its docs/DESIGN.md, Icons) and Bookretreats' marks. */
export type IconName =
  | 'home'
  | 'library'
  | 'search'
  | 'sort'
  | 'back'
  | 'plus'
  | 'minus'
  | 'more'
  | 'close'
  | 'check'
  | 'grip'
  | 'chevron'
  | 'down'
  | 'calendar'
  | 'lock'
  | 'mail'
  | 'repeat'
  | 'slash'
  | 'stack'
  | 'globe'
  | 'pencil'
  | 'flag'
  | 'arrow'
  | 'sun'
  | 'moon'
  | 'signOut'
  | 'trash'
  | 'offline'
  | 'sync'
  | 'import'
  | 'camera'
  | 'torch'
  | 'ebook'
  | 'read'
  | 'contents'
  | 'translate'
  | 'define'
  | 'copy'
  | 'leading0'
  | 'leading1'
  | 'leading2'
  | 'leading3'
  | 'margins0'
  | 'margins1'
  | 'margins2'
  | 'margins3'
  // Added for Bookretreats, on the same grid:
  | 'map'
  | 'people'
  | 'chat'
  | 'orga'
  | 'person'
  | 'gear'
  | 'send'
  | 'eyeOff'
  | 'bell'
  | 'heart'
  | 'eye'
  | 'download'
  | 'doc'
  | 'book'
  | 'trendingUp'
  | 'shield'
  | 'star'
  | 'cake'
  | 'ticket'
  | 'history'
  | 'userPlus'
  | 'quote'
  | 'drop'
  | 'share'
  | 'clock'
  | 'ban'
  | 'unlock'
  | 'checkCircle'
  | 'calendarOff'
  | 'external'
  | 'mic'
  | 'play'
  | 'pause'
  | 'paw'
  | 'link'
  | 'feed'
  | 'pin'
  | 'poll'
  | 'reply'
  // Added for BetterReads (the Want to read bookmark and the formats of an edition), on the same grid:
  | 'bookmark'
  | 'bookmarkPlus'
  | 'hardcover'
  | 'paperback'
  | 'tablet'
  | 'audiobook'
  | 'phone'
  | 'bellOff'
</script>

<script setup lang="ts">
// The icon set: Lucide (through @nuxt/icon, bundled offline by nuxt.config.ts) on the 24-unit grid, plus
// the layer's own drawings for the reader's line and margin steps (app/utils/icons.ts). Hairline strokes
// with round caps, stroke = currentColor, so an icon takes the colour of its text: Lucide ships stroke-width
// 2, stripped in `customize` so the `--stroke-icon` / `--stroke-icon-bold` weights apply.
// Decorative: the control around it carries the label. `bold` is the active tab's weight.
// An app draws its own version of a named icon with `ui.icons` (app.config.ts): the SVG markup of its
// shapes, in the same 24-unit grid, replaces the layer's drawing for that name. It is app code, not user input.
import { lucideIconId } from '../../utils/icons'

const props = withDefaults(
  defineProps<{
    /** Which icon of the set to draw. */
    name: IconName
    /** Its width and height in px. Default: 22. */
    size?: number
    /** The heavier stroke of an active tab. Default: false. */
    bold?: boolean
  }>(),
  { size: 22, bold: false },
)
const appIcons = computed(() => (useAppConfig().ui as { icons?: Partial<Record<IconName, string>> }).icons)
const override = computed(() => appIcons.value?.[props.name])
const lucideName = computed(() => lucideIconId(props.name))

/** Lucide draws its paths with stroke-width 2; drop it so the icon's hairline (or bold) weight inherits. */
function customize(body: string) {
  return body.replace(/\sstroke-width="[^"]*"/g, '')
}
</script>

<template>
  <Icon
    v-if="lucideName && !override"
    mode="svg"
    :name="lucideName"
    :size="size"
    :style="{ strokeWidth: bold ? 'var(--stroke-icon-bold)' : 'var(--stroke-icon)' }"
    :customize="customize"
    aria-hidden="true"
    class="shrink-0"
  />
  <svg
    v-else
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="shrink-0"
    :style="{ strokeWidth: bold ? 'var(--stroke-icon-bold)' : 'var(--stroke-icon)' }"
  >
    <template v-if="override"><g v-html="override" /></template>
    <!-- The reader's own glyphs, on the same 24-unit grid: line spacing, tight to airy (four lines of text set closer or further apart). -->
    <path v-else-if="name === 'leading0'" d="M5 8.5h14M5 11h14M5 13.5h14M5 16h9" />
    <path v-else-if="name === 'leading1'" d="M5 7h14M5 10.5h14M5 14h14M5 17.5h9" />
    <path v-else-if="name === 'leading2'" d="M5 5.5h14M5 10h14M5 14.5h14M5 19h9" />
    <path v-else-if="name === 'leading3'" d="M5 4h14M5 9.5h14M5 15h14M5 20.5h9" />
    <!-- Margins, edge to edge to wide: a page with its text set wider or narrower. -->
    <template v-else-if="name.startsWith('margins')">
      <rect x="4" y="3.5" width="16" height="17" rx="2" />
      <path v-if="name === 'margins0'" d="M5.5 7h13M5.5 10h13M5.5 13h13M5.5 16h13M5.5 19h8" />
      <path v-else-if="name === 'margins1'" d="M7 8h10M7 11h10M7 14h10M7 17h6" />
      <path v-else-if="name === 'margins2'" d="M8.5 8h7M8.5 11h7M8.5 14h7M8.5 17h4" />
      <path v-else d="M10 8h4M10 11h4M10 14h4M10 17h2.5" />
    </template>
  </svg>
</template>
