import { computed, shallowRef, watch, type Ref } from 'vue'
import { latestRequest, type GifItem, type GifSearch } from '../utils/chat/gif'

/** Where the search stands: idle (closed), loading a first page, ready, paging (loading more), or failed. */
export type GifSearchStatus = 'idle' | 'loading' | 'ready' | 'paging' | 'error'

/** The options of `useGifSearch`: the topic feed keys it opens on (the first) and returns to when words are cleared. */
export interface GifSearchOptions {
  /** The feed keys, in the order they are offered; the first is the opening topic. Default: `['']`. */
  feeds?: readonly string[] | (() => readonly string[])
  /** How long typing waits before it searches, in ms. Default: 400. */
  debounceMs?: number
}

/**
 * A GIF search as the palette drives it (UiGifPalette): a topic feed loads at once; words take
 * precedence, debounced, and clearing them returns to the feed last chosen. A slow answer to an
 * earlier search never replaces a newer one (`latestRequest`), a failed first page clears the
 * grid, a failed further page keeps the pages already loaded and retries only that page.
 */
export function useGifSearch(open: Readonly<Ref<boolean>>, search: GifSearch, options: GifSearchOptions = {}) {
  const feedKeys = computed(() => (typeof options.feeds === 'function' ? options.feeds() : options.feeds ?? ['']))
  const firstFeed = () => feedKeys.value[0] ?? ''
  const debounceMs = options.debounceMs ?? 400

  const query = shallowRef('')
  const words = computed(() => query.value.trim())
  const feed = shallowRef(firstFeed())
  /** The chosen topic: none while there are search words (or without a feed). */
  const chosen = computed(() => (!words.value && feed.value ? feed.value : null))
  const items = shallowRef<GifItem[]>([])
  const next = shallowRef<number | null>(null)
  const status = shallowRef<GifSearchStatus>('idle')
  const error = shallowRef<string | null>(null)
  const requests = latestRequest()

  /** Choose a topic: its feed loads at once, the search words are cleared (and it wins over typing). */
  function choose(topic: string) {
    feed.value = topic
    query.value = ''
  }

  async function load() {
    const ticket = requests.start()
    const page = next.value
    status.value = page === null ? 'loading' : 'paging'
    error.value = null
    const result = await search(words.value, page ?? 1, feed.value)
    if (!requests.isCurrent(ticket)) return
    if (!result.data) {
      if (page === null) items.value = []
      error.value = result.error
      status.value = 'error'
      return
    }
    items.value = page === null ? result.data.items : [...items.value, ...result.data.items]
    next.value = result.data.next
    status.value = 'ready'
  }

  watch(
    [open, feed, words],
    ([active, , q], _, onCleanup) => {
      next.value = null
      error.value = null
      if (!active) {
        choose(firstFeed())
        items.value = []
        status.value = 'idle'
        return
      }
      // Invalidate the previous search as soon as typing starts, not after the debounce.
      status.value = 'loading'
      const timer = q ? setTimeout(load, debounceMs) : undefined
      if (!q) void load()
      onCleanup(() => {
        clearTimeout(timer)
        requests.cancel()
      })
    },
    { immediate: true },
  )

  /** Ask for the next page (when a page is loaded and another follows). */
  function loadMore() {
    if (status.value === 'ready' && next.value !== null) return load()
  }

  return { query, feeds: feedKeys, feed, chosen, choose, items, next, status, error, loadMore, retry: load }
}
