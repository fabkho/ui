/**
 * A toast's lifetime with no Vue and no DOM: one timeout that can be paused
 * (keeping the remaining time), resumed, restarted from the full duration, or
 * cleared. A duration of 0 or less never schedules a timeout.
 */

/** Clock functions; injectable for tests. */
export interface ToastTimerOptions {
  /** How long the toast lives, in milliseconds; `0` or less never schedules. */
  duration: number
  /** Called once when the full duration has elapsed. */
  onExpire: () => void
  /** Wall clock in milliseconds; defaults to `Date.now`. */
  now?: () => number
  /** Schedules `run` after `ms`; defaults to `setTimeout`. */
  setTimeout?: (run: () => void, ms: number) => unknown
  /** Cancels a handle from `setTimeout`; defaults to `clearTimeout`. */
  clearTimeout?: (handle: unknown) => void
}

export interface ToastTimer {
  /** Starts (or restarts) the timer from the full duration. */
  start: () => void
  /** Freezes the countdown, keeping the remaining time; safe to repeat. */
  pause: () => void
  /** Resumes a paused countdown from the remaining time; safe to repeat. */
  resume: () => void
  /** Restarts the countdown from the full duration; same as `start`. */
  reset: () => void
  /** Cancels the timer without firing `onExpire`; safe to repeat. */
  clear: () => void
  /**
   * Milliseconds left: the full duration before start, live while running,
   * frozen while paused, and 0 once expired, cleared, or with no duration.
   */
  remaining: () => number
  /** Whether a countdown is armed (running or paused); false after expiry, clear, or with no duration. */
  active: () => boolean
}

/**
 * Creates one pausable lifetime timer.
 *
 * - `start`/`reset` arm a fresh countdown of the full `duration`.
 * - `pause` stores how much time was left and cancels the pending timeout.
 * - `resume` schedules the stored remainder (firing at once if none is left).
 * - `clear` cancels without firing `onExpire`.
 * - `onExpire` runs once per armed countdown; after it the timer is inactive
 *   until `start`/`reset` arms it again.
 */
export function createToastTimer({
  duration,
  onExpire,
  now = () => Date.now(),
  setTimeout: schedule = (run, ms) => setTimeout(run, ms),
  clearTimeout: cancel = (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}: ToastTimerOptions): ToastTimer {
  const total = Number.isFinite(duration) && duration > 0 ? duration : 0

  let handle: unknown
  let running = false
  let paused = false
  let expired = false
  let remainingMs = total
  let startedAt = 0

  function disarm() {
    if (handle !== undefined) {
      cancel(handle)
      handle = undefined
    }
  }

  function fire() {
    handle = undefined
    running = false
    paused = false
    expired = true
    remainingMs = 0
    onExpire()
  }

  function arm(ms: number) {
    startedAt = now()
    remainingMs = ms
    running = true
    paused = false
    expired = false
    handle = schedule(() => {
      if (!running) return
      fire()
    }, ms)
  }

  function start() {
    disarm()
    running = false
    paused = false
    expired = false
    remainingMs = total
    if (total <= 0) return
    arm(total)
  }

  function pause() {
    if (!running || paused) return
    remainingMs = Math.max(0, remainingMs - Math.max(0, now() - startedAt))
    disarm()
    running = false
    paused = true
  }

  function resume() {
    if (!paused || expired) return
    paused = false
    if (remainingMs <= 0) {
      fire()
      return
    }
    arm(remainingMs)
  }

  function reset() {
    start()
  }

  function clear() {
    disarm()
    running = false
    paused = false
    expired = true
    remainingMs = 0
  }

  function remaining() {
    if (running) return Math.max(0, remainingMs - Math.max(0, now() - startedAt))
    if (paused) return remainingMs
    return expired ? 0 : total
  }

  function active() {
    return running || paused
  }

  return { start, pause, resume, reset, clear, remaining, active }
}
