# @fabkho/ui

The shared UI base of Bookretreats and BetterReads: a Nuxt layer with the `Ui*` components, composables,
utils and a Tailwind v4 stylesheet, themed only through CSS variables. It started as Libellus' design system
(fabkho/libellus) and keeps its names: props, slots, events, utilities and token names are not renamed; a
change is additive and listed in [CHANGELOG.md](CHANGELOG.md).

**Documentation is Storybook: https://fabkho.github.io/ui/.** Every component has a page there with its
description, props, slots and events, its states in two themes, and an accessibility check. This README
covers only what Storybook does not: installing the base, the contract an app must meet, and the rules.

## Install

`package.json`, pinned to a release tag (never a branch; the lockfile pins the commit):

```json
"dependencies": { "@fabkho/ui": "github:fabkho/ui#v0.6.0" }
```

Nothing is published to npm. The app also has `nuxt`, `vue` and `vue-router` (peer dependencies).

`ui.config.ts` and `nuxt.config.ts`:

```ts
// ui.config.ts
export const uiLayer = () => process.env.UI_LAYER || '@fabkho/ui'
```

```ts
// nuxt.config.ts
import { uiLayer } from './ui.config'
export default defineNuxtConfig({
  extends: uiLayer(),
  vite: { optimizeDeps: { include: ['@fabkho/ui > thumbhash'] } },
})
```

`UI_LAYER=/path/to/ui` points an app at a local checkout (no `pnpm link`). Base files are imported as
`#layers/ui/app/...`, e.g. `import type { IconName } from '#layers/ui/app/components/ui/Icon.vue'`,
`#layers/ui/app/utils/chat/timeline`; the stylesheet is `@import '#layers/ui/app/assets/css/ui.css'`
(or `@fabkho/ui/app/assets/css/ui.css` in a checked-in `main.css`, which always reads the installed copy).

`main.css`: `@import 'tailwindcss'`, the app's generated tokens, the app's fonts, then
`@import '@fabkho/ui/app/assets/css/ui.css'`. `ui.css` carries its own `@source`, so Tailwind scans the
layer's components.

## The contract an app meets

1. **Tokens.** The app defines every CSS variable the layer reads (its generated token file). The list is in
   `testing/contract.mjs`; the app's test runs it against its own tokens:

   ```ts
   import { readFileSync } from 'node:fs'
   import { expect, it } from 'vitest'
   import { layerContract } from '@fabkho/ui/testing/contract.mjs'

   it('the base reads only what this app defines', () => {
     const found = layerContract({ tokensCss: readFileSync('app/assets/css/tokens.generated.css', 'utf8') })
     expect(found).toEqual({ importsFromApp: [], missingVariables: [], missingCloths: [], rawCurves: [] })
   })
   ```

   Families: colours (`--color-*`, incl. `cloth1…6`), elevation (`shadow-*`), `--opacity-glow` and `--opacity-halo`,
   blur, spacing, radius, sizes, strokes, `--font-sans|mono|serif`, text styles, `--duration-*` and `--ease-*`,
   `color-scheme`. Optional, with fallbacks: `--glass-solid`, `--glass-scale`, `--veil-solid`, `--size-target`, `--avatar-stack-ring` (the ring round a stack of faces),
   `--composer-tone-{neutral,accent,quiet}-{bg,fg}` (the split send button's cues),
   `--hit-up`, `--hit-down`, `--spacing-sheet-card` (the title-layout close icon, 18 px fallback). Themes are
   `html[data-theme='<name>']`; only colours change between them.
2. **Copy** (`app.config.ts`, `ui.text`). English defaults; an app overrides them:

   ```ts
   export default defineAppConfig({ ui: { text: { cancel: 'Abbrechen', offline: 'Offline', etAl: 'u. a.', more: 'Mehr', less: 'Weniger' } } })
   ```

   An app with a language switch keeps them current with `updateAppConfig`. The chat's words are
   `ui.text.chat.*` (Storybook's chat pages list them); `ui.text.dismiss` (default `Dismiss`) names a floating
   toast's dismiss control (`UiUndoToast`); `useUiText()` reads them in components.
3. **Other app config keys**, all optional:
   - `ui.icons`: SVG shapes on the 24-unit grid under an `IconName`; a name left out keeps the layer's drawing (Lucide, or the layer's own glyph for `leading0`–`leading3` / `margins0`–`margins3`). It replaces the layer's drawing for that name only.
   - `ui.cover.sources(src, size)` and `ui.cover.artworkOf(url)`: how an app's cover CDN sizes and names its images.
   - `ui.ambient.grain`: `image` (default) or `inline`.
   - `ui.sheet.headerMode`: `legacy` (default), `fixed`, `overlay` or `none`; `ui.sheet.headerLayout`: `centered` (default) or `title` (the Friends-style sheet header). Per-sheet props win.
4. **Overrides are visible.** Nuxt gives an app's file priority over a base file of the same name (an app's
   `app/components/ui/Cover.vue` replaces `UiCover`). The base logs each one once in dev, and `layerOverrides()`
   from `@fabkho/ui/testing/overrides.mjs` lists them (plain Node). An app's test pins the list it means:

   ```ts
   import { layerOverrides } from '@fabkho/ui/testing/overrides.mjs'
   const overrides = layerOverrides({ app: 'app', layer: process.env.UI_LAYER }).map((o) => o.name)
   expect(overrides).toEqual([]) // the allow-list: the names the app replaces on purpose
   ```

5. **Router.** `router.options.ts` makes the system Back close the top sheet or dialog (`useBackDismiss`). An app
   with its own `history` wraps it the same way: `listenForBack(); normalizeColdEntry(base); return keepsForeignLayers(createWebHistory(base))`.
   `normalizeColdEntry` promotes an address-marked layer entry on cold load before the adapter reads `history.state`. A layer opts into an
   address with `useBackDismiss(..., { layerHref })` — a router-resolved internal path (`/book/K?with=…`, no origin), or a getter/reactive
   value for edition replacement; invalid or absent keeps the legacy same-address entry. A reload therefore opens the clean page at that
   address, and Back still closes the layer without a page change.
6. **Releases.** Nothing is pushed into an app. Each app pulls a release with a bump pull request that its owner
   reviews; the app keeps its pinned tag until then, and can pin an older one again (the rollback).

## Icons

`UiIcon` draws **Lucide** icons (`lucide:*`, by Iconify) through **`@nuxt/icon`**; the layer's `nuxt.config.ts`
registers the module and ships the icons as inline SVG from a build-time client bundle. The whole set is the
93 `IconName`s (`app/components/ui/Icon.vue`); the name → Lucide mapping lives in
`app/utils/icons.ts`.

- **Bundled offline, never the Iconify API.** `provider: 'none'`, `fallbackToApi: false`, `serverBundle: false`
  and `clientBundle.icons` set to the mapped ids only: a client-only/`nuxt generate` app renders the icons with no
  request to `api.iconify.design`, including for the offline PWA. Only the mapped icons ship, not the ~2,300-icon
  Lucide collection. Consumers get the module and data through the layer.
- **Weight.** Lucide ships stroke-width 2; `UiIcon` strips it so the layer's `--stroke-icon` (1.5) applies and
  `bold` switches to `--stroke-icon-bold` (1.7). Strokes take `currentColor`, with round caps and joins; the icon
  is `aria-hidden`.
- **Own drawings.** Where Lucide has no equivalent — the reader's segment steps `leading0`–`leading3` and
  `margins0`–`margins3` — `UiIcon` keeps the layer's own drawing on the same 24-unit grid.
- **App overrides still work.** An app's `ui.icons` SVG markup (24-unit grid) replaces the drawing for that name,
  Lucide or own; a name left out keeps the layer's drawing. See `app/app.config.ts`.
- **Adding an icon.** Add the name to `IconName` in `app/components/ui/Icon.vue`, map it to a Lucide id in
  `app/utils/icons.ts` (the client bundle list is derived from that map; the unit test checks the id exists in
  `@iconify-json/lucide`), and add it to the story's `NAMES`. For a shape Lucide cannot draw, keep the drawing
  in `Icon.vue` and list the name in `ownIconNames` instead.

- **Vue Bits controls.** `UiPulseHeart` and `UiBellToggle` draw their glyphs from `@hugeicons/core-free-icons` (bundled locally, no Iconify request), `UiCheckbox` takes its tick path from the same package, and `UiSlideCommit` draws its arrow and tick from it. Those are not `UiIcon` names: `UiIcon` stays the Lucide and own-drawing set above.

## Rules

- **Portable by default.** A component that could ever be generic has no app state (no stores, Pinia,
  Supabase or i18n calls), no app-coupled imports, role names rather than domain names, styling only through
  tokens, and one component per file with its own props and emits types. A component that follows this moves
  here by copying the file.
- **Library first.** Before writing a utility or a widget's logic, look for a maintained library that fits the
  dependency cap. Peer dependencies `nuxt`, `vue`, `vue-router`; runtime dependencies `thumbhash`, the icon
  stack (`@nuxt/icon` plus the Lucide data in `@iconify-json/lucide`, wired through this layer's
  `nuxt.config.ts`), and the Vue Bits controls' `motion-v` (with its required `@vueuse/core` peer) and
  `@hugeicons/core-free-icons`/`@hugeicons/vue`. A headless widget library is allowed only inside one widget,
  behind the same `Ui*` API, and recorded here as an exception (**none today**; `motion-v` is an animation
  primitive behind the `UiCheckbox`/`UiPulseHeart`/`UiBellToggle`/`UiSlideCommit` APIs). Focus in modal layers is done without a library (`utils/focusWrap.ts`), and a layer that keeps
  focus never fights a focus trap it does not own, such as an app's Reka UI sheet under it (`utils/layerFocus.ts`).
- **Accessibility.** WCAG 2.2 AA and the WAI-ARIA Authoring Practices pattern for each widget: roles, accessible
  names, keyboard support, focus management, `prefers-reduced-motion`, 44×44 px targets.
- **Mobile first: VoiceOver, touch and gestures before desktop and keyboard.** Every swipe, drag and long press has a
  single-tap alternative that a screen reader reaches (WCAG 2.5.1, 2.5.7); text at 200 % reflows without cutting
  anything (1.4.4, 1.4.10). Touch, safe areas, bottom sheets and the keyboard come first; desktop is not a target.
- **A story per component.** A new or changed component ships with its story (every state, both themes, axe clean,
  keyboard play function for an interactive widget). Stories are the docs; the component's JSDoc and the story's
  `docs.description` feed them.
- **Motion** comes from the tokens (`--duration-*`, `--ease-*`), never a literal; Reduce Motion finishes every
  transition at once.

## Chat and the send queue

The chat's components and pure logic (`utils/chat/*`) are in the base. The send queue (outbox, optimistic send,
retry, `client_id`) is **not**: it stays in Bookretreats' store (trappist decision 14). When BetterReads' buddy
reads need a chat, one of three ways is chosen in that work, not here: copy the queue into the app; a
framework-free composable in the base (the transport is passed in, no Pinia, no Supabase); or a dedicated chat
layer on top of `@fabkho/ui`. Until then the base gets no queue.

**Added for group chats (additive, next minor):** `UiAvatarStack` (row with "+N", or a diagonal pair; one name for the
stack; the ring from `--avatar-stack-ring`; scoped slot `face`), `UiBubble` slot `face` (beside theirs on the last bubble
of a run), `actions` + `action` on `UiReactionBar` and `UiBubble` (the app's own entries, e.g. "Report"), `UiCheckList`
(filter, `min`/`max`, count line, `face` slot; an APG checkbox group) and the words `ui.text.chat.more` and `ui.text.checkList`.

**Added for buddy reads (additive, next minor):** `UiChatThread` slot `banner` (a pinned line under the top bar; the list
makes room), `UiBubble` prop `veiled` + event `reveal` (a spoiler: words and picture out of sight and out of the
accessibility tree, the size kept), `UiThreadRow` (number, title, faces, count, unread; a `veiled` row never has its title;
one accessible name), `UiSheet` prop `back` + event `back` (a configurable left word that replaces Cancel), and the words
`ui.text.chat.veiled` and `ui.text.threadRow`.

**Added for confirmations (additive, next minor):** `UiConfirm` prop `cancelLabel` (this one question's own word for
Cancel, "Keep it", where the app's `ui.text.cancel` is not what it should say; without it the dialog says exactly what
it said before, and Cancel keeps its place, its test id and its job).

**Added for the notes composer (additive, 0.13):** `UiComposer` props `sendOptions` (`{ value, label, hint?, icon?, tone?, disabled? }[]`),
`v-model:sendAs` and `sendAsLabel`, slot `sendMenu`, the word `ui.text.chat.composer.sendAs` and the optional variables
`--composer-tone-{neutral,accent,quiet}-{bg,fg}`: a split send button, a tab that opens a "Send to" menu (APG menu button) and
a send button that sends in the selected option and shows it (icon, tone, words), with the microphone beside the tab. The
`actions` row of the composer now folds only while the field has the focus **and** a soft keyboard is up (it stayed folded
after Android's back button closed the keyboard; it never folds without a soft keyboard). Without `sendOptions` nothing changes.
The tab and the menu were called "Send as" in 0.13.0; from 0.13.2 the word says whom the message goes to, not how it is
sent: **"Send to"** (`sendAs: 'Send to'` in `app.config.ts`, "Senden an" in the German sample), the API names unchanged.

**Added for the composer rail and anchored GIF palette (additive, next minor):** `UiComposerRail` (one fixed 34 px row above a composer capsule: `lead` slot for reference/label chips with stable keys, Photo (icon-only picture glyph, accessible name from `photoLabel`; `photoText` accepted but no longer rendered), GIF and Spoiler tool chips with labels, disabled flags and `v-model:spoiler`, a `tools` slot for app chips (`<UiComposerChip class="tool">` in `lead`/`tools` picks up the same rail chip fill, hairline ring, 44 px target and active states as the standard tools; other slotted chips stay plain) and an `announce` slot in the polite status region; overflow scrolls sideways with a trailing fade; enter/leave/move FLIP transitions through one `TransitionGroup`; test id base `chat`, giving `chat.rail`, `chat.rail.photo`, `chat.rail.gif`, `chat.rail.spoiler`, `chat.rail.status`; words in `ui.text.composerRail`), `UiGifPalette` (compact bottom-anchored palette above a measured `dock`: app-provided `feeds` topic pills with optional icon/query, three-column results grid, skeletons, empty/error/retry/load-more states, hint, search field, attribution prop or slot, close button; closes on backdrop, Escape, swipe down, close button, pick or system Back; follows the keyboard and marks itself inert synchronously while fading; test id base `chat`, giving `chat.gifPicker` and its parts; words in `ui.text.chat.gifPicker`, with new `hint` and `close`), the generic `useGifSearch` composable (`query`, `feed`, `chosen`, `choose`, `items`, `next`, `status`, `error`, `loadMore`, `retry`), `syncLayerInert` (`utils/layerInert.ts`), the `trendingUp` icon and `UiComposerChip` `disabled`. `UiGifPicker` is unchanged, so existing sheet consumers keep working; the layer-owned `--palette-dock` and `--palette-room` CSS variables are the palette's own.

**Added for the standard sheet header (additive, next minor):** `UiSheetHeader` (`app/components/ui/SheetHeader.vue`) and a second, opt-in header mode on `UiSheet`. `ui.sheet.headerMode` in `app.config.ts` defaults to `'legacy'` (the unchanged text Cancel/Done row); `'fixed'` or `'overlay'` forces the standard header for every sheet, and a single `UiSheet` opts in with `headerMode`. `UiSheetHeader` draws the round `UiRoundButton icon="close"` always at the left, an optional centred title, and either a compact primary `action` button (`actionDisabled`, `actionBusy` → disabled + `aria-busy`) or grouped icon buttons in the right-hand pill via the `#actions` slot (wins over `action`; never both, no empty pill). `back` is a separate previous-step button beside ✕ (never a substitute for close). `showTitle: false` keeps the heading in the DOM screen-reader only, `compact` switches to the opaque surface and hairline with the same focusable nodes, `tone` picks `surface` or `glass`, and a compact title carries `<testid>.compactTitle`; an empty or still-loading title names the dialog with `ui.text.sheet`. `#title` and `#actions` customise contents only; there is no raw header slot. `UiSheet` keeps its existing props, events, slots (`#default`, plus forwarded `#title`/`#actions`), modal/layer/inert/scroll/focus/restore ownership and default `content` height, adds `size: 'content' | 'full'`, `compact`, `showTitle`, `tone`, `closeLabel`, `actionBusy`, `headerMode`, exposed `{ panel, body, scrim, header }` refs, `@ready({ panel, body, header })`, `@afterLeave`, and optional `enter`/`leave` coordinated-motion hooks (receiving `{ phase, elements, signal, done, complete }`, bounded at 2 s, cancelled with the abort signal on unmount/leave-cancel; setting either hook makes both transitions JS-driven, so a side without its hook completes at once). Header test ids are `<testid>.close`, `<testid>.action` (a real action), `<testid>.back`, `<testid>.header`, `<testid>.sheetTitle`/`.compactTitle`; words `ui.text.close` (default “Close”) and `ui.text.sheet` (default “Sheet”). Legacy callers change nothing; `ui.sheet.headerMode: 'legacy'` is the default.

**Added for addressable layers (additive, next minor):** `UiSheet` prop `layerHref?: string` (internal router path only, e.g. `/book/K?with=…`; absent or invalid keeps the legacy same-address entry) is forwarded to `useModalLayer` as the getter `() => props.layerHref`, so a reactive edition/replacement change reconciles the top address without a new history entry while a child above queues it until the layer is exposed. `useModalLayer(open, { elements, initialFocus, close, layerHref? })` accepts `layerHref?: MaybeRefOrGetter<string | undefined>` and passes it to `useBackDismiss(open, close, { layerHref })`; it still works with legacy callers that omit it. It now separates the logical close (`open` false removes history ownership at once) from the visual release: the DOM, `inert`, scroll lock and focus trap stay with the layer until its `afterLeave` (or unmount/leave-cancel) releases it, transferring child triggers and restoring focus with `preventScroll` to a connected trigger (or the active layer's `initialFocus()` fallback) once the layer below is active. `useModalLayer` returns `{ afterLeave, level, isTop }`: `level` is the layer's 0-based stack slot for ordered stacking contexts (Sheet scrim/panel z `40/50 + level * 20`, Confirm `60/70 + level * 20`, so a child scrim sits above its parent panel), and `isTop()` is the top-only token used by Sheet and Confirm Escape (composition/busy ignored, busy Confirm refuses and `useBackDismiss` reconciles its marker). The sheet's existing `enter`/`leave` coordinated-motion hooks and `@afterLeave` are the controlled flight lifetime for M2: `v-model:open` turns false for the logical close while the leave hook/`afterLeave` owns the visual exit; no second close/back stack or extra history traversal is added. Legacy sheets without `layerHref` keep same-address markers, parent retention, Back and Escape semantics.

**Added for opt-in sheet drag/detents (additive, next minor):** `UiSheet` props `detents?: readonly SheetDetent[]`, `v-model:detent` (`detent`), and `elastic?: boolean`; no props keeps the legacy one-height sheet, its 80 px / 0.5 px per ms dismiss and its existing `settle()` untouched. `detents` values are heights from the viewport bottom: a number up to 1 is a share of the sheet's room, a number above 1 is CSS px, and a string is any CSS height (`50dvh`, `420px`, `calc(50dvh + env(safe-area-inset-bottom))`), sorted tallest first and deduplicated after the browser resolves them against the panel's actual `max-height` on viewport, visual-viewport/keyboard, orientation and panel-size changes (`app/composables/useSheetDetents.ts`, cached geometry; nothing measured per move). `v-model:detent` selects the resting detent (`update:detent` emitted when a drag settles, default tallest) and changing it only moves the panel: never a history entry, never a focus reset. `useSwipeDown(dismiss, options?)` gains optional `detents`, `rest`, `elastic`, `reducedMotion`, `pose`, `onDetent` and `keepDismissOffset`; a drag uses the raw displacement for release math and projects it 160 ms to the nearest detent (`settleDetent` in `app/utils/sheetDrag.ts`), dismissing only past the lowest detent's 35 % close threshold or a qualifying flick past it (`> 12 px` and `> 0.5 px/ms`). The visual pose (`visualPosition`) stays 1:1 between detents; with `elastic` it is bounded/damped past the tallest and lowest detents (`rubberBand`, 80 px asymptote) without feeding release math, and Reduce Motion disables elastic over-drag while keeping direct drag and instant dismissal. `useSheetTouch` keeps the 4 px axis lock, nested/reversed scroll ownership and touch-event pipeline (a gesture that began scrolled stays the scroll's, only a new pull from the top or a handle drag moves the sheet); a claimed drag on a settling CSS snap rebases to the current rendered pose (`pose`, read on claim only), and a drag-dismissed leave starts from the released offset (`keepDismissOffset`, inline transform to 100% after leave-active) rather than snapping to rest first. `UiSheet` publishes `--sheet-progress` (0 closed, 1 fully raised; visual pose, updated with transform only) on the panel and scrim for scrim/transition coupling and `--sheet-detent-height` (the tallest resolved detent, panel height while `has-detents`), while the compact-chrome hairline keeps its own body-scroll sentinel (`scrolled`/`.rule.on`); `UiSheet`'s layer rank z-index, U1 header pointer separation (header controls carry `data-no-swipe`), `layerHref`/logical-close lifecycle, Escape top-only ownership, restore, focus and modal ownership are unchanged. No dependency is added; legacy `settle()`/`dismisses()` exports stay for the member sheet.

**Added for the Collections sort button (additive, next minor):** the `sort` icon (`arrow-up-down` in Lucide) and `UiRoundButton` prop `pressed?: boolean`, default `undefined` (a plain action button, unchanged; no `aria-pressed`). With `pressed` the button is a toggle: it carries `aria-pressed` (`false` off, `true` on), keeps `label` as its accessible name, and the face fills with the accent with the icon on ink (`text-on-ink`); off keeps the glass face.

**Added for the Vue Bits controls (additive, next minor):** `UiCheckbox` keeps its `v-model` boolean, `center`, default-slot label (links included), `disabled` and attribute passthrough to the native input, and adopts Vue Bits' SpringCheck motion (fill swell from the box centre, tick draw, optional strike rule with a lag, press feedback, Reduce Motion jump). Its new props default to the Vue Bits geometry and motion (`boxSize` 28, `boxRadius` 9, `fontSize` 18, `bounce` 0.2, `strikeLag` 0.12, `strike` `left`, `doneOpacity` 1 to keep AA contrast) and its colours default to the theme tokens (`--color-ink-muted`, `--color-accent`, `--color-on-ink`), each overridable (`color`, `fillColor`, `checkColor`, plus `label`, `ariaLabel`, `className`). Enter now ticks as well as Space; `@change` carries the new state. `UiCheckList` passes `strike="none"` so its selection rows stay unstruck. New `UiPulseHeart` (liked heart/star/thumb or `icon` slot, count odometer roll, pop/overshoot/pill beat, `liked`/`defaultLiked`/`@change`, `count`, `showCount`, `idleOutline`, `disabled`, accessible name with count, Reduce Motion fallback, 44 px coarse-pointer target; colours default to `--color-accent`, `--color-ink-faint`, `--color-surface-raised`, `--color-ink`) and `UiBellToggle` (off/on label crossfade in a ResizeObserver-measured clipped pill, bell ring with waves or clapper, badge wobble at `count` > 9, `pressed`/`defaultPressed`/`@change`, `badge`, `waves`, `clapper`, `disabled`, `size` sm/md/lg, colours and labels overridable, accessible name includes the visible label and badge, Reduce Motion crossfade only). Both use `motion-v` and `@hugeicons/*`; `@vueuse/core` is `motion-v`'s required peer. The props, defaults and stories are in Storybook (`Base/Checkbox`, `Base/CheckList`, `Base/PulseHeart`, `Base/BellToggle`); Libellus wires the friends-timeline heart and notifications toggle after release.

**Added for the Vue Bits SlideCommit control (additive, next minor):** `UiSlideCommit` (`Base/SlideCommit`, `app/components/ui/SlideCommit.vue`, exports `SlideCommitPhase`) is Vue Bits' SlideCommit: a slide-to-confirm pill whose handle drags with velocity, squash and a fine-pointer hover swell, commits at the end through `onConfirm?: () => void | Promise<unknown>` (a promise keeps the handle in the pending spinner for at least 300 ms, resolves into the unfurled done state and emits `done`, or rejects into the red error state, shake, spring home and emits `error` with the reason; a sync throw rejects at once). Props and Vue Bits defaults: `label` (`Slide to pay`), `doneLabel` (`Paid`), `errorLabel` (`Payment failed`), `workingLabel` (`Working`, the polite pending announcement), `trackColor` (`var(--color-fill-strong)`), `handleColor` (`var(--color-ink)`), `successColor` (`var(--color-success)`), `dangerColor` (`var(--color-error)`), `width` (280; `number | string`, or a root width utility such as `class="w-full"`; CSS widths are measured with a ResizeObserver so drag travel, clip, capsule and percentage use the real rendered track; numeric widths stay Vue Bits pixel-identical), `height` (56), `radius` (28), `speed` (50), `returnBounce` (0.38), `landingDip` (0.026), `holdMs` (1500; `0` holds done), `disabled`, `block` (full-width block root), `className`, `testid` (`slideCommit`; root `<testid>`, track `<testid>.track`, handle `<testid>.handle`, status `<testid>.status`); the `#icon` slot replaces the arrow. Hex colour overrides use Vue Bits' YIQ contrast (`#111111`/`#ffffff`); CSS tokens pair with `--color-on-ink`/`--color-ink` so on-colours stay legible in paper and night; the new required token read is `--color-success` (added to `tests/fixtures/tokens.css`). Keyboard: End commits, arrow keys step 10 %, Home/Escape reset; pending/done ignore input and `disabled` cancels a drag in progress. The slider has `role="slider"`, a visible focus ring, aria-valuemin/max/now/text, `aria-busy` pending, aria-disabled and disabled out of the tab order; Reduce Motion flips states without spring, dip or shake and breathes the spinner instead of spinning. Root, track and handle carry `data-no-swipe` so `UiSheet` ignores horizontal slide drags inside a sheet. `app/utils/slideCommit.ts` holds the pure geometry/colour/spring helpers. The props, defaults and stories are in Storybook (`Base/SlideCommit`: Idle, DragCommit, PendingResolve, ErrorReject, KeyboardEnd, HomeEscape, ReducedMotion, FullWidth320, ClassWidth, LongLabels, Disabled, Attrs, Night); Libellus can replace the Finish sheet button after release with `<UiSlideCommit block :label="t('finish.slide')" :done-label="t('finish.done')" :error-label="t('finish.error')" :working-label="t('finish.working')" :on-confirm="confirmFinish" testid="finish.submit" />`.


**Added for the 0.20 UI unification (additive; no new runtime dependency):**

- **Sheet unification.** `UiSheet` / `UiSheetHeader` keep the single engine and the legacy + centred defaults unchanged. New `headerLayout?: 'centered' | 'title'` (default `centered`; app default `ui.sheet.headerLayout`) adds the Friends-style `title` layout: transparent header with no hairline, left 24/27 weight-500 title wrapping anywhere, optional `subtitle` string or `#subtitle` slot rendered as a sibling caption under the heading (never inside its accessible name; `UiSheet` points the dialog's `aria-describedby` at it), round ✕ top right (32 px solid `fill-strong` face and 18 px icon in the 44 px hit box, `data-testid="<testid>.close"`), grabber at the Friends offset and the panel's top inset hairline (`sheet-title-layout`). Existing `back`, `action` and `#actions` stay immediately before the ✕; `compact`/`tone` apply to the centred chrome. Every header control carries `data-no-swipe`; focus ring and `<testid>.sheetTitle`/`.subtitle` stay. `headerMode: 'none'` draws only the grabber + a screen-reader-only heading (`<testid>.header`, `<testid>.sheetTitle`, still the dialog's name). New `#footer` slot sits under the body outside `[data-sheet-body]` (`data-sheet-footer`), counter-translating by `--sheet-offset` on detented sheets so it stays at the viewport bottom. New `maxHeight?: string` (e.g. `'85dvh'`) caps the panel, still clamped by the room ceiling and keyboard; `lockScrollBelowTallest?: boolean` locks the body scroller on lower detents. The panel publishes `--sheet-offset` (visual offset px), `data-detent-index` (0 = tallest), `data-detent` (the current detent value) and `data-dragging`; CSS-string detents such as `'92dvh'` are supported and covered. `UiSheet`'s layer/inert/scroll/focus/Back/Escape/detent/motion semantics are unchanged; `UiConfirm` is unchanged. The new required token read is `--spacing-bar`; `--spacing-sheet-card` is optional with an 18 px fallback.
- **`UiBellToggle` fixes.** `data-testid` and other attributes now reach the inner `<button>` (`inheritAttrs: false`, `class`/`style` stay on the `.bell` root as before); size, label, icon, badge, wave and radius metrics are rem-based so they scale with the root font size while 100% defaults are pixel-identical; long labels wrap (`white-space: normal`, `overflow-wrap: anywhere`, `min-height: var(--bt-h)`) instead of being clipped on one line (was `nowrap`). Crossfade, ring/waves, badge wobble, disabled and Reduce Motion behaviour are unchanged.
- **`useBackDismiss` token guard.** The per-document layer token uses `crypto.randomUUID()` only when it is a function, else 16 `getRandomValues` bytes as hex, else the timestamp/random fallback (`createDocumentToken` in `utils/layerHistory.ts`), so a crypto object that exposes `randomUUID` without a callable method no longer throws.
- **`UiUndoToast` + `useToastTimer`.** New floating pill above the floating tab bar (`--float-bottom`, `--size-tab-bar`, `--viewport-pan`, safe area, `--size-max-content`, `bg-surface-raised` + `edge` + `shadow-raised`, `role="status"`, 320–390 friendly wrapping; tokens only, Reduce Motion removes the fade/slide). `v-model:open` (default `true`); props `text?`, `action?`, `actionDisabled?`, `actionBusy?`, `dismissible?` (default `true`), `dismissLabel?` (default `ui.text.dismiss`), `duration?` (default 5000 ms; `0` = no timer), `paused?`, `contentKey?`, `testid?` (default `'undoToast'`); slots `default`, `lead`, `action({ disabled, busy })`; emits `action`, `dismiss` (✕ or exposed `dismiss()`), `expire` (timer ran out and closed); exposes `pause()`, `resume()`, `reset()`, `clear()`, `dismiss()`. The timer restarts on a replacement (`text`/`action`/`contentKey`/`duration` or reopening), pauses while `paused`/`actionBusy` or through the hooks, and never expires early under Reduce Motion. `createToastTimer` in `utils/toastTimer.ts` is the pure, injectable timer (`start`, `pause`, `resume`, `reset`, `clear`, `remaining`, `active`).
- **`UiFeatureIntro`.** Shared intro-sheet shell built on `useModalLayer`. Exports `FeatureIntroData` (`eyebrow`, `title`, `tips: readonly FeatureIntroTip[]`, `dismissLabel`, optional `closeLabel`) and `FeatureIntroTip` (`id`, `title`, `text`, optional `art`). Props `intro` (required), `testid?` (default `'featureIntro'`), `v-model:open`; emits `dismiss` (every close path: ✕, Escape, backdrop, action, system Back/route change) and `action` (the primary action, after `dismiss`); slots `art({ tip })` and `tip({ tip, index })`. Title receives initial focus, layer stacking/inert/scroll lock/focus restore/Back come from `useModalLayer`; copy, art, eligibility and seen storage stay in the app.
- **`UiCodeInput`.** Shared OTP/one-time-code input (same API as the Libellus/Trappist copies): props `id` (required), `length?` (default 6), `invalid?`, `v-model` string, attrs fall through to the real transparent `<input>` (`autocomplete="one-time-code"`, `inputmode="numeric"`, `aria-label` from the app), decorative cells `aria-hidden`, active cell caret blinking on `--duration-caret`, exposed `focus()`. Copy and verification calls stay in the app.
- **`UiSearchPalette` tap-while-moving guard.** While the card's transform transition runs (keyboard lift, swipe settle), `pointerdown`/`touchstart`/`mousedown`/`click` inside the card are swallowed before reaching controls (`data-moving` on the card), and `pointerdown`'s default is prevented so the field keeps its keyboard; keyboard input is untouched, and taps work normally once the card stands. Ports Einkauf's `caa1e85` guard into the base.
- **Small shared gaps.** `UiRowGroup` adds `label?`, `count?` (0 included), `note?`, `bare?`, `labelId?`, `head`/`note` slots and section `aria-labelledby`; without them the original inset group renders unchanged. `UiRow` adds `sub?`/`sub` slot (two-line label) and `disabled?` (dimmed, inert, `:disabled` on buttons, `aria-disabled` + prevented click/no tab stop on links; `tone="danger"` unchanged). `UiSegmented` options take an optional `count?: number | string` shown in figures after the label in the default face and passed to the `#option` slot. Icons `phone` and `bellOff` added to `IconName`/`lucideIcons` (bundled map derives them) and Storybook.

**Fixed for voice messages (0.13.2):** the soft keyboard stays up while a recording runs. The field is no longer
unmounted for it (an element that is removed sends no blur, and a blur closes the keyboard): it leaves the layout
(absolute, one drawn pixel, transparent, no pointer, `tabindex="-1"`) and keeps the focus, so on Android and the iPhone
the keyboard holds through the hold, the lock and the panel. A recording that was sent, too short or failed gives the
field its focus back; only a cancel (✕, a slide away) blurs it and closes the keyboard, and a composer at rest stays at
rest (a recording never opens a keyboard). The capsule reads `data-keyboard` (the soft keyboard, as the fold reads it);
nothing about the panel's look or words changed.

## PressLink

`UiPressLink` is the base's early-start router link: a real `<a>` with a resolved `href` that preloads the
destination and emits `press` on touch-down or mouse press, and `navigate` just before it takes the route.
Mouse presses navigate at once; a finger on the tap, so a touch-scroll is not an activation. Modified
clicks, another `target`, `download` and links marked `aria-disabled="true"` or `disabled` stay the
browser's (a disabled link does nothing and keeps its focus).

- `take?: (to, link) => boolean` — optional synchronous handled hook, called once per activation before the
  click's default, route preload or navigation, with the destination taken (the link's own `to`, or a
  `data-press-to` part's address) and the anchor. Return `true` to handle it (open a sheet): the default is
  stopped, no `navigate` is emitted, and the page is neither navigated to nor preloaded. `press` still fires
  on the way down so data prefetch and the caller's own warm-up run. Return `false` for normal navigation.
- `preload?: (to, link) => boolean` — optional preload hook, called on touch-down or mouse press in place of
  the router's route preload (a touch may still be a scroll, so `take` cannot decide it). Return `true` when
  the hook preloaded or skipped the destination; `false` lets the link preload the route as usual.

No history or router changes: `take` only suppresses this link's navigation; the app owns the sheet/layer
and its address.

## Developing it

- `pnpm install`
- `pnpm test`: Vitest in plain Node (the pure utils, the contract against a fixture).
- `pnpm storybook` (http://localhost:6006) and `pnpm build-storybook`: the docs site. `pnpm test:storybook`
  (and `:night`) renders every story in headless Chromium and runs axe (`pnpm exec playwright install chromium-headless-shell` once).
- Commits are conventional (`feat:`, `fix:`, `docs:` …); release-please opens the release pull request and tags
  `vX.Y.Z` when it is merged. While the version is `0.x`, a `feat` bumps the minor.
- Under plain Node: `import { voiceMime } from '@fabkho/ui/pure/voice'` (`app/utils/chat/*.js`, no Nuxt imports).
