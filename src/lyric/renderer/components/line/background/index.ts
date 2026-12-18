import type { BackgroundConfigRequired } from './config'

import { buildClassName, buildLineVariableKey } from '@root/lyric/renderer/style/css'

import { DEFAULT } from './config'

const EXIT_FADE_RATIO = 0.65
const ENTER_DELAY = buildLineVariableKey('line-background-enter-delay')

export class BackgroundElement {
  readonly element: HTMLDivElement

  private expanded?: boolean
  private enterDelay = ''

  constructor(
    document: Document,
    private config: BackgroundConfigRequired,
  ) {
    this.element = document.createElement('div')
    this.element.className = buildClassName('background-group')
    this.updateConfig(config)
  }

  private getDuration(phase: 'enter' | 'exit'): number {
    const duration = this.config.collapse.transition[phase].duration
    return Number.isFinite(duration) ? Math.max(0, duration) : DEFAULT.collapse.transition[phase].duration
  }

  /**
   * Updates motion settings without invalidating natural text measurements.
   */
  updateConfig(config: BackgroundConfigRequired) {
    this.config = config
    const style = this.element.style
    for (const phase of ['enter', 'exit'] as const) {
      const motion = config.collapse.transition[phase]
      const duration = this.getDuration(phase)
      const variables = {
        duration: `${duration}ms`,
        easing: motion.easing,
        ...(phase === 'exit' ? { fade: `${duration * EXIT_FADE_RATIO}ms` } : {}),
      }
      for (const [field, value] of Object.entries(variables)) {
        const key = buildLineVariableKey(`line-background-${phase}-${field}`)
        if (style.getPropertyValue(key) !== value) {
          style.setProperty(key, value)
        }
      }
    }
  }

  /**
   * Keeps the group's natural dimensions while changing its visibility and logical footprint.
   * Returns whether the list needs to reposition subsequent rows.
   */
  updateState(focused: boolean, showAll: boolean, immediate: boolean): boolean {
    const expanded = !this.config.collapse.enabled || showAll || focused
    const animate =
      this.config.collapse.transition.enabled && !immediate && this.expanded !== undefined && this.getDuration(expanded ? 'enter' : 'exit') > 0
    // Removing transitions also cancels a running effect when only its duration changes to zero.
    this.element.toggleAttribute('animatable', animate)
    if (expanded === this.expanded) {
      return false
    }

    this.expanded = expanded
    this.element.toggleAttribute('expanded', expanded)
    this.element.inert = !expanded
    this.element.setAttribute('aria-hidden', String(!expanded))
    return true
  }

  /**
   * Synchronizes the enter transition delay with the list's row spacing schedule.
   */
  updateEnterDelay(delay: number) {
    const value = Number.isFinite(delay) && delay > 0 ? `${delay}ms` : ''
    if (value === this.enterDelay) {
      return
    }

    this.enterDelay = value
    if (value) {
      this.element.style.setProperty(ENTER_DELAY, value)
    } else {
      this.element.style.removeProperty(ENTER_DELAY)
    }
  }

  /**
   * Whether the list reserves this group's full natural height.
   */
  get isExpanded(): boolean {
    return this.expanded === true
  }

  /**
   * Time before following rows can reclaim the space without crossing visible background text.
   */
  get exitDelay(): number {
    return this.expanded === false && this.config.collapse.transition.enabled ? this.getDuration('exit') * EXIT_FADE_RATIO : 0
  }
}
