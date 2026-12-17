<script setup lang="ts">
import type { ListMode } from '@gondola-lyrics/player/lyric'
import type { useI18n } from '../../composables/useI18n'
import type { usePlayer } from '../../composables/usePlayer'
import type { useSettings } from '../../composables/useSettings'

import { NButton, NCollapse, NCollapseItem, NDivider, NForm, NFormItem, NInput, NInputNumber, NSelect, NSwitch } from 'naive-ui'
import { computed } from 'vue'

import ContentOrder from '../content-order.vue'

type ContentSlot = ListMode['config']['current']['content']['sort'][number]
type ListScrollLeadMode = ListMode['config']['current']['scroll']['lead']['mode']
type ListScrollLeadGateMode = ListMode['config']['current']['scroll']['lead']['gate']
type ListScrollDriverMode = ListMode['config']['current']['scroll']['animation']['driver']['mode']
type ListScrollSpringRetargetMode = ListMode['config']['current']['scroll']['animation']['driver']['spring']['retarget']
type ListScrollScheduleMode = ListMode['config']['current']['scroll']['animation']['schedule']['mode']
type ListScrollCascadeOrigin = ListMode['config']['current']['scroll']['animation']['schedule']['cascade']['origin']
type SpringAdaptiveNumberField = 'minGap' | 'maxGap' | 'minResponse' | 'maxResponse' | 'minDampingRatio' | 'maxDampingRatio'

const props = defineProps<{
  player: ReturnType<typeof usePlayer>
  settings: ReturnType<typeof useSettings>
  i18n: ReturnType<typeof useI18n>
}>()
const core = computed(() => props.settings.coreConfig.value)
const fade = computed(() => {
  return props.settings.rendererConfig.value.container.fade
})
const fadeEdges = [
  ['top', 'bottom'],
  ['left', 'right'],
] as const
const list = computed(() => props.settings.listConfig.value)
const lineInteraction = computed(() => {
  return list.value.interaction.line
})
const interactionBackground = computed(() => {
  return lineInteraction.value.background
})
const interactionBackgroundEnabled = computed(() => {
  return lineInteraction.value.enabled && interactionBackground.value.enabled
})
const interactionTransitionEnabled = computed(() => {
  return interactionBackgroundEnabled.value && interactionBackground.value.transition.enabled
})
const lineEvents = ['click', 'context'] as const
const backgroundOpacities = ['hoverOpacity', 'pressedOpacity'] as const
const unit = computed(() => list.value.content.unit)
const sort = computed(() => list.value.content.sort)
const annotationsEnabled = computed(() => list.value.content.annotation.enabled)
const annotations = computed(() => {
  return (['roman', 'translate'] as const).map((kind) => {
    const config = list.value.content.annotation[kind]
    return { kind, enabled: config.enabled, language: config.language }
  })
})
const background = computed(() => list.value.content.background)
const backgroundPhases = ['enter', 'exit'] as const
const interlude = computed(() => list.value.content.interlude)
const font = computed(() => list.value.content.style.font)
const wordEffects = ['mask', 'float', 'emphasis'] as const
const float = computed(() => list.value.content.word.float)
const listConfig = computed(() => props.player.list.config)
const contentConfig = computed(() => listConfig.value.scope('content'))
const interludeConfig = computed(() => contentConfig.value.scope('interlude'))
const scrollConfig = computed(() => listConfig.value.scope('scroll'))
const fadeConfig = computed(() => {
  return props.player.renderer.config.scope('container.fade')
})
const lineInteractionConfig = computed(() => {
  return listConfig.value.scope('interaction.line')
})
const interactionBackgroundConfig = computed(() => {
  return lineInteractionConfig.value.scope('background')
})

const units = computed(() => {
  return [
    { value: 'line', label: props.i18n.t('settings.unitLine') },
    { value: 'word', label: props.i18n.t('settings.unitWord') },
  ]
})

const drivers = computed(() => {
  return [
    { value: 'animation', label: props.i18n.t('settings.animation') },
    { value: 'timer', label: props.i18n.t('settings.timer') },
  ]
})

const scrollLead = computed(() => {
  return list.value.scroll.lead
})

const scrollLeadMode = computed<ListScrollLeadMode>(() => {
  const mode = scrollLead.value.mode
  return mode === 'fixed' || mode === 'auto' ? mode : 'none'
})

const scrollLeadGate = computed<ListScrollLeadGateMode>(() => {
  const gate = scrollLead.value.gate
  return gate === 'lock' || gate === 'motion' ? gate : 'none'
})

const scrollLeadModes = computed(() => {
  return (['none', 'fixed', 'auto'] as const).map((mode) => {
    return { value: mode, label: props.i18n.t(`settings.scrollLead.${mode}`) }
  })
})

const scrollLeadGates = computed(() => {
  return [
    { value: 'none', label: props.i18n.t('settings.scrollLead.gateNone') },
    { value: 'lock', label: props.i18n.t('settings.scrollLead.gateLock') },
    { value: 'motion', label: props.i18n.t('settings.scrollLead.gateMotion') },
  ]
})

const scrollLeadGateHint = computed(() => {
  if (scrollLeadGate.value === 'lock') {
    return props.i18n.t('settings.scrollLead.gateLockHint')
  }

  if (scrollLeadGate.value === 'motion') {
    return props.i18n.t('settings.scrollLead.gateMotionHint')
  }

  return props.i18n.t('settings.scrollLead.gateNoneHint')
})

const scrollAnimation = computed(() => {
  return list.value.scroll.animation
})

const scrollAnimationConfig = computed(() => {
  return scrollConfig.value.scope('animation')
})

const scrollDriverMode = computed<ListScrollDriverMode>(() => {
  return scrollAnimation.value.driver.mode === 'spring' ? 'spring' : 'transition'
})

const springAdaptive = computed(() => {
  return scrollAnimation.value.driver.spring.adaptive
})

const springRetarget = computed<ListScrollSpringRetargetMode>(() => {
  return scrollAnimation.value.driver.spring.retarget === 'batch' ? 'batch' : 'continuous'
})

const springRetargetModes = computed(() => {
  return [
    { value: 'continuous', label: props.i18n.t('settings.scrollAnimation.retargetContinuous') },
    { value: 'batch', label: props.i18n.t('settings.scrollAnimation.retargetBatch') },
  ]
})

const springCompress = computed(() => {
  return scrollAnimation.value.driver.spring.compress
})

const scrollDrivers = computed(() => {
  return (['transition', 'spring'] as const).map((mode) => {
    return { value: mode, label: props.i18n.t(`settings.scrollAnimation.${mode}`) }
  })
})

const scrollScheduleMode = computed<ListScrollScheduleMode>(() => {
  const mode = scrollAnimation.value.schedule.mode
  return mode === 'ripple' || mode === 'cascade' ? mode : 'uniform'
})

const scrollSchedule = computed(() => {
  return scrollAnimation.value.schedule[scrollScheduleMode.value]
})

const scrollStagger = computed(() => {
  const mode = scrollScheduleMode.value
  return mode === 'uniform' ? undefined : scrollAnimation.value.schedule[mode]
})

const scrollCascade = computed(() => {
  return scrollScheduleMode.value === 'cascade' ? scrollAnimation.value.schedule.cascade : undefined
})

const scrollCascadeOrigin = computed<ListScrollCascadeOrigin>(() => {
  return scrollAnimation.value.schedule.cascade.origin === 'viewport' ? 'viewport' : 'anchor'
})

const scrollCascadeOrigins = computed(() => {
  return [
    { value: 'anchor', label: props.i18n.t('settings.scrollAnimation.cascadeAnchor') },
    { value: 'viewport', label: props.i18n.t('settings.scrollAnimation.cascadeViewport') },
  ]
})

const scrollRangeDisabled = computed(() => {
  return !scrollAnimation.value.enabled || (scrollCascade.value !== undefined && !scrollCascade.value.bounded)
})

const scrollSchedules = computed(() => {
  return (['uniform', 'ripple', 'cascade'] as const).map((mode) => {
    return { value: mode, label: props.i18n.t(`settings.scrollAnimation.${mode}`) }
  })
})

const isFiniteNumber = (value: number | null): value is number => {
  return value !== null && Number.isFinite(value)
}

const updateDriver = (value: unknown) => {
  if (value === 'animation' || value === 'timer') {
    props.player.core.config.merge('driver', value)
  }
}

const updateBridge = (value: boolean) => {
  props.player.core.config.merge('bridgeActive', value)
}

const updateMergeWindow = (value: number | null) => {
  if (isFiniteNumber(value)) {
    props.player.core.config.merge('mergeWindow', value)
  }
}

const updateMergeLimit = (value: number | null) => {
  if (isFiniteNumber(value)) {
    props.player.core.config.merge('mergeLimit', value)
  }
}

const updateGlobalOffset = (value: number | null) => {
  if (isFiniteNumber(value)) {
    props.player.core.config.merge('offset.global', value)
  }
}

const updateMetadataOffset = (value: boolean) => {
  props.player.core.config.merge('offset.useMeta', value)
}

const updateResetTemporaryOffset = (value: boolean) => {
  props.player.core.config.merge('offset.resetTempOnLyricChange', value)
}

const updateTemporaryOffset = (value: number | null) => {
  if (isFiniteNumber(value)) {
    props.settings.setTemporaryOffset(value)
  }
}

const updateFade = (enabled: boolean) => {
  fadeConfig.value.merge('enabled', enabled)
}

const updateFadeEdge = (edge: (typeof fadeEdges)[number][number], value: number | null) => {
  if (isFiniteNumber(value)) {
    fadeConfig.value.merge(edge, value)
  }
}

const updateLineInteraction = (enabled: boolean) => {
  lineInteractionConfig.value.merge('enabled', enabled)
}

const updateLineEvent = (event: (typeof lineEvents)[number], enabled: boolean) => {
  lineInteractionConfig.value.merge(`${event}.enabled`, enabled)
}

const updateLineSelection = (enabled: boolean) => {
  lineInteractionConfig.value.merge('selection.enabled', enabled)
}

const updateInteractionBackground = (enabled: boolean) => {
  interactionBackgroundConfig.value.merge('enabled', enabled)
}

const updateInteractionColor = (value: string) => {
  interactionBackgroundConfig.value.merge('color', value)
}

const updateInteractionNumber = (field: 'radius' | (typeof backgroundOpacities)[number], value: number | null) => {
  if (isFiniteNumber(value)) {
    interactionBackgroundConfig.value.merge(field, value)
  }
}

const updateInteractionTransition = (enabled: boolean) => {
  interactionBackgroundConfig.value.merge('transition.enabled', enabled)
}

const updateInteractionDuration = (value: number | null) => {
  if (isFiniteNumber(value)) {
    interactionBackgroundConfig.value.merge('transition.duration', value)
  }
}

const updateInteractionEasing = (value: string) => {
  interactionBackgroundConfig.value.merge('transition.easing', value)
}

const updateFontSize = (value: number | null) => {
  if (isFiniteNumber(value)) {
    contentConfig.value.merge('style.font.size', value)
  }
}

const updateFontWeight = (value: number | null) => {
  if (isFiniteNumber(value)) {
    contentConfig.value.merge('style.font.weight', value)
  }
}

const updateFontFamily = (value: string) => {
  contentConfig.value.merge('style.font.family', value)
}

const updateUnit = (value: unknown) => {
  if (value === 'line' || value === 'word') {
    contentConfig.value.merge('unit', value)
  }
}

const updateSort = (order: ContentSlot[]) => {
  contentConfig.value.merge('sort', order)
}

const updateAnnotations = (enabled: boolean) => {
  contentConfig.value.merge('annotation.enabled', enabled)
}

const updateAnnotationEnabled = (kind: 'roman' | 'translate', enabled: boolean) => {
  contentConfig.value.merge(`annotation.${kind}.enabled`, enabled)
}

const updateAnnotationLanguage = (kind: 'roman' | 'translate', language: string) => {
  contentConfig.value.merge(`annotation.${kind}.language`, language)
}

const updateBackgroundCollapse = (enabled: boolean) => {
  contentConfig.value.merge('background.collapse.enabled', enabled)
}

const updateBackgroundTransition = (enabled: boolean) => {
  contentConfig.value.merge('background.collapse.transition.enabled', enabled)
}

const updateBackgroundDuration = (phase: 'enter' | 'exit', value: number | null) => {
  if (isFiniteNumber(value)) {
    contentConfig.value.merge(`background.collapse.transition.${phase}.duration`, value)
  }
}

const updateBackgroundEasing = (phase: 'enter' | 'exit', value: string) => {
  contentConfig.value.merge(`background.collapse.transition.${phase}.easing`, value)
}

const updateInterludeCollapse = (enabled: boolean) => {
  interludeConfig.value.merge('collapse', enabled)
}

const updateInterludeDotNumber = (field: 'count' | 'size' | 'gap', value: number | null) => {
  if (isFiniteNumber(value)) {
    interludeConfig.value.merge(`dot.${field}`, value)
  }
}

const updateInterludeDotColor = (value: string) => {
  interludeConfig.value.merge('dot.color', value.trim() || 'currentColor')
}

const updateInterludeDotOpacity = (field: 'idle' | 'active', value: number | null) => {
  if (isFiniteNumber(value)) {
    interludeConfig.value.merge(`dot.opacity.${field}`, value)
  }
}

const updateInterludeAnimation = (enabled: boolean) => {
  interludeConfig.value.merge('animation.enabled', enabled)
}

const updateInterludeDelay = (value: number | null) => {
  if (isFiniteNumber(value)) {
    interludeConfig.value.merge('animation.delay', value)
  }
}

const updateInterludeEnterNumber = (field: 'duration' | 'step' | 'hold', value: number | null) => {
  if (isFiniteNumber(value)) {
    interludeConfig.value.merge(`animation.enter.${field}`, value)
  }
}

const updateInterludePulse = (enabled: boolean) => {
  interludeConfig.value.merge('animation.pulse.enabled', enabled)
}

const updateInterludePulseNumber = (field: 'scale' | 'period' | 'spread', value: number | null) => {
  if (isFiniteNumber(value)) {
    interludeConfig.value.merge(`animation.pulse.${field}`, value)
  }
}

const updateInterludeExit = (enabled: boolean) => {
  interludeConfig.value.merge('animation.exit.enabled', enabled)
}

const updateInterludeExitNumber = (field: 'lead' | 'swell' | 'shrink' | 'fade' | 'scale', value: number | null) => {
  if (isFiniteNumber(value)) {
    interludeConfig.value.merge(`animation.exit.${field}`, value)
  }
}

const updateWordEffect = (effect: (typeof wordEffects)[number], enabled: boolean) => {
  contentConfig.value.merge(`word.${effect}.enabled`, enabled)
}

const updateFloatOffset = (field: 'from' | 'to', value: number | null) => {
  if (isFiniteNumber(value)) {
    contentConfig.value.merge(`word.float.${field}`, value)
  }
}

const updateGap = (value: number | null) => {
  if (isFiniteNumber(value)) {
    listConfig.value.merge('layout.gap', value)
  }
}

const updateDuet = (enabled: boolean) => {
  listConfig.value.merge('layout.duet.enabled', enabled)
}

const updateDuetInference = (enabled: boolean) => {
  listConfig.value.merge('layout.duet.inferFromAgents', enabled)
}

const updateDuetInset = (value: number | null) => {
  if (isFiniteNumber(value)) {
    listConfig.value.merge('layout.duet.inset', value)
  }
}

const updateFollow = (value: boolean) => {
  scrollConfig.value.merge('follow', value)
}

const updateAnchor = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollConfig.value.merge('anchor', value)
  }
}

const updateScrollLeadMode = (value: unknown) => {
  if (value === 'none' || value === 'fixed' || value === 'auto') {
    scrollConfig.value.merge('lead.mode', value)
  }
}

const updateScrollLeadNumber = (field: 'time' | 'backoff', value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollConfig.value.merge(`lead.${field}`, value)
  }
}

const updateScrollLeadGate = (value: unknown) => {
  if (value === 'none' || value === 'lock' || value === 'motion') {
    scrollConfig.value.merge('lead.gate', value)
  }
}

const updateAutoResume = (value: boolean) => {
  scrollConfig.value.merge('resume.enabled', value)
}

const updateResumeDelay = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollConfig.value.merge('resume.delay', value)
  }
}

const updateScrollAnimation = (enabled: boolean) => {
  scrollAnimationConfig.value.merge('enabled', enabled)
}

const updateScrollDriver = (value: unknown) => {
  if (value === 'transition' || value === 'spring') {
    scrollAnimationConfig.value.merge('driver.mode', value)
  }
}

const updateScrollDuration = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge('driver.transition.duration', value)
  }
}

const updateScrollEasing = (value: string) => {
  scrollAnimationConfig.value.merge('driver.transition.easing', value)
}

const updateScrollSpringResponse = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge('driver.spring.response', value)
  }
}

const updateScrollSpringDampingRatio = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge('driver.spring.dampingRatio', value)
  }
}

const updateScrollSpringAdaptive = (enabled: boolean) => {
  scrollAnimationConfig.value.merge('driver.spring.adaptive.enabled', enabled)
}

const updateScrollSpringAdaptiveNumber = (field: SpringAdaptiveNumberField, value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge(`driver.spring.adaptive.${field}`, value)
  }
}

const updateScrollSpringRetarget = (value: unknown) => {
  if (value === 'continuous' || value === 'batch') {
    scrollAnimationConfig.value.merge('driver.spring.retarget', value)
  }
}

const updateScrollSpringCompress = (enabled: boolean) => {
  scrollAnimationConfig.value.merge('driver.spring.compress.enabled', enabled)
}

const updateScrollSpringCompressMinDuration = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge('driver.spring.compress.minDuration', value)
  }
}

const updateScrollSpringCompressCancelStagger = (enabled: boolean) => {
  scrollAnimationConfig.value.merge('driver.spring.compress.cancelStagger', enabled)
}

const updateScrollSchedule = (value: unknown) => {
  if (value === 'uniform' || value === 'ripple' || value === 'cascade') {
    scrollAnimationConfig.value.merge('schedule.mode', value)
  }
}

const updateScrollDelay = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge(`schedule.${scrollScheduleMode.value}.delay`, value)
  }
}

const updateScrollStagger = (field: 'range' | 'step', value: number | null) => {
  const mode = scrollScheduleMode.value
  if (mode !== 'uniform' && isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge(`schedule.${mode}.${field}`, value)
  }
}

const updateScrollCascadeOrigin = (value: unknown) => {
  if (value === 'anchor' || value === 'viewport') {
    scrollAnimationConfig.value.merge('schedule.cascade.origin', value)
  }
}

const updateScrollCascadeBounded = (bounded: boolean) => {
  scrollAnimationConfig.value.merge('schedule.cascade.bounded', bounded)
}
</script>

<template>
  <NCollapse :default-expanded-names="['core', 'renderer', 'interaction', 'fade']">
    <NCollapseItem name="core" :title="i18n.t('settings.core')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.driver')">
          <NSelect :value="core.driver" :options="drivers" @update:value="updateDriver" />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.bridge')">
          <NSwitch :value="core.bridgeActive" @update:value="updateBridge" />
        </NFormItem>
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.mergeWindow')">
            <NInputNumber :value="core.mergeWindow" :min="0" :step="50" @update:value="updateMergeWindow" />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.mergeLimit')">
            <NInputNumber :value="core.mergeLimit" :min="0" :precision="0" @update:value="updateMergeLimit" />
          </NFormItem>
        </div>
        <NFormItem :label="i18n.t('settings.offset')">
          <div class="full-width">
            <NInputNumber :value="core.offset.global" :step="50" :precision="0" @update:value="updateGlobalOffset" />
            <div class="field-hint">{{ i18n.t('settings.offsetHint') }}</div>
          </div>
        </NFormItem>
        <NFormItem :label="i18n.t('settings.meta')">
          <NSwitch :value="core.offset.useMeta" @update:value="updateMetadataOffset" />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.resetTemp')">
          <NSwitch :value="core.offset.resetTempOnLyricChange" @update:value="updateResetTemporaryOffset" />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.temp')">
          <NInputNumber :value="settings.temporaryOffset.value" :step="50" :precision="0" @update:value="updateTemporaryOffset" />
        </NFormItem>
        <NButton size="small" secondary @click="settings.reset('core')">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>
    <NCollapseItem name="interaction" :title="i18n.t('settings.interaction.title')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.interaction.enabled')">
          <NSwitch :value="lineInteraction.enabled" :aria-label="i18n.t('settings.interaction.enabled')" @update:value="updateLineInteraction" />
        </NFormItem>
        <div class="field-pair">
          <NFormItem v-for="event in lineEvents" :key="event" :label="i18n.t(`settings.interaction.${event}`)">
            <NSwitch
              :value="lineInteraction[event].enabled"
              :disabled="!lineInteraction.enabled"
              :aria-label="i18n.t(`settings.interaction.${event}`)"
              @update:value="updateLineEvent(event, $event)"
            />
          </NFormItem>
        </div>
        <NFormItem :label="i18n.t('settings.interaction.selection')">
          <NSwitch
            :value="lineInteraction.selection.enabled"
            :disabled="!lineInteraction.enabled"
            :aria-label="i18n.t('settings.interaction.selection')"
            @update:value="updateLineSelection"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.interaction.background')">
          <NSwitch
            :value="interactionBackground.enabled"
            :disabled="!lineInteraction.enabled"
            :aria-label="i18n.t('settings.interaction.background')"
            @update:value="updateInteractionBackground"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.interaction.color')">
          <div class="full-width">
            <NInput
              :value="interactionBackground.color"
              :disabled="!interactionBackgroundEnabled"
              :aria-label="i18n.t('settings.interaction.color')"
              placeholder="currentColor"
              @update:value="updateInteractionColor"
            />
            <div class="field-hint">{{ i18n.t('settings.interaction.colorHint') }}</div>
          </div>
        </NFormItem>
        <NFormItem :label="i18n.t('settings.interaction.radius')">
          <NInputNumber
            :value="interactionBackground.radius"
            :disabled="!interactionBackgroundEnabled"
            :min="0"
            :aria-label="i18n.t('settings.interaction.radius')"
            @update:value="updateInteractionNumber('radius', $event)"
          />
        </NFormItem>
        <div class="field-pair">
          <NFormItem v-for="field in backgroundOpacities" :key="field" :label="i18n.t(`settings.interaction.${field}`)">
            <NInputNumber
              :value="interactionBackground[field]"
              :disabled="!interactionBackgroundEnabled"
              :min="0"
              :max="1"
              :step="0.01"
              :aria-label="i18n.t(`settings.interaction.${field}`)"
              @update:value="updateInteractionNumber(field, $event)"
            />
          </NFormItem>
        </div>
        <NFormItem :label="i18n.t('settings.interaction.transition')">
          <NSwitch
            :value="interactionBackground.transition.enabled"
            :disabled="!interactionBackgroundEnabled"
            :aria-label="i18n.t('settings.interaction.transition')"
            @update:value="updateInteractionTransition"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.interaction.duration')">
          <NInputNumber
            :value="interactionBackground.transition.duration"
            :disabled="!interactionTransitionEnabled"
            :min="0"
            :step="20"
            :precision="0"
            :aria-label="i18n.t('settings.interaction.duration')"
            @update:value="updateInteractionDuration"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.interaction.easing')">
          <NInput
            :value="interactionBackground.transition.easing"
            :disabled="!interactionTransitionEnabled"
            :aria-label="i18n.t('settings.interaction.easing')"
            @update:value="updateInteractionEasing"
          />
        </NFormItem>
        <NButton size="small" secondary @click="lineInteractionConfig.reset()">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>
    <NCollapseItem name="fade" :title="i18n.t('settings.fade.title')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.fade.enabled')">
          <NSwitch :value="fade.enabled" :aria-label="i18n.t('settings.fade.enabled')" @update:value="updateFade" />
        </NFormItem>
        <div v-for="edges in fadeEdges" :key="edges[0]" class="field-pair">
          <NFormItem v-for="edge in edges" :key="edge" :label="i18n.t(`settings.fade.${edge}`)">
            <NInputNumber
              :value="fade[edge]"
              :min="0"
              :max="50"
              :disabled="!fade.enabled"
              :aria-label="i18n.t(`settings.fade.${edge}`)"
              @update:value="updateFadeEdge(edge, $event)"
            />
          </NFormItem>
        </div>
        <div class="field-hint reset-hint">{{ i18n.t('settings.fade.hint') }}</div>
        <NButton size="small" secondary @click="fadeConfig.reset()">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>
    <NCollapseItem name="interlude" :title="i18n.t('settings.interlude.title')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.interlude.collapse')">
          <div class="full-width">
            <NSwitch :value="interlude.collapse" :aria-label="i18n.t('settings.interlude.collapse')" @update:value="updateInterludeCollapse" />
            <div class="field-hint">{{ i18n.t('settings.interlude.collapseHint') }}</div>
          </div>
        </NFormItem>
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.interlude.count')">
            <NInputNumber
              :value="interlude.dot.count"
              :min="1"
              :max="8"
              :step="1"
              :precision="0"
              :aria-label="i18n.t('settings.interlude.count')"
              @update:value="updateInterludeDotNumber('count', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.interlude.size')">
            <NInputNumber
              :value="interlude.dot.size"
              :min="1"
              :max="64"
              :step="1"
              :precision="0"
              :aria-label="i18n.t('settings.interlude.size')"
              @update:value="updateInterludeDotNumber('size', $event)"
            />
          </NFormItem>
        </div>
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.interlude.gap')">
            <NInputNumber
              :value="interlude.dot.gap"
              :min="0"
              :max="64"
              :step="1"
              :precision="0"
              :aria-label="i18n.t('settings.interlude.gap')"
              @update:value="updateInterludeDotNumber('gap', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.interlude.color')">
            <NInput
              :value="interlude.dot.color"
              placeholder="currentColor"
              :aria-label="i18n.t('settings.interlude.color')"
              @update:value="updateInterludeDotColor"
            />
          </NFormItem>
        </div>
        <div class="field-hint">{{ i18n.t('settings.interlude.colorHint') }}</div>
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.interlude.opacityIdle')">
            <NInputNumber
              :value="interlude.dot.opacity.idle"
              :min="0"
              :max="1"
              :step="0.05"
              :aria-label="i18n.t('settings.interlude.opacityIdle')"
              @update:value="updateInterludeDotOpacity('idle', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.interlude.opacityActive')">
            <NInputNumber
              :value="interlude.dot.opacity.active"
              :min="0"
              :max="1"
              :step="0.05"
              :aria-label="i18n.t('settings.interlude.opacityActive')"
              @update:value="updateInterludeDotOpacity('active', $event)"
            />
          </NFormItem>
        </div>
        <NFormItem :label="i18n.t('settings.interlude.animation')">
          <div class="full-width">
            <NSwitch
              :value="interlude.animation.enabled"
              :aria-label="i18n.t('settings.interlude.animation')"
              @update:value="updateInterludeAnimation"
            />
            <div class="field-hint">{{ i18n.t('settings.interlude.animationHint') }}</div>
          </div>
        </NFormItem>
        <template v-if="interlude.animation.enabled">
          <div class="field-pair">
            <NFormItem :label="i18n.t('settings.interlude.delay')">
              <NInputNumber
                :value="interlude.animation.delay"
                :min="0"
                :step="50"
                :precision="0"
                :aria-label="i18n.t('settings.interlude.delay')"
                @update:value="updateInterludeDelay"
              />
            </NFormItem>
            <NFormItem :label="i18n.t('settings.interlude.enterHold')">
              <NInputNumber
                :value="interlude.animation.enter.hold"
                :min="0"
                :step="50"
                :precision="0"
                :aria-label="i18n.t('settings.interlude.enterHold')"
                @update:value="updateInterludeEnterNumber('hold', $event)"
              />
            </NFormItem>
          </div>
          <div class="field-pair">
            <NFormItem :label="i18n.t('settings.interlude.enterDuration')">
              <NInputNumber
                :value="interlude.animation.enter.duration"
                :min="0"
                :step="50"
                :precision="0"
                :aria-label="i18n.t('settings.interlude.enterDuration')"
                @update:value="updateInterludeEnterNumber('duration', $event)"
              />
            </NFormItem>
            <NFormItem :label="i18n.t('settings.interlude.enterStep')">
              <NInputNumber
                :value="interlude.animation.enter.step"
                :min="0"
                :step="10"
                :precision="0"
                :aria-label="i18n.t('settings.interlude.enterStep')"
                @update:value="updateInterludeEnterNumber('step', $event)"
              />
            </NFormItem>
          </div>
          <NFormItem :label="i18n.t('settings.interlude.pulse')">
            <NSwitch
              :value="interlude.animation.pulse.enabled"
              :aria-label="i18n.t('settings.interlude.pulse')"
              @update:value="updateInterludePulse"
            />
          </NFormItem>
          <template v-if="interlude.animation.pulse.enabled">
            <div class="field-pair">
              <NFormItem :label="i18n.t('settings.interlude.pulseScale')">
                <NInputNumber
                  :value="interlude.animation.pulse.scale"
                  :min="0"
                  :max="3"
                  :step="0.05"
                  :aria-label="i18n.t('settings.interlude.pulseScale')"
                  @update:value="updateInterludePulseNumber('scale', $event)"
                />
              </NFormItem>
              <NFormItem :label="i18n.t('settings.interlude.pulsePeriod')">
                <NInputNumber
                  :value="interlude.animation.pulse.period"
                  :min="100"
                  :step="250"
                  :precision="0"
                  :aria-label="i18n.t('settings.interlude.pulsePeriod')"
                  @update:value="updateInterludePulseNumber('period', $event)"
                />
              </NFormItem>
            </div>
            <NFormItem :label="i18n.t('settings.interlude.pulseSpread')">
              <div class="full-width">
                <NInputNumber
                  :value="interlude.animation.pulse.spread"
                  :min="0"
                  :max="5"
                  :step="0.1"
                  :aria-label="i18n.t('settings.interlude.pulseSpread')"
                  @update:value="updateInterludePulseNumber('spread', $event)"
                />
                <div class="field-hint">{{ i18n.t('settings.interlude.pulseSpreadHint') }}</div>
              </div>
            </NFormItem>
          </template>
          <NFormItem :label="i18n.t('settings.interlude.exit')">
            <NSwitch :value="interlude.animation.exit.enabled" :aria-label="i18n.t('settings.interlude.exit')" @update:value="updateInterludeExit" />
          </NFormItem>
          <template v-if="interlude.animation.exit.enabled">
            <div class="field-pair">
              <NFormItem :label="i18n.t('settings.interlude.exitLead')">
                <NInputNumber
                  :value="interlude.animation.exit.lead"
                  :min="0"
                  :step="50"
                  :precision="0"
                  :aria-label="i18n.t('settings.interlude.exitLead')"
                  @update:value="updateInterludeExitNumber('lead', $event)"
                />
              </NFormItem>
              <NFormItem :label="i18n.t('settings.interlude.exitSwell')">
                <NInputNumber
                  :value="interlude.animation.exit.swell"
                  :min="0"
                  :step="50"
                  :precision="0"
                  :aria-label="i18n.t('settings.interlude.exitSwell')"
                  @update:value="updateInterludeExitNumber('swell', $event)"
                />
              </NFormItem>
            </div>
            <div class="field-pair">
              <NFormItem :label="i18n.t('settings.interlude.exitShrink')">
                <NInputNumber
                  :value="interlude.animation.exit.shrink"
                  :min="0"
                  :step="50"
                  :precision="0"
                  :aria-label="i18n.t('settings.interlude.exitShrink')"
                  @update:value="updateInterludeExitNumber('shrink', $event)"
                />
              </NFormItem>
              <NFormItem :label="i18n.t('settings.interlude.exitFade')">
                <NInputNumber
                  :value="interlude.animation.exit.fade"
                  :min="0"
                  :step="50"
                  :precision="0"
                  :aria-label="i18n.t('settings.interlude.exitFade')"
                  @update:value="updateInterludeExitNumber('fade', $event)"
                />
              </NFormItem>
            </div>
            <NFormItem :label="i18n.t('settings.interlude.exitScale')">
              <NInputNumber
                :value="interlude.animation.exit.scale"
                :min="0"
                :max="3"
                :step="0.05"
                :aria-label="i18n.t('settings.interlude.exitScale')"
                @update:value="updateInterludeExitNumber('scale', $event)"
              />
            </NFormItem>
          </template>
        </template>
        <NButton size="small" secondary @click="interludeConfig.reset()">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>
    <NCollapseItem name="renderer" :title="i18n.t('settings.renderer')">
      <NForm label-placement="top" size="small">
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.fontSize')">
            <NInputNumber :value="font.size" :min="1" :max="160" @update:value="updateFontSize" />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.fontWeight')">
            <NInputNumber :value="font.weight" :min="1" :max="1000" :step="100" @update:value="updateFontWeight" />
          </NFormItem>
        </div>
        <NFormItem :label="i18n.t('settings.fontFamily')">
          <NInput :value="font.family" :placeholder="i18n.t('settings.fontFamilyHint')" @update:value="updateFontFamily" />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.unit')">
          <NSelect :value="unit" :options="units" :aria-label="i18n.t('settings.unit')" @update:value="updateUnit" />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.annotation.enabled')">
          <NSwitch :value="annotationsEnabled" :aria-label="i18n.t('settings.annotation.enabled')" @update:value="updateAnnotations" />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.annotation.sort')">
          <ContentOrder :value="sort" :i18n="i18n" @update:value="updateSort" />
        </NFormItem>
        <template v-for="annotation in annotations" :key="annotation.kind">
          <NFormItem :label="i18n.t(`settings.annotation.${annotation.kind}`)">
            <NSwitch
              :value="annotation.enabled"
              :disabled="!annotationsEnabled"
              :aria-label="i18n.t(`settings.annotation.${annotation.kind}`)"
              @update:value="updateAnnotationEnabled(annotation.kind, $event)"
            />
          </NFormItem>
          <NFormItem v-if="annotationsEnabled && annotation.enabled" :label="i18n.t(`settings.annotation.${annotation.kind}Language`)">
            <NInput
              :value="annotation.language"
              :placeholder="i18n.t('settings.annotation.languageHint')"
              :aria-label="i18n.t(`settings.annotation.${annotation.kind}Language`)"
              @update:value="updateAnnotationLanguage(annotation.kind, $event)"
            />
          </NFormItem>
        </template>
        <NFormItem :label="i18n.t('settings.background.collapse')">
          <NSwitch
            :value="background.collapse.enabled"
            :aria-label="i18n.t('settings.background.collapse')"
            @update:value="updateBackgroundCollapse"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.background.transition')">
          <NSwitch
            :value="background.collapse.transition.enabled"
            :disabled="!background.collapse.enabled"
            :aria-label="i18n.t('settings.background.transition')"
            @update:value="updateBackgroundTransition"
          />
        </NFormItem>
        <template v-if="background.collapse.enabled && background.collapse.transition.enabled">
          <div class="field-pair">
            <NFormItem v-for="phase in backgroundPhases" :key="phase" :label="i18n.t(`settings.background.${phase}Duration`)">
              <NInputNumber
                :value="background.collapse.transition[phase].duration"
                :min="0"
                :step="50"
                :precision="0"
                :aria-label="i18n.t(`settings.background.${phase}Duration`)"
                @update:value="updateBackgroundDuration(phase, $event)"
              />
            </NFormItem>
          </div>
          <NFormItem v-for="phase in backgroundPhases" :key="phase" :label="i18n.t(`settings.background.${phase}Easing`)">
            <NInput
              :value="background.collapse.transition[phase].easing"
              :aria-label="i18n.t(`settings.background.${phase}Easing`)"
              @update:value="updateBackgroundEasing(phase, $event)"
            />
          </NFormItem>
        </template>
        <template v-if="unit === 'word'">
          <NFormItem v-for="effect in wordEffects" :key="effect" :label="i18n.t(`settings.word.${effect}`)">
            <NSwitch
              :value="list.content.word[effect].enabled"
              :aria-label="i18n.t(`settings.word.${effect}`)"
              @update:value="updateWordEffect(effect, $event)"
            />
          </NFormItem>
          <div v-if="float.enabled" class="field-pair">
            <NFormItem :label="i18n.t('settings.word.floatFrom')">
              <NInputNumber :value="float.from" :aria-label="i18n.t('settings.word.floatFrom')" @update:value="updateFloatOffset('from', $event)" />
            </NFormItem>
            <NFormItem :label="i18n.t('settings.word.floatTo')">
              <NInputNumber :value="float.to" :aria-label="i18n.t('settings.word.floatTo')" @update:value="updateFloatOffset('to', $event)" />
            </NFormItem>
          </div>
        </template>
        <NFormItem :label="i18n.t('settings.gap')">
          <NInputNumber :value="list.layout.gap" :min="0" :max="300" @update:value="updateGap" />
        </NFormItem>
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.duet.enabled')">
            <NSwitch :value="list.layout.duet.enabled" :aria-label="i18n.t('settings.duet.enabled')" @update:value="updateDuet" />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.duet.inferFromAgents')">
            <NSwitch
              :value="list.layout.duet.inferFromAgents"
              :disabled="!list.layout.duet.enabled"
              :aria-label="i18n.t('settings.duet.inferFromAgents')"
              @update:value="updateDuetInference"
            />
          </NFormItem>
        </div>
        <NFormItem :label="i18n.t('settings.duet.inset')">
          <NInputNumber
            :value="list.layout.duet.inset"
            :min="0"
            :max="50"
            :disabled="!list.layout.duet.enabled"
            :aria-label="i18n.t('settings.duet.inset')"
            @update:value="updateDuetInset"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.follow')">
          <NSwitch :value="list.scroll.follow" @update:value="updateFollow" />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.anchor')">
          <NInputNumber :value="list.scroll.anchor" :min="0" :max="100" @update:value="updateAnchor" />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.scrollLead.mode')">
          <div class="full-width">
            <NSelect
              :value="scrollLeadMode"
              :options="scrollLeadModes"
              :disabled="!list.scroll.follow"
              :aria-label="i18n.t('settings.scrollLead.mode')"
              @update:value="updateScrollLeadMode"
            />
            <div class="field-hint">{{ i18n.t(`settings.scrollLead.${scrollLeadMode}Hint`) }}</div>
          </div>
        </NFormItem>
        <template v-if="scrollLeadMode !== 'none'">
          <div v-if="scrollLeadMode === 'fixed'" class="field-pair">
            <NFormItem :label="i18n.t('settings.scrollLead.time')">
              <NInputNumber
                :value="scrollLead.time"
                :disabled="!list.scroll.follow"
                :min="0"
                :step="50"
                :precision="0"
                :aria-label="i18n.t('settings.scrollLead.time')"
                @update:value="updateScrollLeadNumber('time', $event)"
              />
            </NFormItem>
            <NFormItem :label="i18n.t('settings.scrollLead.backoff')">
              <NInputNumber
                :value="scrollLead.backoff"
                :disabled="!list.scroll.follow"
                :min="0"
                :step="50"
                :precision="0"
                :aria-label="i18n.t('settings.scrollLead.backoff')"
                @update:value="updateScrollLeadNumber('backoff', $event)"
              />
            </NFormItem>
          </div>
          <NFormItem v-else :label="i18n.t('settings.scrollLead.backoff')">
            <NInputNumber
              :value="scrollLead.backoff"
              :disabled="!list.scroll.follow"
              :min="0"
              :step="50"
              :precision="0"
              :aria-label="i18n.t('settings.scrollLead.backoff')"
              @update:value="updateScrollLeadNumber('backoff', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.scrollLead.gate')">
            <div class="full-width">
              <NSelect
                :value="scrollLeadGate"
                :options="scrollLeadGates"
                :disabled="!list.scroll.follow"
                :aria-label="i18n.t('settings.scrollLead.gate')"
                @update:value="updateScrollLeadGate"
              />
              <div class="field-hint">{{ scrollLeadGateHint }}</div>
            </div>
          </NFormItem>
        </template>
        <NFormItem :label="i18n.t('settings.autoResume')">
          <NSwitch :value="list.scroll.resume.enabled" @update:value="updateAutoResume" />
        </NFormItem>
        <NFormItem v-if="list.scroll.resume.enabled" :label="i18n.t('settings.resumeDelay')">
          <NInputNumber :value="list.scroll.resume.delay" :min="0" :step="250" @update:value="updateResumeDelay" />
        </NFormItem>
        <div class="field-hint reset-hint">{{ i18n.t('settings.resumeHint') }}</div>

        <NDivider title-placement="left">{{ i18n.t('settings.scrollAnimation.title') }}</NDivider>

        <NFormItem :label="i18n.t('settings.scrollAnimation.enabled')">
          <NSwitch :value="scrollAnimation.enabled" :aria-label="i18n.t('settings.scrollAnimation.enabled')" @update:value="updateScrollAnimation" />
        </NFormItem>

        <NFormItem :label="i18n.t('settings.scrollAnimation.driver')">
          <div class="full-width">
            <NSelect
              :value="scrollDriverMode"
              :options="scrollDrivers"
              :disabled="!scrollAnimation.enabled"
              :aria-label="i18n.t('settings.scrollAnimation.driver')"
              @update:value="updateScrollDriver"
            />
            <div class="field-hint">{{ i18n.t(`settings.scrollAnimation.${scrollDriverMode}Hint`) }}</div>
          </div>
        </NFormItem>

        <div :key="scrollDriverMode">
          <template v-if="scrollDriverMode === 'transition'">
            <NFormItem :label="i18n.t('settings.scrollAnimation.duration')">
              <div class="full-width">
                <NInputNumber
                  :value="scrollAnimation.driver.transition.duration"
                  :disabled="!scrollAnimation.enabled"
                  :min="0"
                  :step="50"
                  :precision="0"
                  :aria-label="i18n.t('settings.scrollAnimation.duration')"
                  @update:value="updateScrollDuration"
                />
                <div class="field-hint">{{ i18n.t('settings.scrollAnimation.durationHint') }}</div>
              </div>
            </NFormItem>

            <NFormItem :label="i18n.t('settings.scrollAnimation.easing')">
              <NInput
                :value="scrollAnimation.driver.transition.easing"
                :disabled="!scrollAnimation.enabled"
                :aria-label="i18n.t('settings.scrollAnimation.easing')"
                placeholder="ease"
                @update:value="updateScrollEasing"
              />
            </NFormItem>
          </template>

          <template v-else>
            <div class="field-pair">
              <NFormItem :label="i18n.t('settings.scrollAnimation.response')">
                <NInputNumber
                  :value="scrollAnimation.driver.spring.response"
                  :disabled="!scrollAnimation.enabled"
                  :min="10"
                  :step="50"
                  :precision="0"
                  :aria-label="i18n.t('settings.scrollAnimation.response')"
                  @update:value="updateScrollSpringResponse"
                />
              </NFormItem>
              <NFormItem :label="i18n.t('settings.scrollAnimation.dampingRatio')">
                <NInputNumber
                  :value="scrollAnimation.driver.spring.dampingRatio"
                  :disabled="!scrollAnimation.enabled"
                  :min="0.1"
                  :step="0.05"
                  :aria-label="i18n.t('settings.scrollAnimation.dampingRatio')"
                  @update:value="updateScrollSpringDampingRatio"
                />
              </NFormItem>
            </div>
            <div class="field-hint reset-hint">{{ i18n.t('settings.scrollAnimation.springParamsHint') }}</div>
            <NFormItem :label="i18n.t('settings.scrollAnimation.adaptive')">
              <NSwitch
                :value="springAdaptive.enabled"
                :disabled="!scrollAnimation.enabled"
                :aria-label="i18n.t('settings.scrollAnimation.adaptive')"
                @update:value="updateScrollSpringAdaptive"
              />
            </NFormItem>
            <template v-if="springAdaptive.enabled">
              <div class="field-pair">
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMinGap')">
                  <NInputNumber
                    :value="springAdaptive.minGap"
                    :disabled="!scrollAnimation.enabled"
                    :min="0"
                    :step="50"
                    :precision="0"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMinGap')"
                    @update:value="updateScrollSpringAdaptiveNumber('minGap', $event)"
                  />
                </NFormItem>
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMaxGap')">
                  <NInputNumber
                    :value="springAdaptive.maxGap"
                    :disabled="!scrollAnimation.enabled"
                    :min="0"
                    :step="50"
                    :precision="0"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMaxGap')"
                    @update:value="updateScrollSpringAdaptiveNumber('maxGap', $event)"
                  />
                </NFormItem>
              </div>
              <div class="field-pair">
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMinResponse')">
                  <NInputNumber
                    :value="springAdaptive.minResponse"
                    :disabled="!scrollAnimation.enabled"
                    :min="10"
                    :step="20"
                    :precision="0"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMinResponse')"
                    @update:value="updateScrollSpringAdaptiveNumber('minResponse', $event)"
                  />
                </NFormItem>
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMaxResponse')">
                  <NInputNumber
                    :value="springAdaptive.maxResponse"
                    :disabled="!scrollAnimation.enabled"
                    :min="10"
                    :step="20"
                    :precision="0"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMaxResponse')"
                    @update:value="updateScrollSpringAdaptiveNumber('maxResponse', $event)"
                  />
                </NFormItem>
              </div>
              <div class="field-pair">
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMinDampingRatio')">
                  <NInputNumber
                    :value="springAdaptive.minDampingRatio"
                    :disabled="!scrollAnimation.enabled"
                    :min="0.1"
                    :step="0.02"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMinDampingRatio')"
                    @update:value="updateScrollSpringAdaptiveNumber('minDampingRatio', $event)"
                  />
                </NFormItem>
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMaxDampingRatio')">
                  <NInputNumber
                    :value="springAdaptive.maxDampingRatio"
                    :disabled="!scrollAnimation.enabled"
                    :min="0.1"
                    :step="0.02"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMaxDampingRatio')"
                    @update:value="updateScrollSpringAdaptiveNumber('maxDampingRatio', $event)"
                  />
                </NFormItem>
              </div>
              <div class="field-hint reset-hint">{{ i18n.t('settings.scrollAnimation.adaptiveHint') }}</div>
            </template>
            <NFormItem :label="i18n.t('settings.scrollAnimation.retarget')">
              <div class="full-width">
                <NSelect
                  :value="springRetarget"
                  :options="springRetargetModes"
                  :disabled="!scrollAnimation.enabled"
                  :aria-label="i18n.t('settings.scrollAnimation.retarget')"
                  @update:value="updateScrollSpringRetarget"
                />
                <div class="field-hint">
                  {{
                    i18n.t(
                      springRetarget === 'batch' ? 'settings.scrollAnimation.retargetBatchHint' : 'settings.scrollAnimation.retargetContinuousHint',
                    )
                  }}
                </div>
              </div>
            </NFormItem>
            <NFormItem :label="i18n.t('settings.scrollAnimation.compress')">
              <NSwitch
                :value="springCompress.enabled"
                :disabled="!scrollAnimation.enabled"
                :aria-label="i18n.t('settings.scrollAnimation.compress')"
                @update:value="updateScrollSpringCompress"
              />
            </NFormItem>
            <template v-if="springCompress.enabled">
              <div class="field-pair">
                <NFormItem :label="i18n.t('settings.scrollAnimation.compressMinDuration')">
                  <NInputNumber
                    :value="springCompress.minDuration"
                    :disabled="!scrollAnimation.enabled"
                    :min="10"
                    :step="20"
                    :precision="0"
                    :aria-label="i18n.t('settings.scrollAnimation.compressMinDuration')"
                    @update:value="updateScrollSpringCompressMinDuration"
                  />
                </NFormItem>
                <NFormItem :label="i18n.t('settings.scrollAnimation.compressCancelStagger')">
                  <NSwitch
                    :value="springCompress.cancelStagger"
                    :disabled="!scrollAnimation.enabled"
                    :aria-label="i18n.t('settings.scrollAnimation.compressCancelStagger')"
                    @update:value="updateScrollSpringCompressCancelStagger"
                  />
                </NFormItem>
              </div>
              <div class="field-hint reset-hint">{{ i18n.t('settings.scrollAnimation.compressHint') }}</div>
            </template>
          </template>
        </div>

        <NFormItem :label="i18n.t('settings.scrollAnimation.mode')">
          <div class="full-width">
            <NSelect
              :value="scrollScheduleMode"
              :options="scrollSchedules"
              :disabled="!scrollAnimation.enabled"
              :aria-label="i18n.t('settings.scrollAnimation.mode')"
              @update:value="updateScrollSchedule"
            />
            <div class="field-hint">{{ i18n.t(`settings.scrollAnimation.${scrollScheduleMode}Hint`) }}</div>
          </div>
        </NFormItem>

        <div :key="scrollScheduleMode">
          <NFormItem :label="i18n.t('settings.scrollAnimation.delay')">
            <NInputNumber
              :value="scrollSchedule.delay"
              :disabled="!scrollAnimation.enabled"
              :min="0"
              :step="20"
              :precision="0"
              :aria-label="i18n.t('settings.scrollAnimation.delay')"
              @update:value="updateScrollDelay"
            />
          </NFormItem>

          <template v-if="scrollStagger">
            <template v-if="scrollCascade">
              <NFormItem :label="i18n.t('settings.scrollAnimation.cascadeOrigin')">
                <div class="full-width">
                  <NSelect
                    :value="scrollCascadeOrigin"
                    :options="scrollCascadeOrigins"
                    :disabled="!scrollAnimation.enabled"
                    :aria-label="i18n.t('settings.scrollAnimation.cascadeOrigin')"
                    @update:value="updateScrollCascadeOrigin"
                  />
                  <div class="field-hint">
                    {{
                      i18n.t(
                        scrollCascadeOrigin === 'viewport'
                          ? 'settings.scrollAnimation.cascadeViewportHint'
                          : 'settings.scrollAnimation.cascadeAnchorHint',
                      )
                    }}
                  </div>
                </div>
              </NFormItem>

              <NFormItem :label="i18n.t('settings.scrollAnimation.cascadeBounded')">
                <NSwitch
                  :value="scrollCascade.bounded"
                  :disabled="!scrollAnimation.enabled"
                  :aria-label="i18n.t('settings.scrollAnimation.cascadeBounded')"
                  @update:value="updateScrollCascadeBounded"
                />
              </NFormItem>
            </template>

            <div class="field-pair">
              <NFormItem :label="i18n.t('settings.scrollAnimation.range')">
                <NInputNumber
                  :value="scrollStagger.range"
                  :disabled="scrollRangeDisabled"
                  :min="0"
                  :precision="0"
                  :aria-label="i18n.t('settings.scrollAnimation.range')"
                  @update:value="updateScrollStagger('range', $event)"
                />
              </NFormItem>
              <NFormItem :label="i18n.t('settings.scrollAnimation.step')">
                <NInputNumber
                  :value="scrollStagger.step"
                  :disabled="!scrollAnimation.enabled"
                  :min="0"
                  :step="10"
                  :precision="0"
                  :aria-label="i18n.t('settings.scrollAnimation.step')"
                  @update:value="updateScrollStagger('step', $event)"
                />
              </NFormItem>
            </div>
            <div class="field-hint reset-hint">
              {{
                i18n.t(
                  scrollCascade && !scrollCascade.bounded ? 'settings.scrollAnimation.cascadeUnboundedHint' : 'settings.scrollAnimation.staggerHint',
                )
              }}
            </div>
          </template>
        </div>

        <div class="field-hint reset-hint">{{ i18n.t('settings.scrollAnimation.scheduleHint') }}</div>

        <NButton size="small" secondary @click="settings.reset('renderer')">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>
  </NCollapse>
</template>

<style scoped lang="scss">
.field-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.full-width {
  width: 100%;
}

.reset-hint {
  margin: 0 0 14px;
}
</style>
