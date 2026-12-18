<script setup lang="ts">
import type { useI18n } from '../../../composables/useI18n'
import type { usePlayer } from '../../../composables/usePlayer'
import type { useSettings } from '../../../composables/useSettings'

import { NButton, NForm, NFormItem, NInput, NInputNumber, NSwitch } from 'naive-ui'
import { computed } from 'vue'

const props = defineProps<{
  player: ReturnType<typeof usePlayer>
  settings: ReturnType<typeof useSettings>
  i18n: ReturnType<typeof useI18n>
}>()

const interlude = computed(() => {
  return props.settings.listConfig.value.content.interlude
})

const interludeConfig = computed(() => {
  return props.player.list.config.scope('content.interlude')
})

const isFiniteNumber = (value: number | null): value is number => {
  return value !== null && Number.isFinite(value)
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
  interludeConfig.value.merge('dot.color', value)
}

const normalizeInterludeDotColor = () => {
  if (!interlude.value.dot.color.trim()) {
    interludeConfig.value.merge('dot.color', 'currentColor')
  }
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
</script>

<template>
  <NForm label-placement="top" size="small">
    <NFormItem :label="i18n.t('settings.interlude.collapse')">
      <NSwitch :value="interlude.collapse" :aria-label="i18n.t('settings.interlude.collapse')" @update:value="updateInterludeCollapse" />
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
          @blur="normalizeInterludeDotColor"
        />
      </NFormItem>
    </div>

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
      <NSwitch :value="interlude.animation.enabled" :aria-label="i18n.t('settings.interlude.animation')" @update:value="updateInterludeAnimation" />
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
        <NSwitch :value="interlude.animation.pulse.enabled" :aria-label="i18n.t('settings.interlude.pulse')" @update:value="updateInterludePulse" />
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
          <NInputNumber
            :value="interlude.animation.pulse.spread"
            :min="0"
            :max="5"
            :step="0.1"
            :aria-label="i18n.t('settings.interlude.pulseSpread')"
            @update:value="updateInterludePulseNumber('spread', $event)"
          />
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
</template>
