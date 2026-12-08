import type { DeepRequired } from '@root/utils'

/**
 * Fades rendered content at the fixed viewport edges without changing layout or hit testing.
 * Edge ranges are percentages clamped to 0–50; non-finite values use their defaults.
 */
export interface ContainerFadeConfig {
  /**
   * Applies the configured edge ranges, including while paused or browsing manually.
   * Disabling the fade preserves its ranges for the next activation.
   *
   * @default true
   */
  enabled?: boolean
  /**
   * Percentage of viewport height fading inward from the top; zero disables this edge.
   *
   * @default 5
   */
  top?: number
  /**
   * Percentage of viewport height fading inward from the bottom; zero disables this edge.
   *
   * @default 10
   */
  bottom?: number
  /**
   * Percentage of viewport width fading inward from the physical left edge; zero disables this edge.
   *
   * @default 0
   */
  left?: number
  /**
   * Percentage of viewport width fading inward from the physical right edge; zero disables this edge.
   *
   * @default 0
   */
  right?: number
}

/**
 * Viewport appearance shared by all display modes.
 */
export interface RendererContainerConfig {
  /**
   * Multiplies content opacity by the configured edge gradients; all-zero ranges remove the mask.
   */
  fade?: ContainerFadeConfig
}

export type RendererContainerConfigRequired = DeepRequired<RendererContainerConfig>

export const DEFAULT: RendererContainerConfigRequired = Object.freeze({
  fade: Object.freeze({ enabled: true, top: 5, bottom: 10, left: 0, right: 0 }),
})
