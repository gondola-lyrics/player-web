import type { TimeRange } from '@gondola-lyrics/model/common'
import type { WordConfigRequired } from '../config'

import { getTimeRangeDuration } from '@gondola-lyrics/model/common'

import { DEFAULT } from '../config'

const RELEASE_DURATION = 1000

export class FloatAnimation {
  readonly from: number
  readonly to: number

  private readonly duration: number
  private readonly lineStart: number
  private readonly wordDelay: number
  private delay = 0
  private animation?: Animation
  private releasing = false

  constructor(
    private readonly word: HTMLElement,
    range: TimeRange,
    block: TimeRange | undefined,
    config: Readonly<WordConfigRequired['float']>,
  ) {
    const duration = getTimeRangeDuration(range) ?? 0
    this.duration = Number.isFinite(duration) ? Math.max(1000, duration) : 1000
    this.lineStart = block?.start ?? range.start
    this.wordDelay = range.start - this.lineStart
    this.from = Number.isFinite(config.from) ? config.from : DEFAULT.float.from
    this.to = Number.isFinite(config.to) ? config.to : DEFAULT.float.to
    this.reset()
  }

  private reset() {
    this.animation?.cancel()
    this.animation = undefined
    this.delay = 0
    this.releasing = false
    this.word.style.translate = this.from === 0 ? '' : `0 ${this.from}px`
  }

  /**
   * Follows lyric time while active and returns from the current lift when the source deactivates.
   */
  updateState(active: boolean, lyricTime: number, playing: boolean, timeChanged = false) {
    if (this.from === this.to) {
      return
    }

    if (!active) {
      if (!this.animation || this.releasing) {
        return
      }

      const currentTime = Number(this.animation.currentTime ?? 0)
      const elapsed = Math.max(0, Math.min(this.duration, currentTime - this.delay))
      if (elapsed === 0) {
        this.reset()
        return
      }

      // Remove the word delay so every visible return finishes in the same interval.
      this.releasing = true
      this.delay = 0
      this.animation.effect!.updateTiming({ delay: 0 })
      this.animation.currentTime = elapsed
      this.animation.playbackRate = -elapsed / RELEASE_DURATION
      this.animation.play()
      return
    }

    const document = this.word.ownerDocument
    if (!this.animation || this.animation.timeline !== document.timeline) {
      this.reset()
      this.animation = this.word.animate([{ transform: `translateY(${this.from}px)` }, { transform: `translateY(${this.to}px)` }], {
        duration: this.duration,
        fill: 'both',
        composite: 'add',
        easing: 'ease',
      })
      this.animation.pause()
      this.animation.onfinish = () => {
        // A queued forward finish can arrive after the animation has begun returning.
        if (this.releasing && this.animation?.playState === 'finished') {
          this.reset()
        }
      }
      // The animation supplies both offsets while the underlying transform stays available for composition.
      this.word.style.translate = ''
    }

    // Resampling a running animation during layout updates can move it backward by part of a frame.
    if (!timeChanged && !this.releasing && playing && (this.animation.playState === 'running' || this.animation.playState === 'finished')) {
      return
    }

    this.releasing = false
    const relativeTime = lyricTime - this.lineStart
    const delay = this.wordDelay - Math.min(0, relativeTime)
    if (this.delay !== delay) {
      this.delay = delay
      this.animation.effect!.updateTiming({ delay })
    }
    if (this.animation.playbackRate !== 1) {
      this.animation.playbackRate = 1
    }

    // Playing an effect past its end would rewind it and lift the word again.
    if (relativeTime >= this.wordDelay + this.duration) {
      if (this.animation.playState !== 'finished') {
        this.animation.finish()
      }
      return
    }

    this.animation.currentTime = Math.max(0, relativeTime)
    if (playing) {
      if (this.animation.playState !== 'running') {
        this.animation.play()
      }
    } else {
      this.animation.pause()
    }
  }

  /**
   * Cancels the native animation and clears the word's held offset.
   */
  dispose() {
    this.reset()
    this.word.style.translate = ''
  }
}
