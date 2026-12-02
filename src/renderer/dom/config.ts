import type { ConfigManager, DeepRequired, NestedKeys } from '@root/utils'
import type { ContentConfig } from './components/line/config'
import type { ListModeConfig } from './modes/list/config'

import { DEFAULT as CONTENT_DEFAULT } from './components/line/config'
import { DEFAULT as LIST_DEFAULT } from './modes/list/config'

export type DomRendererMode = 'list'

/**
 * Shared content defaults and settings for each display mode.
 */
export interface DomRendererConfig {
  /**
   * Display mode used to render the current lyric.
   *
   * @default 'list'
   */
  mode?: DomRendererMode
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
 * Renderer settings with defaults applied and mode content overrides kept optional.
 */
export type DomRendererConfigRequired = DeepRequired<Omit<DomRendererConfig, 'modes'>> & {
  /**
   * Mode settings with layout and scrolling defaults applied.
   */
  modes: {
    /**
     * List settings whose omitted content fields inherit from `common.content`.
     */
    list: typeof LIST_DEFAULT
  }
}

/**
 * Dot-separated paths to renderer settings, including whole branches.
 */
export type DomRendererConfigKeys = NestedKeys<DomRendererConfig>
export type DomRendererConfigManager = ConfigManager<DomRendererConfigRequired, DomRendererConfig>

export const DEFAULT: DomRendererConfigRequired = Object.freeze({
  mode: 'list',
  common: Object.freeze({ content: CONTENT_DEFAULT }),
  modes: Object.freeze({ list: LIST_DEFAULT }),
})
