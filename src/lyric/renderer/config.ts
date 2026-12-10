import type { ConfigManager, DeepRequired, NestedKeys } from '@root/utils'
import type { RendererContainerConfig } from './container/config'

import { DEFAULT as CONTAINER_DEFAULT } from './container/config'

/**
 * Host viewport settings shared across pluggable display modes.
 */
export interface LyricRendererConfig {
  /**
   * Fixed viewport appearance shared by display modes.
   */
  container?: RendererContainerConfig
}

/**
 * Required renderer configuration shape with all defaults resolved.
 */
export type LyricRendererConfigRequired = DeepRequired<LyricRendererConfig>

/**
 * Dot-separated paths to renderer settings, including whole branches.
 */
export type LyricRendererConfigKeys = NestedKeys<LyricRendererConfig>
export type LyricRendererConfigManager = ConfigManager<LyricRendererConfigRequired, LyricRendererConfig>

export const DEFAULT: LyricRendererConfigRequired = Object.freeze({
  container: CONTAINER_DEFAULT,
})
