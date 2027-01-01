import { afterEach, describe, expect, it, vi } from 'vitest'
import { createToastTimer } from '../app/utils/toastTimer'

/**
 * The pure lifetime behind UiUndoToast (utils/toastTimer.ts): one timeout that
 * fires once after the full duration, can pause with the remaining time kept,
 * resume from it, reset to the full duration, and clear without firing. No
 * Vue, no DOM; fake timers only.
 */
function setup(duration = 1000) {
  vi.useFakeTimers()
  const onExpire = vi.fn()
  const timer = createToastTimer({ duration, onExpire })
  return { timer, onExpire }
}

describe('createToastTimer', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('fires once after the full duration and becomes inactive', () => {
    const { timer, onExpire } = setup(1000)
    timer.start()
    expect(timer.active()).toBe(true)
    vi.advanceTimersByTime(999)
    expect(onExpire).not.toHaveBeenCalled()
    expect(timer.remaining()).toBe(1)
    vi.advanceTimersByTime(1)
    expect(onExpire).toHaveBeenCalledTimes(1)
    expect(timer.active()).toBe(false)
    expect(timer.remaining()).toBe(0)
    // Nothing left to fire later.
    vi.advanceTimersByTime(5000)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it('pauses with the remaining time kept and resumes from it', () => {
    const { timer, onExpire } = setup(1000)
    timer.start()
    vi.advanceTimersByTime(400)
    timer.pause()
    expect(timer.active()).toBe(true)
    expect(timer.remaining()).toBe(600)
    vi.advanceTimersByTime(5000)
    expect(onExpire).not.toHaveBeenCalled()
    expect(timer.remaining()).toBe(600)
    timer.resume()
    vi.advanceTimersByTime(599)
    expect(onExpire).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onExpire).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1000)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it('reset restarts from the full duration and supersedes the old countdown', () => {
    const { timer, onExpire } = setup(1000)
    timer.start()
    vi.advanceTimersByTime(700)
    timer.reset()
    expect(timer.remaining()).toBe(1000)
    vi.advanceTimersByTime(999)
    expect(onExpire).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it('clear cancels the countdown and never fires', () => {
    const { timer, onExpire } = setup(500)
    timer.start()
    vi.advanceTimersByTime(250)
    timer.clear()
    expect(timer.active()).toBe(false)
    expect(timer.remaining()).toBe(0)
    vi.advanceTimersByTime(5000)
    expect(onExpire).not.toHaveBeenCalled()
  })

  it('a duration of 0 or less never schedules', () => {
    for (const duration of [0, -100]) {
      vi.useRealTimers()
      const { timer, onExpire } = setup(duration)
      timer.start()
      expect(timer.active()).toBe(false)
      expect(timer.remaining()).toBe(0)
      vi.advanceTimersByTime(5000)
      expect(onExpire).not.toHaveBeenCalled()
      // Every operation stays harmless.
      timer.pause()
      timer.resume()
      timer.reset()
      timer.clear()
      expect(timer.active()).toBe(false)
      expect(onExpire).not.toHaveBeenCalled()
    }
  })

  it('repeated pause, resume, clear and reset are safe and idempotent', () => {
    const { timer, onExpire } = setup(1000)
    timer.start()
    vi.advanceTimersByTime(300)
    timer.pause()
    timer.pause()
    expect(timer.remaining()).toBe(700)
    vi.advanceTimersByTime(1000)
    timer.resume()
    timer.resume()
    vi.advanceTimersByTime(700)
    expect(onExpire).toHaveBeenCalledTimes(1)
    // Expired: further Pause/Resume do nothing and never fire again.
    timer.pause()
    timer.resume()
    vi.advanceTimersByTime(2000)
    expect(onExpire).toHaveBeenCalledTimes(1)
    // Reset twice still leaves one countdown.
    timer.reset()
    timer.reset()
    vi.advanceTimersByTime(1000)
    expect(onExpire).toHaveBeenCalledTimes(2)
    // Clear twice is safe.
    timer.clear()
    timer.clear()
    expect(timer.active()).toBe(false)
  })

  it('start while running restarts the full duration', () => {
    const { timer, onExpire } = setup(1000)
    timer.start()
    vi.advanceTimersByTime(600)
    timer.start()
    vi.advanceTimersByTime(999)
    expect(onExpire).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onExpire).toHaveBeenCalledTimes(1)
  })

  it('takes injectable clock and timer functions', () => {
    let time = 0
    const onExpire = vi.fn()
    const pending: { run: () => void; ms: number }[] = []
    const timer = createToastTimer({
      duration: 100,
      onExpire,
      now: () => time,
      setTimeout: (run, ms) => {
        const entry = { run, ms }
        pending.push(entry)
        return entry
      },
      clearTimeout: (handle) => {
        const index = pending.indexOf(handle as { run: () => void; ms: number })
        if (index >= 0) pending.splice(index, 1)
      },
    })
    timer.start()
    expect(pending).toHaveLength(1)
    expect(pending[0]!.ms).toBe(100)
    time = 40
    timer.pause()
    expect(pending).toHaveLength(0)
    expect(timer.remaining()).toBe(60)
    timer.resume()
    expect(pending).toHaveLength(1)
    expect(pending[0]!.ms).toBe(60)
    const scheduled = pending.pop()!
    scheduled.run()
    expect(onExpire).toHaveBeenCalledTimes(1)
  })
})
