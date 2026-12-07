import type { DeepRequired } from '@root/utils'

/**
 * Controls background feedback independently of text opacity and layout.
 */
export interface LineInteractionBackgroundConfig {
  /**
   * Allows visual feedback while line interaction is enabled.
   * Disabling it preserves line events and the pointer cursor.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * CSS color shared by hover and pressed feedback.
   * Its alpha channel is multiplied by the state's opacity.
   *
   * @default 'currentColor'
   */
  color?: string
  /**
   * Corner radius in CSS pixels, clamped to zero or greater.
   * It does not change text layout.
   *
   * @default 8
   */
  radius?: number
  /**
   * Background opacity while hovered, clamped to the range from zero to one.
   * Zero hides hover feedback without disabling pressed feedback or events.
   *
   * @default 0.08
   */
  hoverOpacity?: number
  /**
   * Background opacity while the browser applies :active, clamped from zero to one.
   * Replaces hover opacity while pressed, including when set to zero.
   *
   * @default 0.16
   */
  pressedOpacity?: number
  /**
   * Transitions only background opacity between interaction states.
   */
  transition?: {
    /**
     * Enables transitions unless reduced motion is requested.
     * Disabling interaction or background feedback always hides it immediately.
     *
     * @default true
     */
    enabled?: boolean
    /**
     * Duration in milliseconds, with values at or below zero applying immediately.
     *
     * @default 120
     */
    duration?: number
    /**
     * CSS timing function for the opacity transition.
     *
     * @default 'ease'
     */
    easing?: string
  }
}

/**
 * Controls each lyric source's content block, including its annotations.
 * Background sources and instrumental lines each use their own content block.
 */
export interface LineInteractionConfig {
  /**
   * Allows individually enabled line events, text selection, the pointer cursor, and background feedback.
   * Disabling it suppresses these interactions without preventing the browser's own context menu.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Controls left-click notifications independently of context-menu notifications.
   */
  click?: {
    /**
     * Allows line-click events while the line interaction switch is enabled.
     *
     * @default true
     */
    enabled?: boolean
  }
  /**
   * Controls context-menu notifications without suppressing the browser's own menu.
   */
  context?: {
    /**
     * Allows line-context-menu events while the line interaction switch is enabled.
     *
     * @default true
     */
    enabled?: boolean
  }
  /**
   * Controls native text selection across lyrics, annotations, and instrumental lines.
   */
  selection?: {
    /**
     * Allows text selection while the line interaction switch is enabled.
     * Disabling it clears an existing selection only when every range is contained in this renderer.
     *
     * @default false
     */
    enabled?: boolean
  }
  /**
   * Shared feedback appearance for main sources, background sources, and instrumental lines.
   */
  background?: LineInteractionBackgroundConfig
}

/**
 * Renderer-instance interaction settings shared by its display modes.
 */
export interface RendererInteractionConfig {
  /**
   * Applies to main sources, background sources, and instrumental lines.
   */
  line?: LineInteractionConfig
}

export type RendererInteractionConfigRequired = DeepRequired<RendererInteractionConfig>

export const DEFAULT: RendererInteractionConfigRequired = Object.freeze({
  line: Object.freeze({
    enabled: true,
    click: Object.freeze({ enabled: true }),
    context: Object.freeze({ enabled: true }),
    selection: Object.freeze({ enabled: false }),
    background: Object.freeze({
      enabled: true,
      color: 'currentColor',
      radius: 8,
      hoverOpacity: 0.08,
      pressedOpacity: 0.16,
      transition: Object.freeze({
        enabled: true,
        duration: 120,
        easing: 'ease',
      }),
    }),
  }),
})
