import type { ListMode, ListModeConfig, LyricPlayerConfig, LyricRenderer, LyricRendererConfig } from '@gondola-lyrics/player/lyric'
import type { usePlayer } from './usePlayer'

import { onScopeDispose, ref, shallowRef } from 'vue'

import { readRecord, readStorage, writeStorage } from '../lib/storage'

export const LIST_PRESET: ListModeConfig = {
  content: { style: { font: { size: 38, weight: 500 } } },
}

const SETTINGS_KEY = 'gondola-player-settings-v1'

const readLegacyContent = (line: unknown, word?: unknown) => {
  const appearance = readRecord(line)
  const enabled = readRecord(word).enabled ?? readRecord(appearance.words).enabled
  const unit = enabled ? 'word' : 'line'
  return {
    unit: typeof enabled === 'boolean' ? unit : undefined,
    style: { font: readRecord(appearance.font), states: readRecord(appearance.style) },
  } as const
}

const restoreDisplayConfig = (rendererConfig: LyricRenderer['config'], listConfig: ListMode['config'], saved: Record<string, unknown>) => {
  const renderer = readRecord(saved.renderer)
  const common = readRecord(renderer.common)
  const legacyList = readRecord(readRecord(renderer.modes).list)
  const { resumeDelay } = readRecord(legacyList.scroll)
  const { gap } = legacyList

  rendererConfig.merge({
    container: readRecord(renderer.container),
  } as LyricRendererConfig)

  // Apply legacy nested renderer preferences first so current flat list settings override them.
  listConfig.merge('content', readLegacyContent(renderer.line))
  listConfig.merge('content', readLegacyContent(common.line, common.word))
  listConfig.merge('content', readRecord(common.content))
  listConfig.merge({
    content: readLegacyContent(legacyList.line, legacyList.word),
    interaction: readRecord(renderer.interaction),
    layout: {
      gap: typeof gap === 'number' ? gap : undefined,
    },
    scroll: {
      resume: {
        enabled: saved.autoResume === false || resumeDelay === Infinity ? false : undefined,
        delay: typeof resumeDelay === 'number' && Number.isFinite(resumeDelay) ? resumeDelay : undefined,
      },
    },
  } as ListModeConfig)
  listConfig.merge(legacyList as ListModeConfig)
  listConfig.merge(readRecord(saved.list) as ListModeConfig)
}

const pickOverrides = (current: object, defaults: object): Record<string, unknown> => {
  if (current === defaults) {
    return {}
  }

  const baseline = defaults as Record<string, unknown>
  const entries: [string, unknown][] = []

  for (const [key, value] of Object.entries(current)) {
    const defaultValue = baseline[key]
    if (Object.is(value, defaultValue)) {
      continue
    }
    if (Array.isArray(value)) {
      // Orders are atomic config values; serializing array indices would lose them on restore.
      if (
        !Array.isArray(defaultValue) ||
        value.length !== defaultValue.length ||
        value.some((item, index) => !Object.is(item, defaultValue[index]))
      ) {
        entries.push([key, value])
      }
    } else if (value !== null && typeof value === 'object') {
      const children = pickOverrides(value, defaultValue !== null && typeof defaultValue === 'object' ? defaultValue : {})
      if (Object.keys(children).length > 0) {
        entries.push([key, children])
      }
    } else {
      entries.push([key, value])
    }
  }

  return Object.fromEntries(entries)
}

/**
 * Persists configuration overrides so inherited styles can follow updated presets.
 */
export const useSettings = (player: ReturnType<typeof usePlayer>) => {
  const { core, list, renderer } = player

  list.config.merge(LIST_PRESET)
  const coreDefaults = core.config.current
  const rendererDefaults = renderer.config.current
  const listDefaults = list.config.current

  const saved = readRecord(readStorage(SETTINGS_KEY))
  const savedCore = readRecord(saved.core)

  core.config.merge({
    ...savedCore,
    driver: savedCore.driver === 'animation' || savedCore.driver === 'timer' ? savedCore.driver : undefined,
  } as LyricPlayerConfig)
  restoreDisplayConfig(renderer.config, list.config, saved)

  const coreConfig = shallowRef(core.config.current)
  const rendererConfig = shallowRef(renderer.config.current)
  const listConfig = shallowRef(list.config.current)
  const storageAvailable = ref(true)
  const temporaryOffset = ref(0)

  const persist = () => {
    const settings = {
      core: pickOverrides(core.config.current, coreDefaults),
      renderer: pickOverrides(renderer.config.current, rendererDefaults),
      list: pickOverrides(list.config.current, listDefaults),
    }
    const stored = writeStorage(SETTINGS_KEY, settings)

    storageAvailable.value = stored && storageAvailable.value
  }

  const handleCore: Parameters<typeof core.config.event.add<'update'>>[1] = () => {
    coreConfig.value = core.config.current
    persist()
  }

  const handleRenderer: Parameters<typeof renderer.config.event.add<'update'>>[1] = () => {
    rendererConfig.value = renderer.config.current
    persist()
  }

  const handleList: Parameters<typeof list.config.event.add<'update'>>[1] = () => {
    listConfig.value = list.config.current
    persist()
  }

  const handleLyric = () => {
    if (core.config.current.offset.resetTempOnLyricChange) {
      temporaryOffset.value = 0
    }
  }

  type ResetScope = 'all' | 'core' | 'contentTypography' | 'contentAnnotation' | 'scrollFollow'

  const reset = (scope: ResetScope) => {
    switch (scope) {
      case 'all':
        core.config.reset()
        core.updateTempOffset(0)
        temporaryOffset.value = 0
        renderer.config.reset()
        list.config.reset()
        list.config.merge(LIST_PRESET)
        break
      case 'core':
        core.config.reset()
        core.updateTempOffset(0)
        temporaryOffset.value = 0
        break
      case 'contentTypography':
        list.config.reset('content.unit')
        list.config.reset('content.style')
        list.config.merge(LIST_PRESET)
        break
      case 'contentAnnotation':
        list.config.reset('content.sort')
        list.config.reset('content.annotation')
        break
      case 'scrollFollow':
        list.config.reset('scroll.follow')
        list.config.reset('scroll.anchor')
        list.config.reset('scroll.lead')
        list.config.reset('scroll.resume')
        break
    }

    persist()
  }

  const setTemporaryOffset = (value: number) => {
    temporaryOffset.value = value
    core.updateTempOffset(value)
  }

  core.config.event.add('update', handleCore)
  renderer.config.event.add('update', handleRenderer)
  list.config.event.add('update', handleList)
  core.event.add('lyric-update', handleLyric)

  onScopeDispose(() => {
    core.config.event.remove('update', handleCore)
    renderer.config.event.remove('update', handleRenderer)
    list.config.event.remove('update', handleList)
    core.event.remove('lyric-update', handleLyric)
  })

  return {
    coreConfig,
    rendererConfig,
    listConfig,
    listDefaults,
    /**
     * Becomes false after a settings write fails.
     */
    storageAvailable,
    /**
     * Unsaved timing correction for the current lyric, in milliseconds.
     */
    temporaryOffset,
    /**
     * Restores defaults and clears the core's temporary offset or reapplies the list preset.
     */
    reset,
    setTemporaryOffset,
  }
}
