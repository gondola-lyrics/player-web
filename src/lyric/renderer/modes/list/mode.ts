import type { EnrichedLine, EnrichedLineBackground } from '@gondola-lyrics/model/enriched'
import type { RenderChanges, RenderFrameResult, RenderHost, RenderMode } from '@root/lyric/renderer/types'
import type { ListModeConfig, ListModeConfigKeys, ListModeConfigManager, ListModeConfigRequired } from './config'
import type { ListModeEventMap } from './events'
import type { ListLayoutReason, ScrollRowTiming } from './scroll'

import { TimingLevel } from '@gondola-lyrics/model/common'

import { LineElement } from '@root/lyric/renderer/components/line'
import { resolveContentDisplay } from '@root/lyric/renderer/components/line/content'
import { applyLineInteraction, clearLineInteraction } from '@root/lyric/renderer/components/line/interaction/style'
import { hasModelEmphasis } from '@root/lyric/renderer/components/word/animation'
import { buildClassName } from '@root/lyric/renderer/style/css'
import { RenderTimeline } from '@root/lyric/renderer/timeline'
import { ConfigManager, Event } from '@root/utils'

import { resolveLinePositions } from './alignment'
import { ListBlur } from './blur'
import { DEFAULT } from './config'
import { ListLayout } from './layout'
import { ListScroll } from './scroll'
import { LAYOUT_STYLE_KEYS, buildListStyle, getListStyles } from './style'

export class ListMode implements RenderMode {
  readonly id = 'list'
  /**
   * Live list content, interaction, layout, blur, and scroll settings.
   */
  readonly config: ListModeConfigManager
  /**
   * Line interaction and disposal notifications for this list mode instance.
   */
  readonly event = new Event<ListModeEventMap>()

  private readonly timeline = new RenderTimeline()

  private host?: RenderHost
  private element?: HTMLDivElement
  private content?: HTMLDivElement
  private observer?: ResizeObserver
  private layout?: ListLayout
  private scroll?: ListScroll
  private blur?: ListBlur
  private fonts?: FontFaceSet
  private motionView: Window | null = null
  private reducedMotion?: MediaQueryList

  private lines: LineElement[] = []
  private lineTimings: readonly ScrollRowTiming[] = []
  private modelHasEmphasis = false
  private duet?: ListModeConfigRequired['layout']['duet']
  private pendingConfigChanges = new Set<ListModeConfigKeys>()
  private activeIndexes = new Set<number>()
  private currentIndexes = new Set<number>()
  private focusedIndexes = new Set<number>()

  private styleInitialized = false
  private interactionDirty = true
  private layoutDirty = true
  private wordsReadDirty = false
  private positionsDirty = true
  private positionDelay = 0
  private expandingBackgrounds: number[] = []
  private backgroundsDirty = true
  private timeBackgroundsDirty = false
  private deferTimeSync = false
  private interludesDirty = true
  private timeInterludesDirty = false
  private motionDirty = false
  private blurDirty = true
  private timeBlurDirty = false
  private lineStateDirty = true

  private viewportHeight = 0
  private playing?: boolean
  private showAllBackgrounds?: boolean
  private following = false
  private browsing = false
  private isDisposed = false

  constructor(config?: ListModeConfig) {
    this.config = new ConfigManager<ListModeConfigRequired, ListModeConfig>(DEFAULT, config)
  }

  private handleConfigUpdate = (keys: Set<ListModeConfigKeys>) => {
    if (!this.host || this.isDisposed) {
      return
    }

    for (const key of keys) {
      this.pendingConfigChanges.add(key)
    }
    this.host.requestUpdate()
  }

  private handleSizeChange = () => {
    if (this.host && !this.isDisposed) {
      this.layoutDirty = true
      this.host.requestUpdate()
    }
  }

  private handleActiveChange = (index: number) => {
    const line = this.lines[index]
    if (line) {
      if (line.isFocused) {
        this.focusedIndexes.add(index)
      } else {
        this.focusedIndexes.delete(index)
      }

      // Wake frame-stepped emphasis cues so background or boundary-driven deactivations run their release fade.
      const emphasisCues = line.emphasisTimeCues
      if (emphasisCues.length > 0) {
        this.timeline.wake(emphasisCues)
      }
    }
    this.blurDirty = true
    this.backgroundsDirty = true
    this.interludesDirty = true

    // Wait for the player's active-lines update when a new main line starts ahead of it so expansion and follow scroll commit together.
    const deferUntilPlayerSync =
      this.following && !this.browsing && this.host?.player.currentPlaying === true && !this.activeIndexes.has(index) && line?.isMainActive === true
    if (deferUntilPlayerSync) {
      this.deferTimeSync = true
    } else {
      this.timeBackgroundsDirty = true
      this.timeInterludesDirty = true
      this.timeBlurDirty = true
    }
  }

  private handleInterludeOutroFade = () => {
    this.interludesDirty = true
    this.timeInterludesDirty = true
  }

  private handleMotionChange = () => {
    if (this.host && !this.isDisposed) {
      this.motionDirty = true
      this.host.requestUpdate()
    }
  }

  private isRowBrowsable = (index: number): boolean => {
    const line = this.lines[index]
    return line !== undefined && (!line.isInterlude || line.interludeExpanded)
  }

  private handleLineClick = (line: EnrichedLine | EnrichedLineBackground, index: number, event: MouseEvent) => {
    const { enabled, click } = this.config.current.interaction.line
    if (!this.isDisposed && enabled && click.enabled) {
      this.event.emit('line-click', line, index, event)
    }
  }

  private handleLineContextMenu = (line: EnrichedLine | EnrichedLineBackground, index: number, event: MouseEvent) => {
    const { enabled, context } = this.config.current.interaction.line
    if (!this.isDisposed && enabled && context.enabled) {
      this.event.emit('line-context-menu', line, index, event)
    }
  }

  private rebuildLines() {
    if (!this.host || !this.observer || !this.layout || !this.content || !this.scroll) {
      return
    }

    this.observer.disconnect()
    this.scroll.clear(this.layout.rows)
    this.layout.clear()
    for (const line of this.lines) {
      line.dispose()
    }

    const { document, player } = this.host
    this.modelHasEmphasis = hasModelEmphasis(player.currentInfo.lines)
    const display = resolveContentDisplay(this.config.current.content, this.reducedMotion?.matches === true, this.modelHasEmphasis)
    this.lines = player.currentInfo.lines.map((line, index) => {
      return new LineElement(
        document,
        line,
        index,
        display,
        {
          click: this.handleLineClick,
          contextMenu: this.handleLineContextMenu,
        },
        this.handleActiveChange,
        this.handleInterludeOutroFade,
      )
    })
    this.lineTimings = player.currentInfo.lines.map((line) => {
      return { start: line.time?.start, end: line.time?.end }
    })
    this.content.replaceChildren(...this.lines.map((line) => line.element))
    this.duet = undefined
    for (const line of this.lines) {
      this.observer.observe(line.element)
    }

    this.scroll.reset(0)
    this.activeIndexes.clear()
    this.currentIndexes.clear()
    this.focusedIndexes.clear()
    this.showAllBackgrounds = undefined
    this.lineStateDirty = true
    this.expandingBackgrounds = []
    this.backgroundsDirty = true
    this.timeBackgroundsDirty = false
    this.deferTimeSync = false
    this.interludesDirty = true
    this.timeInterludesDirty = false
    this.motionDirty = false
    this.blurDirty = true
    this.timeBlurDirty = false
    this.layoutDirty = true
    this.wordsReadDirty = false
  }

  private syncFonts() {
    if (!this.host) {
      return
    }

    const fonts = this.host.document.fonts
    if (fonts === this.fonts) {
      return
    }

    this.fonts?.removeEventListener('loadingdone', this.handleSizeChange)
    this.fonts = fonts
    this.fonts.addEventListener('loadingdone', this.handleSizeChange)
    this.layoutDirty = true
  }

  private syncMotionPreference() {
    if (!this.host) {
      return
    }

    const view = this.host.document.defaultView
    if (view === this.motionView) {
      return
    }

    this.reducedMotion?.removeEventListener('change', this.handleMotionChange)

    this.motionView = view
    this.reducedMotion = view?.matchMedia('(prefers-reduced-motion: reduce)')
    this.reducedMotion?.addEventListener('change', this.handleMotionChange)
  }

  private updateInteraction(configChanges: ReadonlySet<ListModeConfigKeys>) {
    if (!this.host || (!this.interactionDirty && !configChanges.has('interaction'))) {
      return
    }

    applyLineInteraction(this.host.element, this.config.current.interaction)
    this.interactionDirty = false
  }

  private updateStyle(configChanges: ReadonlySet<ListModeConfigKeys>) {
    if (
      !this.host ||
      (this.styleInitialized && !configChanges.has('content') && !configChanges.has('interaction') && !configChanges.has('layout.duet'))
    ) {
      return
    }

    const changed = this.host.updateVariables(buildListStyle(this.config))
    this.styleInitialized = true
    if (LAYOUT_STYLE_KEYS.some((key) => changed.has(key))) {
      this.layoutDirty = true
    }
  }

  private syncContent(changes: RenderChanges, configChanges: ReadonlySet<ListModeConfigKeys>): boolean {
    this.syncFonts()
    this.syncMotionPreference()

    let timeCuesChanged = changes.lyric
    if (changes.lyric) {
      this.rebuildLines()
    } else if (configChanges.has('content') || this.motionDirty) {
      const display = resolveContentDisplay(this.config.current.content, this.reducedMotion?.matches === true, this.modelHasEmphasis)
      const lyricTime = this.host ? this.host.player.currentTime + this.host.player.currentOffset : undefined
      const playing = this.host?.player.currentPlaying
      for (const line of this.lines) {
        const changed = line.updateConfig(display, lyricTime, playing)
        this.layoutDirty ||= changed.layout
        this.wordsReadDirty ||= changed.readWords === true
        timeCuesChanged ||= changed.timeCues
      }
      this.motionDirty = false
    }

    if (timeCuesChanged) {
      this.timeline.replace(this.lines.flatMap((line) => line.timeCues))
    } else if (configChanges.has('content.word.emphasis')) {
      // Wake focused rows so in-place spring parameter updates resume animating even after previous springs settled.
      for (const index of this.focusedIndexes) {
        const emphasisCues = this.lines[index]?.emphasisTimeCues
        if (emphasisCues && emphasisCues.length > 0) {
          this.timeline.wake(emphasisCues)
        }
      }
    }

    return timeCuesChanged
  }

  private updateAlignment() {
    if (!this.host || !this.content) {
      return
    }

    const duet = this.config.current.layout.duet
    if (duet === this.duet) {
      return
    }

    const positions = resolveLinePositions(this.host.player.currentInfo, duet)
    for (const [index, line] of this.lines.entries()) {
      const position = positions[index]!
      if (line.element.getAttribute('position') !== position) {
        line.element.setAttribute('position', position)
      }
    }
    this.content.toggleAttribute('duet', positions.includes('right'))
    this.duet = duet
    this.layoutDirty = true
  }

  private updateLineState(
    activeIndexes: readonly number[],
    currentIndexes: readonly number[],
    fullSync: boolean,
    playingChanged: boolean,
    timeChanged: boolean,
  ) {
    if (!this.host) {
      return
    }

    const active = new Set(activeIndexes)
    const current = new Set(currentIndexes)
    const lyricTime = this.host.player.currentTime + this.host.player.currentOffset
    const playing = this.host.player.currentPlaying

    if (fullSync) {
      for (const [index, line] of this.lines.entries()) {
        line.updateState(active.has(index), current.has(index), lyricTime, playing, timeChanged)
        if (active.has(index) && line.emphasisTimeCues.length > 0) {
          this.timeline.wake(line.emphasisTimeCues)
        }
      }
    } else {
      const dirty = new Set<number>()
      for (const index of this.activeIndexes) {
        if (!active.has(index)) {
          dirty.add(index)
        }
      }
      for (const index of active) {
        if (!this.activeIndexes.has(index)) {
          dirty.add(index)
        }
      }

      for (const index of this.currentIndexes) {
        if (!current.has(index)) {
          dirty.add(index)
        }
      }
      for (const index of current) {
        if (!this.currentIndexes.has(index)) {
          dirty.add(index)
        }
      }

      if (playingChanged) {
        for (const index of active) {
          dirty.add(index)
        }
        for (const index of current) {
          dirty.add(index)
        }
        for (const index of this.focusedIndexes) {
          dirty.add(index)
        }
      }

      for (const index of dirty) {
        const line = this.lines[index]
        if (!line) {
          continue
        }

        line.updateState(active.has(index), current.has(index), lyricTime, playing, timeChanged)
        const emphasisCues = line.emphasisTimeCues
        if (emphasisCues.length > 0) {
          this.timeline.wake(emphasisCues)
        }
      }
    }

    this.activeIndexes = active
    this.currentIndexes = current
    this.lineStateDirty = false
  }

  private updateBackgrounds(immediate = false) {
    if (!this.scroll) {
      return
    }

    const showAll = !this.following || this.scroll.isBrowsing
    for (const [index, line] of this.lines.entries()) {
      const changed = line.updateBackground(showAll, immediate)
      if (!changed) {
        continue
      }

      this.positionsDirty = true
      if (line.backgroundExpanded) {
        this.expandingBackgrounds.push(index)
      } else {
        line.updateBackgroundEnterDelay(0)
        this.positionDelay = Math.max(this.positionDelay, line.backgroundExitDelay)
      }
    }
    if (this.expandingBackgrounds.length > 0) {
      this.positionDelay = 0
    }
    this.showAllBackgrounds = showAll
    this.backgroundsDirty = false
    this.timeBackgroundsDirty = false
  }

  private updateInterludes(): boolean {
    if (!this.scroll) {
      return false
    }

    const collapse = this.config.current.content.interlude.collapse
    const autoFollow = this.following && !this.scroll.isBrowsing
    const leadAnchor = autoFollow ? this.scroll.index : -1
    let changed = false

    for (const [index, line] of this.lines.entries()) {
      if (!line.isInterlude) {
        continue
      }

      const active = leadAnchor === index || line.isFocused
      const fadedOut = autoFollow && line.isInterludeOutroFaded
      const expanded = !collapse || (active && !fadedOut)
      if (line.updateInterlude(expanded)) {
        changed = true
        this.positionsDirty = true
        this.blurDirty = true
        this.timeBlurDirty = true
        if (expanded) {
          this.timeline.wake(line.interludeTimeCues)
        }
      }
    }

    this.interludesDirty = false
    this.timeInterludesDirty = false
    return changed
  }

  private resolvePositionReason(wasBrowsing: boolean, previousAnchor: number): ListLayoutReason {
    if (this.browsing) {
      return 'browse'
    }

    if (wasBrowsing) {
      return 'resume'
    }

    if (this.positionsDirty && this.scroll?.index === previousAnchor) {
      return 'background'
    }

    return 'follow'
  }

  private positionLines(reason: ListLayoutReason) {
    if (!this.layout || !this.scroll) {
      return
    }

    const list = this.config.current
    if (this.positionsDirty) {
      const gap = Number.isFinite(list.layout.gap) ? Math.max(0, list.layout.gap) : DEFAULT.layout.gap
      this.layout.arrange(gap)
      this.positionsDirty = false
    }

    const lyricTime = this.host ? this.host.player.currentTime + this.host.player.currentOffset : undefined
    const expanding = this.expandingBackgrounds
    const enterDelays = this.scroll.position(this.layout, this.viewportHeight, list.scroll, {
      follow: this.following,
      reason: this.reducedMotion?.matches ? 'immediate' : reason,
      delay: this.positionDelay,
      expandingBackgrounds: expanding,
      timings: this.lineTimings,
      lyricTime,
    })
    for (let i = 0; i < expanding.length; i++) {
      this.lines[expanding[i]!]?.updateBackgroundEnterDelay(enterDelays[i] ?? 0)
    }
    expanding.length = 0
    this.positionDelay = 0
  }

  private hasStoppedBackgroundTransition(configChanges: ReadonlySet<ListModeConfigKeys>): boolean {
    if (!configChanges.has('content.background.collapse.transition')) {
      return false
    }

    const { enabled, exit } = this.config.current.content.background.collapse.transition
    if (!enabled) {
      return true
    }

    return Number.isFinite(exit.duration) && exit.duration <= 0
  }

  private updateLayout(changes: RenderChanges, configChanges: ReadonlySet<ListModeConfigKeys>, reason: ListLayoutReason) {
    if (!this.element || !this.layout || !this.scroll) {
      return
    }

    const layoutChanged = this.layoutDirty || changes.size || configChanges.has('layout.duet')
    const gapChanged = configChanges.has('layout.gap')
    if (layoutChanged) {
      this.viewportHeight = this.element.clientHeight
      for (const line of this.lines) {
        line.readWords()
      }

      this.layout.measure(this.lines)
      this.scroll.resetMotion(this.layout.rows)
      for (const line of this.lines) {
        line.applyWords()
      }

      this.layoutDirty = this.viewportHeight === 0
      this.wordsReadDirty = false
      this.positionsDirty = true
    } else {
      if (this.wordsReadDirty) {
        for (const line of this.lines) {
          line.readWords()
        }
        for (const line of this.lines) {
          line.applyWords()
        }
        this.wordsReadDirty = false
      }

      if (gapChanged) {
        this.positionsDirty = true
      }
    }

    const anchorChanged = configChanges.has('scroll.anchor') || configChanges.has('scroll.follow')
    const immediate = layoutChanged || gapChanged || anchorChanged || changes.time || this.hasStoppedBackgroundTransition(configChanges)

    this.positionLines(immediate ? 'immediate' : reason)
  }

  private updateBlur(immediate = false) {
    if (!this.blur || !this.scroll) {
      return
    }

    this.blur.update(this.lines, this.config.current.effect.blur, {
      follow: this.following,
      browsing: this.scroll.isBrowsing,
      immediate,
    })
    this.blurDirty = false
    this.timeBlurDirty = false
  }

  /**
   * Returns static CSS modules for the shared line components, interaction states, and list layout.
   */
  queryStyles(): readonly string[] {
    return getListStyles()
  }

  /**
   * Mounts the list viewport into the host element and binds document and configuration listeners.
   */
  mount(host: RenderHost) {
    if (this.isDisposed) {
      throw new Error('Cannot mount a disposed ListMode.')
    }
    if (this.host) {
      throw new Error('ListMode is already mounted to a renderer.')
    }

    const document = host.document
    const element = document.createElement('div')
    element.className = buildClassName('container')

    const content = document.createElement('div')
    content.className = buildClassName('list-content')
    element.appendChild(content)
    host.element.appendChild(element)

    this.host = host
    this.element = element
    this.content = content
    this.layout = new ListLayout()
    this.scroll = new ListScroll(element, content, host.requestUpdate, host.requestFrame, this.isRowBrowsable)
    this.blur = new ListBlur(content)
    this.observer = new ResizeObserver(this.handleSizeChange)
    this.fonts = document.fonts
    this.fonts.addEventListener('loadingdone', this.handleSizeChange)
    this.syncMotionPreference()

    this.pendingConfigChanges = new Set()
    this.activeIndexes = new Set()
    this.currentIndexes = new Set()
    this.focusedIndexes = new Set()
    this.styleInitialized = false
    this.interactionDirty = true
    this.layoutDirty = true
    this.wordsReadDirty = false
    this.positionsDirty = true
    this.positionDelay = 0
    this.expandingBackgrounds = []
    this.backgroundsDirty = true
    this.timeBackgroundsDirty = false
    this.deferTimeSync = false
    this.interludesDirty = true
    this.timeInterludesDirty = false
    this.motionDirty = false
    this.blurDirty = true
    this.timeBlurDirty = false
    this.lineStateDirty = true
    this.duet = undefined
    this.viewportHeight = 0
    this.playing = undefined
    this.showAllBackgrounds = undefined
    this.following = false
    this.browsing = false

    this.config.event.add('update', this.handleConfigUpdate)
  }

  /**
   * Rebinds document-owned font and reduced-motion listeners after the host moves or refreshes.
   */
  refresh() {
    if (!this.host || this.isDisposed) {
      return
    }

    this.syncFonts()
    this.syncMotionPreference()
  }

  /**
   * Preserves manual browsing across playback updates and keeps automatic return free of stagger delays.
   */
  update(changes: RenderChanges) {
    if (!this.host || !this.scroll || this.isDisposed) {
      return
    }

    const configChanges = this.pendingConfigChanges
    this.pendingConfigChanges = new Set()
    const styleWasInitialized = this.styleInitialized

    this.updateInteraction(configChanges)
    this.updateStyle(configChanges)

    const interactionOnly =
      styleWasInitialized &&
      configChanges.size > 0 &&
      !changes.lyric &&
      !changes.size &&
      !changes.seek &&
      !changes.time &&
      !this.layoutDirty &&
      !this.positionsDirty &&
      !this.backgroundsDirty &&
      !this.interludesDirty &&
      !this.motionDirty &&
      !this.blurDirty &&
      [...configChanges].every((key) => {
        return key === 'interaction' || key.startsWith('interaction.')
      })
    if (interactionOnly) {
      return
    }

    const wasFollowing = this.following
    const wasBrowsing = this.browsing
    const previousAnchor = this.scroll.index

    const { currentInfo, activeIndexes, currentIndexes, currentPlaying } = this.host.player
    const list = this.config.current
    const timed = currentInfo.timing === TimingLevel.LINE || currentInfo.timing === TimingLevel.WORD
    const follow = list.scroll.follow && timed
    this.following = follow
    const timeCuesChanged = this.syncContent(changes, configChanges)

    if (changes.seek) {
      this.scroll.reset()
    }

    const activeIndex = follow ? (activeIndexes[0] ?? 0) : undefined
    const lyricTime = this.host.player.currentTime + this.host.player.currentOffset
    const returningFromBrowse = wasBrowsing && !this.scroll.isBrowsing
    this.scroll.update({
      activeIndex,
      lineCount: this.lines.length,
      timings: this.lineTimings,
      lyricTime,
      playing: currentPlaying,
      config: list.scroll,
      reset: changes.lyric || changes.seek || changes.time || returningFromBrowse || !wasFollowing,
    })
    this.browsing = this.scroll.isBrowsing
    if (this.browsing !== wasBrowsing) {
      for (const line of this.lines) {
        line.updateBrowsing(this.browsing)
      }
    }

    this.updateAlignment()

    const playingChanged = this.playing !== undefined && currentPlaying !== this.playing
    this.playing = currentPlaying
    const fullLineState = this.lineStateDirty || changes.lyric || changes.time || timeCuesChanged
    this.updateLineState(activeIndexes, currentIndexes, fullLineState, playingChanged, changes.time)

    const showAll = !this.following || this.scroll.isBrowsing
    const immediateBackgrounds = changes.lyric || changes.time || changes.size || this.layoutDirty || configChanges.has('layout')
    if (this.backgroundsDirty || showAll !== this.showAllBackgrounds || configChanges.has('content.background') || immediateBackgrounds) {
      this.updateBackgrounds(immediateBackgrounds)
    }

    if (
      this.interludesDirty ||
      this.scroll.index !== previousAnchor ||
      this.following !== wasFollowing ||
      this.browsing !== wasBrowsing ||
      configChanges.has('content.interlude') ||
      immediateBackgrounds
    ) {
      this.updateInterludes()
    }

    const reason = this.resolvePositionReason(wasBrowsing, previousAnchor)
    this.updateLayout(changes, configChanges, reason)

    if (
      this.blurDirty ||
      this.following !== wasFollowing ||
      this.browsing !== wasBrowsing ||
      configChanges.has('effect.blur') ||
      changes.lyric ||
      changes.time
    ) {
      this.updateBlur(changes.lyric || changes.time)
    }

    if (changes.time && !timeCuesChanged) {
      this.timeline.sync()
    } else if (playingChanged && currentPlaying) {
      // Wake active interludes whose cues went idle while paused so breathing and dot progress resume on play.
      for (const index of this.focusedIndexes) {
        const line = this.lines[index]
        if (line?.isInterlude && line.interludeExpanded) {
          this.timeline.wake(line.interludeTimeCues)
        }
      }
    }
  }

  /**
   * Advances source highlights and time-driven scroll motion without applying follow delays to background-only layout changes.
   */
  updateTime(lyricTime: number, now: number): RenderFrameResult {
    if (!this.host || this.isDisposed) {
      return { nextLyricTime: Infinity, animating: false }
    }

    const playing = this.host.player.currentPlaying
    this.deferTimeSync = false
    let next = this.timeline.updateTime(lyricTime, playing, now)
    if (this.timeBackgroundsDirty && !this.deferTimeSync) {
      this.updateBackgrounds()
    }

    let interludeChanged = false
    if (this.timeInterludesDirty) {
      interludeChanged = this.updateInterludes()
    }

    const stepped = this.scroll?.step(now) ?? false
    let leadNext = Infinity
    let leadChanged = false
    if (this.scroll && this.following && !this.scroll.isBrowsing) {
      const lead = this.scroll.advanceLead(lyricTime, playing, this.lineTimings, this.config.current.scroll)
      leadNext = lead.nextLyricTime
      leadChanged = lead.changed
      if (leadChanged) {
        interludeChanged = this.updateInterludes() || interludeChanged
      }
    }

    if (leadChanged) {
      this.positionLines('follow')
    } else if (this.positionsDirty) {
      this.positionLines('background')
    }

    if (interludeChanged) {
      // Resample any newly expanded interlude cue on this tick so zero-delay starts never miss their first frame.
      next = Math.min(next, this.timeline.updateTime(lyricTime, playing, now))
    }

    if (this.timeBlurDirty) {
      this.updateBlur()
    }

    const animating = stepped || (this.scroll?.isAnimating ?? false) || this.timeline.isAnimating
    return { nextLyricTime: Math.min(next, leadNext), animating }
  }

  /**
   * Detaches DOM nodes, observers, and configuration forwarding while preserving config and event listeners for reuse.
   */
  unmount() {
    if (!this.host) {
      return
    }

    this.config.event.remove('update', this.handleConfigUpdate)
    this.pendingConfigChanges.clear()
    this.activeIndexes.clear()
    this.currentIndexes.clear()
    this.focusedIndexes.clear()
    this.playing = undefined
    this.showAllBackgrounds = undefined
    clearLineInteraction(this.host.element)

    this.observer?.disconnect()
    this.fonts?.removeEventListener('loadingdone', this.handleSizeChange)
    this.reducedMotion?.removeEventListener('change', this.handleMotionChange)
    this.scroll?.dispose(this.layout?.rows)
    this.layout?.clear()
    this.timeline.replace([])

    for (const line of this.lines) {
      line.dispose()
    }

    this.lines = []
    this.lineTimings = []
    this.expandingBackgrounds = []
    this.deferTimeSync = false
    this.element?.remove()

    this.host = undefined
    this.element = undefined
    this.content = undefined
    this.observer = undefined
    this.layout = undefined
    this.scroll = undefined
    this.blur = undefined
    this.fonts = undefined
    this.motionView = null
    this.reducedMotion = undefined
    this.duet = undefined
  }

  /**
   * Permanently releases DOM state, subscriptions, and all mode event listeners.
   */
  dispose() {
    if (this.isDisposed) {
      return
    }

    this.isDisposed = true
    this.unmount()
    this.event.emit('dispose')
    this.event.clear()
  }
}
