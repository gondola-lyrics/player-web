import type { TimeRange } from '@gondola-lyrics/model/common'
import type { TimeCue } from '@root/renderer/dom/timeline'
import type { WordFloatConfig } from '../config'

import { getTimeRangeDuration } from '@gondola-lyrics/model/common'

import { DEFAULT } from '../config'

export class FloatAnimation {
  readonly cues: TimeCue[] = []
  readonly from: number
  readonly to: number

  private readonly duration: number
  private readonly start: number
  private readonly blockEnd: number
  private animation?: Animation
  private position?: number
  private lastTime = NaN
  private lastPlaying = false

  constructor(
    private readonly word: HTMLElement,
    private readonly range: TimeRange,
    block: TimeRange | undefined,
    config: Readonly<Required<WordFloatConfig>>,
  ) {
    const duration = getTimeRangeDuration(range) ?? 0
    this.duration = Number.isFinite(duration) ? Math.max(1000, duration) : 1000
    this.start = Math.max(block?.start ?? range.start, range.start)
    this.blockEnd = block?.end ?? Infinity
    this.from = Number.isFinite(config.from) ? config.from : DEFAULT.float.from
    this.to = Number.isFinite(config.to) ? config.to : DEFAULT.float.to
    this.setPosition(this.from)

    if (this.blockEnd <= this.start || this.from === this.to) {
      return
    }

    const entranceEnd = Math.max(this.start, Math.min(this.blockEnd, range.start + this.duration))
    this.addCue(this.start, entranceEnd)
    if (Number.isFinite(this.blockEnd)) {
      const release = Math.min(this.duration, this.blockEnd - range.start)
      this.addCue(this.blockEnd, this.blockEnd + release)
    }
  }

  private addCue(start: number, end: number) {
    this.cues.push({
      range: { start, end },
      update: (lyricTime, playing) => {
        if (this.lastTime !== lyricTime || this.lastPlaying !== playing) {
          this.lastTime = lyricTime
          this.lastPlaying = playing
          const during = Math.min(this.duration, lyricTime - this.range.start, this.blockEnd - this.range.start)
          const release = Math.max(0, lyricTime - this.blockEnd)
          const time = lyricTime < this.start ? 0 : Math.max(0, during - release)
          const reverse = lyricTime >= this.blockEnd
          const moving = playing && lyricTime >= this.start && (reverse ? time > 0 : time < this.duration)
          this.update(time, moving, reverse)
        }
        return false
      },
    })
  }

  private setPosition(position: number) {
    if (position !== this.position) {
      this.position = position
      this.word.style.translate = position === 0 ? '' : `0 ${position}px`
    }
  }

  private update(time: number, playing: boolean, reverse: boolean) {
    if (!playing && (time <= 0 || time >= this.duration)) {
      this.setPosition(time >= this.duration ? this.to : this.from)
      this.animation?.cancel()
      this.animation = undefined
      return
    }

    if (!this.animation) {
      // Replacing the held translate keeps nonzero endpoints from adding to the animated offset.
      this.animation = this.word.animate([{ translate: `0 ${this.from}px` }, { translate: `0 ${this.to}px` }], {
        duration: this.duration,
        easing: 'ease',
        fill: 'both',
      })
    }

    this.animation.playbackRate = reverse ? -1 : 1
    this.animation.currentTime = time
    if (playing) {
      this.animation.play()
    } else {
      this.animation.pause()
    }
  }

  /**
   * Cancels the native animation and clears the word's held offset.
   */
  dispose() {
    this.animation?.cancel()
    this.animation = undefined
    this.word.style.translate = ''
  }
}
