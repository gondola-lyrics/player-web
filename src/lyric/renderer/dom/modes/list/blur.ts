import type { LineElement } from '@root/lyric/renderer/dom/components/line'
import type { ListModeConfigRequired } from './config'

import { buildLineVariableKey } from '@root/lyric/renderer/dom/css'

import { DEFAULT } from './config'

const BLUR_DURATION = buildLineVariableKey('line-blur-duration')
const BLUR_EASING = buildLineVariableKey('line-blur-easing')

interface BlurOptions {
  follow: boolean
  browsing: boolean
  immediate: boolean
}

export class ListBlur {
  private duration?: number
  private easing?: string

  constructor(private readonly content: HTMLElement) {}

  /**
   * Applies bounded blur around every focused row without measuring or rebuilding lyric content.
   */
  update(lines: readonly LineElement[], config: ListModeConfigRequired['effect']['blur'], options: BlurOptions) {
    const defaults = DEFAULT.effect.blur
    const max = Number.isFinite(config.max) ? Math.max(0, config.max) : defaults.max
    const spread = Number.isFinite(config.spread) && config.spread > 0 ? config.spread : defaults.spread
    const duration = options.immediate
      ? 0
      : Number.isFinite(config.animation.duration)
        ? Math.max(0, config.animation.duration)
        : defaults.animation.duration
    const easing = config.animation.easing

    // Removing filter from the transition list also cancels an old transition whose target did not change.
    this.content.toggleAttribute('blur-immediate', duration === 0)
    if (duration !== this.duration) {
      this.content.style.setProperty(BLUR_DURATION, `${duration}ms`)
      this.duration = duration
    }
    if (easing !== this.easing) {
      this.content.style.setProperty(BLUR_EASING, easing)
      this.easing = easing
    }

    const enabled = config.enabled && options.follow && !options.browsing && max > 0
    const focused: number[] = []
    if (enabled) {
      for (const [index, line] of lines.entries()) {
        if (line.isFocused) {
          focused.push(index)
        }
      }
    }

    let previous = -Infinity
    let next = 0
    for (const [index, line] of lines.entries()) {
      if (focused[next] === index) {
        previous = index
        next++
      }

      const distance = Math.min(index - previous, (focused[next] ?? Infinity) - index)
      const normalized = distance / spread
      const radius = focused.length > 0 ? max * (1 - Math.exp(-(normalized * normalized) / 2)) : 0
      line.updateBlur(Math.min(max, Number(radius.toFixed(2))))
    }
  }
}
