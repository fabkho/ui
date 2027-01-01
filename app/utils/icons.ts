/**
 * The icon set's drawings: Lucide (`lucide:*`, by Iconify) for every name that has a sensible match, and the
 * layer's own drawings for the reader's segment glyphs (`leading0`–`leading3`, `margins0`–`margins3`), which
 * Lucide has no equivalent for. `UiIcon` renders a name from this map through `@nuxt/icon`; the ids here are
 * also the client bundle `nuxt.config.ts` ships (only the used icons, never the whole collection).
 */
export const lucideIcons = {
  home: 'house',
  library: 'library',
  search: 'search',
  sort: 'arrow-up-down',
  back: 'chevron-left',
  plus: 'plus',
  minus: 'minus',
  more: 'ellipsis',
  close: 'x',
  check: 'check',
  grip: 'grip',
  chevron: 'chevron-right',
  down: 'chevron-down',
  calendar: 'calendar',
  lock: 'lock',
  mail: 'mail',
  repeat: 'repeat',
  slash: 'circle-slash',
  stack: 'files',
  globe: 'globe',
  pencil: 'pencil',
  flag: 'flag',
  arrow: 'arrow-right',
  sun: 'sun',
  moon: 'moon',
  signOut: 'log-out',
  trash: 'trash',
  offline: 'cloud-off',
  sync: 'cloud-upload',
  import: 'import',
  camera: 'camera',
  torch: 'zap',
  ebook: 'book-text',
  read: 'book-open',
  contents: 'list',
  translate: 'languages',
  define: 'book-a',
  copy: 'copy',
  map: 'map',
  people: 'users',
  chat: 'message-square-text',
  orga: 'key-round',
  person: 'user',
  gear: 'settings',
  send: 'send',
  eyeOff: 'eye-off',
  bell: 'bell',
  heart: 'heart',
  eye: 'eye',
  download: 'download',
  doc: 'file-text',
  book: 'book',
  trendingUp: 'trending-up',
  shield: 'shield',
  star: 'star',
  cake: 'cake',
  ticket: 'ticket',
  history: 'rotate-ccw-clock',
  userPlus: 'user-plus',
  quote: 'quote',
  drop: 'droplet',
  share: 'share',
  clock: 'clock',
  ban: 'ban',
  unlock: 'lock-open',
  checkCircle: 'circle-check',
  calendarOff: 'calendar-off',
  external: 'external-link',
  mic: 'mic',
  play: 'play',
  pause: 'pause',
  paw: 'paw-print',
  link: 'link',
  feed: 'newspaper',
  pin: 'pin',
  poll: 'bar-chart-horizontal',
  reply: 'reply',
  bookmark: 'bookmark',
  bookmarkPlus: 'bookmark-plus',
  hardcover: 'book-marked',
  paperback: 'notebook',
  tablet: 'tablet',
  audiobook: 'headphones',
  phone: 'phone',
  bellOff: 'bell-off',
} as const

/** The names the layer still draws itself (`UiIcon.vue`): the reader's line and margin steps, tight to airy. */
export const ownIconNames = ['leading0', 'leading1', 'leading2', 'leading3', 'margins0', 'margins1', 'margins2', 'margins3'] as const

/** Whether `name` is one of the layer's own drawings rather than a Lucide icon. */
export function isOwnIcon(name: string): boolean {
  return (ownIconNames as readonly string[]).includes(name)
}

/** The Iconify id (`lucide:<name>`) for a mapped icon, or `null` for one the layer draws itself. */
export function lucideIconId(name: string): string | null {
  const icon = (lucideIcons as Record<string, string>)[name]
  return icon ? `lucide:${icon}` : null
}

/** Every icon id the client bundle ships; `nuxt.config.ts` hands this list to `@nuxt/icon`. */
export const bundledLucideIcons: string[] = Object.values(lucideIcons).map(icon => `lucide:${icon}`)
