<script setup lang="ts">
import type { useI18n } from '../../../composables/useI18n'
import type { usePlayer } from '../../../composables/usePlayer'
import type { useSettings } from '../../../composables/useSettings'

import { NButton, NCollapse, NCollapseItem, NForm, NFormItem, NInput, NInputNumber, NSwitch } from 'naive-ui'
import { computed } from 'vue'

const props = defineProps<{
  player: ReturnType<typeof usePlayer>
  settings: ReturnType<typeof useSettings>
  i18n: ReturnType<typeof useI18n>
}>()

const LINE_EVENTS = ['click', 'context'] as const
const BACKGROUND_OPACITIES = ['hoverOpacity', 'pressedOpacity'] as const

const lineInteraction = computed(() => {
  return props.settings.listConfig.value.interaction.line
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

const lineInteractionConfig = computed(() => {
  return props.player.list.config.scope('interaction.line')
})

const interactionBackgroundConfig = computed(() => {
  return lineInteractionConfig.value.scope('background')
})

const isFiniteNumber = (value: number | null): value is number => {
  return value !== null && Number.isFinite(value)
}

const updateLineInteraction = (enabled: boolean) => {
  lineInteractionConfig.value.merge('enabled', enabled)
}

const updateLineEvent = (event: (typeof LINE_EVENTS)[number], enabled: boolean) => {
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

const updateInteractionNumber = (field: 'radius' | (typeof BACKGROUND_OPACITIES)[number], value: number | null) => {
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

const resetEvents = () => {
  lineInteractionConfig.value.reset('enabled')
  lineInteractionConfig.value.reset('click')
  lineInteractionConfig.value.reset('context')
  lineInteractionConfig.value.reset('selection')
}
</script>

<template>
  <NCollapse :default-expanded-names="['events', 'background']">
    <NCollapseItem name="events" :title="i18n.t('settings.interaction.eventsTitle')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.interaction.enabled')">
          <NSwitch :value="lineInteraction.enabled" :aria-label="i18n.t('settings.interaction.enabled')" @update:value="updateLineInteraction" />
        </NFormItem>
        <div class="field-pair">
          <NFormItem v-for="event in LINE_EVENTS" :key="event" :label="i18n.t(`settings.interaction.${event}`)">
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
        <NButton size="small" secondary @click="resetEvents">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>

    <NCollapseItem name="background" :title="i18n.t('settings.interaction.backgroundTitle')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.interaction.background')">
          <NSwitch
            :value="interactionBackground.enabled"
            :disabled="!lineInteraction.enabled"
            :aria-label="i18n.t('settings.interaction.background')"
            @update:value="updateInteractionBackground"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.interaction.color')">
          <NInput
            :value="interactionBackground.color"
            :disabled="!interactionBackgroundEnabled"
            :aria-label="i18n.t('settings.interaction.color')"
            placeholder="currentColor"
            @update:value="updateInteractionColor"
          />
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
          <NFormItem v-for="field in BACKGROUND_OPACITIES" :key="field" :label="i18n.t(`settings.interaction.${field}`)">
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
        <div class="field-pair">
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
        </div>
        <NButton size="small" secondary @click="interactionBackgroundConfig.reset()">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>
  </NCollapse>
</template>
