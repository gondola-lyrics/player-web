import type { DeepRequired } from '@root/utils'

/**
 * Controls source events and their shared interaction affordance.
 */
export interface LineInteractionConfig {
  /**
   * Enables the pointer cursor and allows the individual source event switches to take effect.
   * Disabling it suppresses both events while preserving text selection and browser defaults.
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
  }),
})
