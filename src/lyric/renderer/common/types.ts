export interface RenderChanges<Key extends string> {
  /**
   * Rebuilds lyric rows on the initial update or when the lyric is loaded again, including reuse of the same object.
   */
  readonly lyric: boolean
  /**
   * The viewport needs new measurements after resizing or an explicit refresh.
   */
  readonly size: boolean
  /**
   * Playback was repositioned, including seeks within the same lyric line.
   */
  readonly seek: boolean
  /**
   * The lyric clock changed through a seek or an offset adjustment.
   */
  readonly time: boolean
  /**
   * Dot-separated paths changed in this batch, including affected parent branches.
   */
  readonly config: ReadonlySet<Key>
}
