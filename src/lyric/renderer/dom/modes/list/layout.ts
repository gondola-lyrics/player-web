import type { LineElement } from '@root/lyric/renderer/dom/components/line'
import type { ListModeConfigRequired } from './config'

import { buildLineVariableKey, buildRootVariableKey } from '@root/lyric/renderer/dom/css'

import { DEFAULT } from './config'

const SCROLL_EASING = buildRootVariableKey('scroll-easing')
const LINE_ANIMATION_DURATION = buildLineVariableKey('line-animation-duration')
const LINE_ANIMATION_DELAY = buildLineVariableKey('line-animation-delay')
const BROWSE_DURATION = 200

interface RowPosition {
  line: LineElement
  element: HTMLElement
  height: number
  backgroundHeight: number
  anchorY: number
  top: number
  anchor: number
  renderedY?: number
}

interface PositionOptions {
  /**
   * Lets the playback anchor position the list beyond its edges.
   */
  follow: boolean
  /**
   * Uses the shorter transition for a manual anchor when animations are enabled.
   */
  browsing: boolean
  immediate: boolean
  delay: number
}

export class ListLayout {
  private rows: RowPosition[] = []
  private height = 0
  private offset: number | undefined
  private delayUntil = 0

  constructor(private readonly content: HTMLElement) {}

  private updateAnimation(config: ListModeConfigRequired['scroll']['animation'], options: PositionOptions) {
    const now = performance.now()
    if (options.immediate) {
      this.delayUntil = 0
    } else if (options.delay > 0) {
      this.delayUntil = Math.max(this.delayUntil, now + options.delay)
    }

    const scrollAnimation = config.enabled && config.duration > 0
    const duration = scrollAnimation ? (options.browsing ? BROWSE_DURATION : config.duration) : 0
    // Pausing playback must not release a pending fade when scroll transitions are disabled.
    const delay = Math.max(0, this.delayUntil - now, scrollAnimation && !options.browsing ? config.uniform.delay : 0)
    const animate = !options.immediate && (duration > 0 || delay > 0)
    this.content.toggleAttribute('animatable', animate)
    if (!animate) {
      return
    }

    this.content.style.setProperty(SCROLL_EASING, config.easing)
    this.content.style.setProperty(LINE_ANIMATION_DURATION, `${duration}ms`)
    this.content.style.setProperty(LINE_ANIMATION_DELAY, `${delay}ms`)
  }

  /**
   * Caches natural dimensions independently of background visibility.
   */
  measure(lines: readonly LineElement[]) {
    this.rows = lines.map((line) => {
      return { line, element: line.element, ...line.measure(), top: 0, anchor: 0 }
    })
  }

  /**
   * Repositions rows from cached dimensions without measuring text during background transitions.
   */
  arrange(gap: number) {
    let top = 0
    for (const row of this.rows) {
      row.top = top
      row.anchor = top + row.anchorY
      top += row.height - (row.line.backgroundExpanded ? 0 : row.backgroundHeight) + gap
    }
    this.height = Math.max(0, top - gap)
    // Backgrounds can move later rows while the selected row's anchor stays unchanged.
    this.offset = undefined
  }

  /**
   * Aligns the selected row with the viewport anchor and clamps to the content edges with following disabled.
   */
  position(index: number, height: number, config: ListModeConfigRequired['scroll'], options: PositionOptions) {
    const row = this.rows[index]
    if (!row || height <= 0) {
      return
    }

    const anchor = Number.isFinite(config.anchor) ? Math.min(100, Math.max(0, config.anchor)) : DEFAULT.scroll.anchor
    const desired = (height * anchor) / 100 - row.anchor
    const offset = options.follow ? desired : Math.min(0, Math.max(height - this.height, desired))

    this.updateAnimation(config.animation, options)

    if (offset === this.offset) {
      return
    }

    this.offset = offset
    for (const row of this.rows) {
      const y = row.top + offset
      if (y !== row.renderedY) {
        row.element.style.transform = `translateY(${y}px)`
        row.renderedY = y
      }
    }
  }

  clear() {
    this.rows = []
    this.height = 0
    this.offset = undefined
    this.delayUntil = 0
  }
}
