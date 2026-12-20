<script setup lang="ts">
import UiButton from './Button.vue'
import UiIcon from './Icon.vue'
import UiSkeleton from './Skeleton.vue'
import type { IconName } from './Icon.vue'
import { useGifSearch } from '../../composables/useGifSearch'
import { useKeyboardViewport } from '../../composables/useKeyboardInset'
import { useModalLayer } from '../../composables/useModalLayer'
import { useScrollable } from '../../composables/useScrollable'
import { useSwipeDown } from '../../composables/useSwipeDown'
import { useUiText } from '../../composables/useUiText'
import { syncLayerInert } from '../../utils/layerInert'
import { fillWords } from '../../utils/chat/words'
import type { GifItem, GifSearch } from '../../utils/chat/gif'

// A compact, bottom-anchored GIF palette: a clear backdrop over the page while the composer's own
// rail stays lit, a panel that sits above the composer dock (`dock`, its measured height kept as a
// CSS variable) and follows the soft keyboard (`useKeyboardViewport`, pinned as the composer is).
// Topic pills (the app's `feeds`, each with an optional icon and query for a provider's share
// count) and the close button lead; then the results region (three columns, skeletons, empty line,
// errors with retry, load more), the hint line and the search field. A quote or several lines of
// draft make the composer taller: the dock's real height is measured, not estimated.
//
// Close semantics: a tap on the backdrop (`scrim`), Escape (from inside the layer or from the page
// body), a swipe down (`useSwipeDown`), the close button, picking a GIF, or the system Back
// (`useModalLayer`). While it fades out the node is made inert synchronously (`syncLayerInert`)
// and takes no pointer events, so a second tap in the fade cannot send another GIF.
//
// The provider (`search`: `(q, page, feed) => Promise<GifResult>`) and its own words are the app's:
// `feeds` labels, `placeholder`, `hint`, `closeLabel`, `attribution` or the `attribution` slot
// (style the brand with a `.brand` element inside). The interface words are `ui.text.chat.gifPicker`
// (`useUiText`). `testid` defaults to `chat`: `<testid>.gifPicker`, `.gifPicker.scrim`,
// `.gifPicker.close`, `.gifResults`, `.gifSearch`, `.gif`, `.gifFeeds` / `.gifFeed` (with
// `data-feed`), `.gifHeading`, `.gifNone`, `.gifError`, `.gifRetry`, `.gifMore`,
// `.gifHint`, `.gifAttribution`.
type PaletteFeed = {
  key: string
  label: string
  /** One of the base's glyphs before the label. */
  icon?: IconName
  /** The search a topic hands out with a pick (a provider's share count); '' for none. */
  query?: string
}

const open = defineModel<boolean>('open', { required: true })
const props = withDefaults(
  defineProps<{
    /** The element the palette sits above (the composer dock): its height is measured as `--dock`. */
    dock?: HTMLElement | null
    /** The provider: a page of GIFs for the search words, or the chosen feed while there are none. */
    search: GifSearch
    /** The topic feeds; the palette opens on the first, and none are drawn without any. */
    feeds?: readonly PaletteFeed[]
    /** The panel's accessible name. Default: `ui.text.chat.gifPicker.title`. */
    title?: string
    /** The field's placeholder (a provider may prescribe it); `ui.text.chat.gifPicker.search` without one. */
    placeholder?: string
    /** The line under the results. Default: `ui.text.chat.gifPicker.hint`. */
    hint?: string
    /** The close button's accessible name. Default: `ui.text.chat.gifPicker.close`. */
    closeLabel?: string
    /** The provider's attribution; the `attribution` slot replaces it and may carry markup. */
    attribution?: string
    /** Prefix of its test ids. Default: `chat`. */
    testid?: string
  }>(),
  {
    dock: null,
    feeds: () => [],
    title: undefined,
    placeholder: undefined,
    hint: undefined,
    closeLabel: undefined,
    attribution: undefined,
    testid: 'chat',
  },
)
/** `q`: the words that found it (or the feed's own query), for a provider's share count. */
const emit = defineEmits<{
  /** A GIF was picked (the palette closes; the app sends it). */
  pick: [gif: GifItem, q: string]
}>()
defineSlots<{
  /** The provider's attribution in the topics row, in place of the `attribution` text. */
  attribution?: () => unknown
}>()

const uiText = useUiText()
const words = computed(() => uiText.value.chat.gifPicker)
const dialogTitle = computed(() => props.title ?? words.value.title)
const hintText = computed(() => props.hint ?? words.value.hint)
const closeText = computed(() => props.closeLabel ?? words.value.close)
const placeholderText = computed(() => props.placeholder ?? words.value.search)

const { query, chosen, choose, items, next, status, error, loadMore, retry } = useGifSearch(open, props.search, {
  feeds: () => props.feeds.map(one => one.key),
})
const selectedFeed = computed(() => props.feeds.find(one => one.key === chosen.value) ?? null)
const topic = computed(() => selectedFeed.value?.label ?? query.value.trim())
const busy = computed(() => status.value === 'loading' || status.value === 'paging')
const group = useId()

const panel = useTemplateRef<HTMLElement>('panel')
const layer = useTemplateRef<HTMLElement>('layer')
const results = useTemplateRef<HTMLElement>('results')
const scrollable = useScrollable(results)

function close() {
  open.value = false
}

function pick(gif: GifItem) {
  emit('pick', gif, query.value.trim() || selectedFeed.value?.query || '')
  close()
}

function onWindowKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || !open.value) return
  event.preventDefault()
  close()
}
watch(
  open,
  (active, _, onCleanup) => {
    if (!import.meta.client || !active) return
    window.addEventListener('keydown', onWindowKeydown)
    onCleanup(() => window.removeEventListener('keydown', onWindowKeydown))
  },
  { immediate: true },
)
// The leaving Transition node is not patched by Vue, so make it inert synchronously, before the fade starts.
watch(open, active => syncLayerInert(layer.value, active), { flush: 'sync' })
const { afterLeave } = useModalLayer(open, { elements: () => [layer.value], initialFocus: () => panel.value, close })
const { handlers, dragStyle } = useSwipeDown(close)
const { room, shown } = useKeyboardViewport(() => open.value, { pin: true })

// A quote or several lines of draft can make the capsule taller. Reserve its actual height, not a second
// estimate of the composer's layout. The thread and this layer share the same keyboard reading.
const dockHeight = shallowRef(0)
watch(
  [open, () => props.dock],
  ([active, dock], _, onCleanup) => {
    if (!active || !dock) return
    const measure = () => {
      dockHeight.value = dock.offsetHeight
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(dock)
    onCleanup(() => observer.disconnect())
  },
  { flush: 'post' },
)

watch(status, (state) => {
  if (state === 'loading') results.value?.scrollTo({ top: 0 })
})

// Retry and Load more can disappear under the finger when a request settles. If that drops focus to the page body, keep it in the
// results region so Escape still reaches the palette (the layer's own keydown only sees keys that start inside it).
watch(
  [error, next],
  async () => {
    await nextTick()
    if (!import.meta.client || !open.value) return
    if (document.activeElement === document.body) results.value?.focus({ preventScroll: true })
  },
  { flush: 'post' },
)
</script>

<template>
  <Teleport to="body">
    <Transition name="palette" @after-leave="afterLeave">
      <!-- The clear backdrop leaves the rail visible. Tapping the lit chip again dismisses the modal. -->
      <div v-if="open" ref="layer" class="fixed inset-0 z-50" :inert="!open" @keydown.esc.stop.prevent="close">
        <div class="absolute inset-0 touch-none" aria-hidden="true" :data-testid="`${testid}.gifPicker.scrim`" @click="close" />
        <div
          class="placement screen-bottom pointer-events-none fixed inset-x-0 flex items-end justify-center"
          :data-keyboard="shown || undefined"
          :style="{ '--palette-dock': `${dockHeight}px`, '--palette-room': room ? `${room}px` : '100dvh' }"
        >
          <section
            ref="panel"
            :inert="!open"
            role="dialog"
            aria-modal="true"
            :aria-label="dialogTitle"
            tabindex="-1"
            class="panel pointer-events-auto flex w-full max-w-(--size-max-content) flex-col rounded-xl bg-surface-sheet px-ms pt-xs pb-ms text-ink shadow-palette outline-none edge"
            :data-testid="`${testid}.gifPicker`"
            :style="dragStyle"
            v-on="handlers"
          >
            <div class="topics-row flex shrink-0 flex-wrap items-center gap-x-sm gap-y-xs py-xs">
              <div
                v-if="feeds.length"
                class="topics relative isolate flex rounded-pill"
                role="radiogroup"
                :aria-label="words.feedsLabel"
                :data-testid="`${testid}.gifFeeds`"
              >
                <label
                  v-for="feed in feeds"
                  :key="feed.key"
                  class="topic relative flex items-center justify-center rounded-pill text-caption font-medium text-ink-muted"
                >
                  <input
                    type="radio"
                    class="absolute inset-0 size-full cursor-pointer opacity-0"
                    :name="group"
                    :value="feed.key"
                    :checked="chosen === feed.key"
                    :aria-checked="chosen === feed.key"
                    :data-testid="`${testid}.gifFeed`"
                    :data-feed="feed.key"
                    @change="choose(feed.key)"
                  >
                  <UiIcon v-if="feed.icon" class="glyph" :name="feed.icon" :size="14" bold />
                  {{ feed.label }}
                </label>
              </div>
              <div class="ml-auto flex min-w-0 items-center gap-sm">
                <span
                  v-if="attribution || $slots.attribution"
                  class="attribution text-meta text-ink-muted"
                  :data-testid="`${testid}.gifAttribution`"
                >
                  <slot name="attribution">{{ attribution }}</slot>
                </span>
                <button
                  type="button"
                  class="close grid size-(--size-touch) shrink-0 place-items-center rounded-pill text-ink-muted"
                  :aria-label="closeText"
                  :data-testid="`${testid}.gifPicker.close`"
                  @click="close"
                >
                  <span class="grid place-items-center rounded-pill bg-fill"><UiIcon name="close" :size="20" /></span>
                </button>
              </div>
            </div>

            <p class="sr-only" role="status" :data-testid="`${testid}.gifHeading`">
              {{ busy ? words.loading : status === 'ready' && items.length ? fillWords(words.results, { q: topic }) : '' }}
            </p>
            <div
              ref="results"
              class="results scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-md"
              :class="{ fades: scrollable && items.length && !error }"
              :tabindex="scrollable ? 0 : -1"
              role="region"
              :aria-label="fillWords(words.results, { q: topic })"
              :aria-busy="busy"
              :data-status="status"
              :data-testid="`${testid}.gifResults`"
            >
              <div v-if="status === 'loading' && !items.length" class="grid grid-cols-3 gap-xs" aria-hidden="true">
                <UiSkeleton v-for="n in 9" :key="n" :wave="n / 12" class="tile rounded-sm" />
              </div>
              <p v-else-if="status === 'ready' && !items.length" class="py-md text-center text-body text-ink-muted" role="status" :data-testid="`${testid}.gifNone`">
                {{ fillWords(words.none, { q: topic }) }}
              </p>
              <div v-else-if="items.length" class="grid grid-cols-3 gap-xs" :class="status === 'loading' && 'opacity-50'" :inert="status === 'loading'">
                <button
                  v-for="(gif, i) in items"
                  :key="`${gif.id}:${i}`"
                  type="button"
                  class="tile relative w-full overflow-hidden rounded-sm bg-fill focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                  :aria-label="gif.title ? fillWords(words.pickTitled, { title: gif.title }) : fillWords(words.pick, { n: i + 1 })"
                  :data-gif-id="gif.id"
                  :data-testid="`${testid}.gif`"
                  @click="pick(gif)"
                >
                  <img :src="gif.preview" alt="" loading="lazy" decoding="async" class="absolute inset-0 size-full object-cover">
                </button>
              </div>
              <div v-if="error" class="flex flex-col items-center gap-xs py-sm">
                <p class="rounded-md bg-error-soft px-md py-sm text-center text-caption" role="alert" :data-testid="`${testid}.gifError`">{{ error }}</p>
                <UiButton tone="secondary" size="md" :data-testid="`${testid}.gifRetry`" @click="retry">{{ words.retry }}</UiButton>
              </div>
              <div v-else-if="next !== null" class="flex justify-center py-sm">
                <UiButton tone="plain" size="md" :disabled="busy" :data-testid="`${testid}.gifMore`" @click="loadMore">{{ busy ? words.loading : words.more }}</UiButton>
              </div>
            </div>

            <p class="hint grid min-h-(--spacing-xl) shrink-0 place-items-center text-center font-mono text-eyebrow font-medium tracking-widest text-ink-muted uppercase" :data-testid="`${testid}.gifHint`">{{ hintText }}</p>
            <label class="flex min-h-(--size-touch) shrink-0 items-center gap-sm rounded-pill bg-fill px-inset text-ink-muted focus-within:outline-2 focus-within:outline-accent">
              <UiIcon name="search" :size="19" />
              <input
                v-model="query"
                type="search"
                autocomplete="off"
                enterkeyhint="search"
                class="min-h-(--size-touch) w-full min-w-0 text-body-large text-ink outline-none placeholder:text-ink-faint"
                :placeholder="placeholderText"
                :aria-label="placeholderText"
                :data-testid="`${testid}.gifSearch`"
              >
            </label>
          </section>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.placement {
  height: var(--palette-room);
  margin-bottom: var(--keyboard-inset, 0px);
  padding-inline: calc(var(--safe-area-left) + var(--spacing-ms)) calc(var(--safe-area-right) + var(--spacing-ms));
  /* On short screens give up the space above the palette first, then overlap the dock only as a last resort. */
  padding-top: calc(var(--bar-top) + var(--spacing-sm));
  padding-bottom: clamp(0px, calc(var(--palette-room) - 12rem - var(--bar-top) - var(--spacing-sm)), calc(var(--palette-dock) + var(--float-bottom) + var(--spacing-ms)));
}
.placement[data-keyboard]:has(input[type='search']:focus) {
  --float-bottom: var(--spacing-sm);
}
.panel {
  container-type: size;
  height: min(25.5625rem, 100%);
  transition: transform var(--duration-sheet) var(--ease-sheet);
}
.topics-row {
  margin-right: calc((var(--size-touch) - 34px) / -2);
}
.close > span {
  width: 34px;
  aspect-ratio: 1;
}
.tile {
  aspect-ratio: 1.17;
  min-height: var(--size-touch);
}
.results.fades:not(:focus-within) {
  mask-image: linear-gradient(var(--color-ink) 86%, transparent);
}
.results.fades::after {
  content: '';
  display: block;
  height: 14%;
}
.attribution :slotted(.brand) {
  font-weight: 600;
  letter-spacing: 0.04em;
}
@container (width < 20rem) {
  .attribution {
    font-size: var(--text-eyebrow);
  }
}
@container (height < 19rem) {
  .hint {
    display: none;
  }
  .results {
    margin-bottom: var(--spacing-sm);
  }
}
.palette-enter-active {
  transition: opacity var(--duration-standard) var(--ease-standard);
}
.palette-leave-active {
  transition: opacity var(--duration-exit) var(--ease-exit);
  pointer-events: none;
}
.palette-leave-active .panel {
  pointer-events: none;
}
.palette-enter-from,
.palette-leave-to {
  opacity: 0;
}
/* The 34 px track and 28 px pill sit inside the radio's full touch target. */
.topics {
  padding-inline: calc((var(--spacing-xs) + var(--spacing-xxs)) / 2);
}
.topics::before,
.topic::before {
  content: '';
  position: absolute;
  inset: calc((var(--size-touch) - 34px) / 2) 0;
  z-index: -1;
  border-radius: inherit;
}
.topics::before {
  background: var(--color-fill);
  box-shadow: inset 0 0 0 var(--stroke-hairline) var(--color-hairline);
}
.topic {
  width: max(5.875rem, var(--size-touch));
  min-width: max-content;
  min-height: var(--size-touch);
  padding-inline: var(--spacing-sm);
  gap: calc((var(--size-touch) - 34px) / 2);
  white-space: nowrap;
}
.topic::before {
  inset-block: var(--spacing-sm);
  transition: background-color var(--duration-quick) var(--ease-standard);
}
.topic:has(:checked) {
  color: var(--color-accent-ink);
}
.topic:has(:checked)::before {
  background-color: var(--color-accent-soft);
  box-shadow: inset 0 0 0 var(--stroke-hairline) color-mix(in srgb, var(--color-accent) 28%, transparent);
}
.topic:has(:focus-visible)::before {
  outline: var(--stroke-focus) solid var(--color-accent);
}
@container (width < 22rem) {
  .topic {
    width: 5.5rem;
  }
}
@container (width < 21rem) {
  .topic {
    width: 4.75rem;
  }
  .glyph {
    display: none;
  }
}
@container (width < 19rem) {
  .topic {
    width: max(var(--size-touch), calc(50cqw - 4.625rem));
    font-size: var(--text-meta);
  }
}
</style>
