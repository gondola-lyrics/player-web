import type { ConfigManager, DeepRequired, NestedKeys } from '@root/utils'

/**
 * Playback scheduling, lyric offsets, and active line matching.
 */
export interface LyricCorePlayerConfig {
  /**
   * `'animation'` uses animation frames, and `'timer'` schedules each tick after 16 ms.
   *
   * @default 'animation'
   */
  driver?: 'animation' | 'timer'
  /**
   * Offsets added to playback time when matching lyrics.
   */
  offset?: {
    /**
     * Offset in milliseconds applied to every lyric, with positive values making lyrics appear earlier.
     *
     * @default 0
     */
    global?: number
    /**
     * Includes the loaded lyric's metadata offset in lyric timing.
     *
     * @default true
     */
    useMeta?: boolean
    /**
     * Clears the temporary offset when a lyric is loaded.
     *
     * @default true
     */
    resetTempOnLyricChange?: boolean
  }
  /**
   * Includes timed lines between the first and last active display lines.
   *
   * @default true
   */
  bridgeActive?: boolean
  /**
   * Merges adjacent display end times when their gap is below this value in milliseconds.
   * Values at or below zero disable merging.
   *
   * @default 300
   */
  mergeWindow?: number
  /**
   * Maximum lines per merge group, formed from the end of the lyric.
   * Values at or below zero allow unlimited group size, and 1 disables merging.
   *
   * @default 3
   */
  mergeLimit?: number
}

export type LyricCorePlayerConfigRequired = DeepRequired<LyricCorePlayerConfig>

/**
 * Dot-separated paths for reading and updating player settings.
 */
export type LyricCorePlayerConfigKeys = NestedKeys<LyricCorePlayerConfig>

export type LyricCorePlayerConfigManager = ConfigManager<LyricCorePlayerConfigRequired, LyricCorePlayerConfig>

export const DEFAULT: LyricCorePlayerConfigRequired = Object.freeze({
  driver: 'animation',
  bridgeActive: true,
  mergeWindow: 300,
  mergeLimit: 3,
  offset: Object.freeze({
    global: 0,
    useMeta: true,
    resetTempOnLyricChange: true,
  }),
})
