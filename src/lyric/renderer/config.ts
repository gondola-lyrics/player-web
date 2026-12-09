import type { ConfigManager, DeepRequired, NestedKeys } from '@root/utils'
import type { ContentConfig } from './components/line/config'
import type { RendererContainerConfig } from './container/config'
import type { RendererInteractionConfig } from './interaction/config'
import type { ListModeConfig } from './modes/list/config'

import { DEFAULT as CONTENT_DEFAULT } from './components/line/config'
import { DEFAULT as CONTAINER_DEFAULT } from './container/config'
import { DEFAULT as INTERACTION_DEFAULT } from './interaction/config'
import { DEFAULT as LIST_DEFAULT } from './modes/list/config'

export type LyricRendererMode = 'list'

/**
 * Shared content defaults and settings for each display mode.
 */
export interface LyricRendererConfig {
  /**
   * Display mode used to render the current lyric.
   *
   * @default 'list'
   */
  mode?: LyricRendererMode
  /**
   * Fixed viewport appearance shared by display modes.
   */
  container?: RendererContainerConfig
  /**
   * Source event switches and interaction feedback shared by display modes.
   */
  interaction?: RendererInteractionConfig
  /**
   * Shared defaults used when a mode omits a content field.
   */
  common?: {
    /**
     * Text display, appearance, and word effects shared by display modes.
     */
    content?: ContentConfig
  }
  /**
   * Settings and content overrides for each display mode.
   */
  modes?: {
    /**
     * Layout, scrolling, and content overrides for list display.
     */
    list?: ListModeConfig
  }
}

/**
 * Required renderer configuration shape; inherited fields are resolved when consumed.
 */
export type LyricRendererConfigRequired = DeepRequired<LyricRendererConfig>

/**
 * Dot-separated paths to renderer settings, including whole branches.
 */
export type LyricRendererConfigKeys = NestedKeys<LyricRendererConfig>
export type LyricRendererConfigManager = ConfigManager<LyricRendererConfigRequired, LyricRendererConfig>

export const DEFAULT: LyricRendererConfigRequired = Object.freeze({
  mode: 'list',
  container: CONTAINER_DEFAULT,
  interaction: INTERACTION_DEFAULT,
  common: Object.freeze({ content: CONTENT_DEFAULT }),
  modes: Object.freeze({ list: LIST_DEFAULT }),
})
