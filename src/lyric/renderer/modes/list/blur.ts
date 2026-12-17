import type { LineElement, LineVisualStyle } from '@root/lyric/renderer/components/line'
import type { ListModeConfigRequired } from './config'

import { buildLineVariableKey } from '@root/lyric/renderer/style/css'

import { DEFAULT } from './config'

const BLUR_DURATION = buildLineVariableKey('line-blur-duration')
const BLUR_EASING = buildLineVariableKey('line-blur-easing')

interface BlurOptions {
  follow: boolean
  browsing: boolean
  immediate: boolean
}

export class ListBlur {
  private readonly stylePatch: LineVisualStyle = { blur: 0 }
  private duration?: number
  private easing?: string
  private immediate?: boolean

  constructor(private readonly content: HTMLElement) {}

  /**
   * Applies bounded blur around every focused row without measuring or rebuilding lyric content.
   */
  update(lines: readonly LineElement[], config: ListModeConfigRequired['effect']['blur'], options: BlurOptions) {
    const defaults = DEFAULT.effect.blur
    const max = Number.isFinite(config.max) ? Math.max(0, config.max) : defaults.max
    const spread = Number.isFinite(config.spread) && config.spread > 0 ? config.spread : defaults.spread
    const configuredDuration = Number.isFinite(config.animation.duration) ? Math.max(0, config.animation.duration) : defaults.animation.duration
    const immediate = options.immediate || configuredDuration === 0
    const easing = config.animation.easing

    // Removing filter from the transition list also cancels an old transition whose target did not change.
    if (immediate !== this.immediate) {
      this.content.toggleAttribute('blur-immediate', immediate)
      this.immediate = immediate
    }
    if (configuredDuration !== this.duration) {
      this.content.style.setProperty(BLUR_DURATION, `${configuredDuration}ms`)
      this.duration = configuredDuration
    }
    if (easing !== this.easing) {
      this.content.style.setProperty(BLUR_EASING, easing)
      this.easing = easing
    }

    const enabled = config.enabled && options.follow && !options.browsing && max > 0
    const ranks: number[] = []
    const focused: number[] = []
    let visualRank = 0
    for (const line of lines) {
      const collapsed = line.isInterlude && !line.interludeExpanded
      ranks.push(visualRank)
      if (!collapsed) {
        if (enabled && line.isFocused) {
          focused.push(visualRank)
        }
        visualRank++
      }
    }

    let previous = -Infinity
    let next = 0
    for (const [index, line] of lines.entries()) {
      const rank = ranks[index]!
      while (next < focused.length && focused[next]! < rank) {
        previous = focused[next]!
        next++
      }
      if (focused[next] === rank) {
        previous = rank
        next++
      }

      const distance = Math.min(rank - previous, (focused[next] ?? Infinity) - rank)
      const normalized = distance / spread
      const radius = focused.length > 0 ? max * (1 - Math.exp(-(normalized * normalized) / 2)) : 0
      this.stylePatch.blur = Math.min(max, Number(radius.toFixed(2)))
      line.updateStyle(this.stylePatch)
    }
  }
}
