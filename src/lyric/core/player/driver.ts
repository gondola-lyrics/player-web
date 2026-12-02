import type { LyricCorePlayerConfigRequired } from './config'

export class Driver {
  private frameId: number | null = null
  private timerId: ReturnType<typeof globalThis.setTimeout> | null = null

  /**
   * Schedules the next tick, replacing any pending frame or timer.
   */
  schedule(driver: LyricCorePlayerConfigRequired['driver'], callback: () => void) {
    this.cancel()
    if (driver === 'animation') {
      this.frameId = globalThis.requestAnimationFrame(() => {
        this.frameId = null
        callback()
      })
    } else {
      this.timerId = globalThis.setTimeout(() => {
        this.timerId = null
        callback()
      }, 16)
    }
  }

  cancel() {
    if (this.frameId !== null) {
      globalThis.cancelAnimationFrame(this.frameId)
      this.frameId = null
    }
    if (this.timerId !== null) {
      globalThis.clearTimeout(this.timerId)
      this.timerId = null
    }
  }
}
