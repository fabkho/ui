<script setup lang="ts">
import UiButton from './Button.vue'
import UiIcon from './Icon.vue'
import { useModalLayer } from '../../composables/useModalLayer'
import { useUiText } from '../../composables/useUiText'

// A screen-edge "Good to know" introduction: grabber, eyebrow, serif title, round ✕,
// illustrated tip rows and one full-width primary action. Plain data in, so any release can
// mount it; copy, art, eligibility and seen storage stay in the app. ✕, Escape, a backdrop
// tap, the system Back and the action close it and emit `dismiss`; the action also emits
// `action` for the screen's destination. The layer owns inert, scroll lock, focus trap,
// focus restore, history and stacking through useModalLayer.

export interface FeatureIntroTip {
  id: string
  title: string
  text: string
  art?: string
}

export interface FeatureIntroData {
  eyebrow: string
  title: string
  tips: readonly FeatureIntroTip[]
  /** Full-width primary action label ("Get me there"). */
  dismissLabel: string
  /** Round ✕ accessible name; defaults to ui.text.close. */
  closeLabel?: string
}

const open = defineModel<boolean>('open', { required: true })
const props = withDefaults(
  defineProps<{
    intro: FeatureIntroData
    /** Names the panel and its parts: `<testid>`, `<testid>.scrim`, `.grabber`, `.eyebrow`, `.title`, `.close`, `.tips`, `.tip`, `.art`, `.tipTitle`, `.tipText`, `.action`. */
    testid?: string
  }>(),
  { testid: 'featureIntro' },
)

const emit = defineEmits<{
  /** Every close path (✕, Escape, backdrop tap, primary action, system Back or route change). */
  dismiss: []
  /** The primary action was pressed, after `close()` (so `dismiss` comes first). */
  action: []
}>()

defineSlots<{
  /** The illustration inside a tip's decorative circle (aria-hidden); empty without it. */
  art?: (props: { tip: FeatureIntroTip }) => unknown
  /** Replaces the inner content of a tip row (art and text). */
  tip?: (props: { tip: FeatureIntroTip; index: number }) => unknown
}>()

const uiText = useUiText()
const closeLabel = computed(() => props.intro.closeLabel?.trim() || uiText.value.close)
const titleId = useId()

const scrim = useTemplateRef<HTMLElement>('scrim')
const panel = useTemplateRef<HTMLElement>('panel')
const title = useTemplateRef<HTMLElement>('title')

function close() {
  if (!open.value) return
  open.value = false
  emit('dismiss')
}

function act() {
  close()
  emit('action')
}

const { afterLeave, level, isTop } = useModalLayer(open, {
  elements: () => [scrim.value, panel.value],
  initialFocus: () => title.value ?? panel.value,
  close,
})

/** Stack slot of the live layer: scrim/panel z rise by 20 so a child layer sits above its parent's panel. */
const layerRank = computed(() => Math.max(0, level.value))
const scrimStyle = computed(() => ({ zIndex: 40 + layerRank.value * 20 }))
const panelStyle = computed(() => ({ zIndex: 50 + layerRank.value * 20 }))

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return
  if (!isTop()) return
  event.stopImmediatePropagation()
  close()
}

watch(open, (isOpen) => {
  if (!import.meta.client) return
  if (isOpen) window.addEventListener('keydown', onKeydown)
  else window.removeEventListener('keydown', onKeydown)
})

onMounted(() => {
  if (import.meta.client && open.value) window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  if (!import.meta.client) return
  window.removeEventListener('keydown', onKeydown)
})

defineExpose({ panel, scrim })
</script>

<template>
  <Teleport to="body">
    <Transition name="feature-intro-scrim">
      <div
        v-if="open"
        ref="scrim"
        class="fixed inset-0 bg-scrim"
        :style="scrimStyle"
        aria-hidden="true"
        :data-testid="`${testid}.scrim`"
        @click="close"
      />
    </Transition>
    <Transition name="feature-intro-sheet" @after-leave="afterLeave">
      <section
        v-if="open"
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        class="screen-bottom fixed inset-x-0 mx-auto flex max-h-[calc(100dvh-var(--spacing-xl))] w-full max-w-(--size-max-content) flex-col overflow-y-auto overscroll-contain rounded-t-sheet border-t-(length:--stroke-hairline) border-hairline-strong bg-surface-sheet shadow-sheet outline-none"
        :style="panelStyle"
        :data-testid="testid"
      >
        <span
          class="mx-auto mt-sm mb-md h-(--size-grabber-height) w-(--size-grabber) shrink-0 rounded-pill bg-ink-ghost"
          aria-hidden="true"
          :data-testid="`${testid}.grabber`"
        />

        <div class="flex items-start justify-between gap-sm px-ml">
          <div class="min-w-0">
            <p class="eyebrow text-accent-ink" :data-testid="`${testid}.eyebrow`">
              {{ intro.eyebrow }}
            </p>
            <h2
              :id="titleId"
              ref="title"
              tabindex="-1"
              class="mt-xxs font-serif text-large-title font-medium text-ink wrap-anywhere focus:outline-none"
              :data-testid="`${testid}.title`"
            >
              {{ intro.title }}
            </h2>
          </div>
          <button
            type="button"
            class="flex size-(--size-touch) shrink-0 items-center justify-center rounded-pill border border-hairline-strong bg-surface-sheet text-ink"
            :aria-label="closeLabel"
            :title="closeLabel"
            :data-testid="`${testid}.close`"
            @click="close"
          >
            <UiIcon name="close" :size="20" aria-hidden="true" />
          </button>
        </div>

        <ul class="mt-md flex flex-col px-ml" :data-testid="`${testid}.tips`">
          <li
            v-for="(tip, index) in intro.tips"
            :key="tip.id"
            class="flex items-center gap-ms border-t-(length:--stroke-hairline) border-hairline py-ms"
            :data-tip-id="tip.id"
            :data-testid="`${testid}.tip`"
          >
            <slot name="tip" :tip="tip" :index="index">
              <span
                class="flex size-(--spacing-xxxl) shrink-0 items-center justify-center overflow-hidden rounded-pill border border-hairline bg-surface p-xs"
                aria-hidden="true"
                :data-art="tip.art"
                :data-testid="`${testid}.art`"
              >
                <slot name="art" :tip="tip" />
              </span>
              <div class="min-w-0">
                <h3 class="text-body font-semibold text-ink" :data-testid="`${testid}.tipTitle`">
                  {{ tip.title }}
                </h3>
                <p class="mt-xxs text-caption text-ink-muted" :data-testid="`${testid}.tipText`">
                  {{ tip.text }}
                </p>
              </div>
            </slot>
          </li>
        </ul>

        <div class="mt-md shrink-0 px-ml pb-[max(var(--spacing-lg),var(--safe-area-bottom))]">
          <UiButton block size="lg" :data-testid="`${testid}.action`" @click="act">
            {{ intro.dismissLabel }}
          </UiButton>
        </div>
      </section>
    </Transition>
  </Teleport>
</template>

<style scoped>
.feature-intro-sheet-enter-active {
  transition: transform var(--duration-sheet) var(--ease-sheet);
}
.feature-intro-sheet-leave-active {
  transition: transform var(--duration-sheet-exit) var(--ease-exit);
}
.feature-intro-sheet-enter-from,
.feature-intro-sheet-leave-to {
  transform: translateY(100%);
}

.feature-intro-scrim-enter-active {
  transition: opacity var(--duration-sheet) var(--ease-standard);
}
.feature-intro-scrim-leave-active {
  transition: opacity var(--duration-sheet-exit) var(--ease-exit);
}
.feature-intro-scrim-enter-from,
.feature-intro-scrim-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .feature-intro-sheet-enter-active,
  .feature-intro-sheet-leave-active,
  .feature-intro-scrim-enter-active,
  .feature-intro-scrim-leave-active {
    transition: none;
  }
  .feature-intro-sheet-enter-from,
  .feature-intro-sheet-leave-to {
    transform: none;
  }
}
</style>
