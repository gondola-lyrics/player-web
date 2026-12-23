<script setup lang="ts">
import type { useI18n } from '../../../composables/useI18n'
import type { usePlayer } from '../../../composables/usePlayer'
import type { useSettings } from '../../../composables/useSettings'

import { NButton, NForm, NFormItem, NInput, NInputNumber, NSelect, NSwitch } from 'naive-ui'
import { computed } from 'vue'

type BooleanPath =
  | 'enabled'
  | 'trigger.mergeAdjacent'
  | 'lastWord.enabled'
  | 'effects.scale.enabled'
  | 'effects.spread.enabled'
  | 'effects.glow.enabled'
  | 'effects.lift.enabled'

type NumberPath =
  | 'trigger.minDuration'
  | 'trigger.minChars'
  | 'trigger.maxChars'
  | 'driver.curve.peakOffset'
  | 'driver.curve.staggerRatio'
  | 'driver.spring.maxPeriod'
  | 'driver.spring.dampingRatio'
  | 'driver.spring.staggerCap'
  | 'driver.spring.ideographicStaggerCap'
  | 'driver.spring.holdRatio'
  | 'driver.spring.neighborStiffness'
  | 'driver.spring.neighborDamping'
  | 'intensity.minDuration'
  | 'intensity.scaleReference'
  | 'intensity.glowReference'
  | 'intensity.min'
  | 'intensity.max'
  | 'lastWord.intensityScale'
  | 'lastWord.glowScale'
  | 'lastWord.durationScale'
  | 'effects.scale.amount'
  | 'effects.spread.horizontal'
  | 'effects.spread.vertical'
  | 'effects.glow.radius'
  | 'effects.glow.opacity'
  | 'effects.lift.offset'
  | 'effects.lift.backgroundScale'
  | 'effects.lift.lead'
  | 'effects.lift.durationScale'
  | 'release.duration'

type StringPath = 'driver.curve.riseEasing' | 'driver.curve.fallEasing' | 'effects.scale.origin' | 'effects.glow.color'

const props = defineProps<{
  player: ReturnType<typeof usePlayer>
  settings: ReturnType<typeof useSettings>
  i18n: ReturnType<typeof useI18n>
}>()

const disabled = computed(() => {
  return props.settings.listConfig.value.content.unit !== 'word'
})

const emphasis = computed(() => {
  return props.settings.listConfig.value.content.word.emphasis
})

const defaultEmphasis = computed(() => {
  return props.settings.listDefaults.content.word.emphasis
})

const trigger = computed(() => {
  return emphasis.value.trigger
})

const driver = computed(() => {
  return emphasis.value.driver
})

const curve = computed(() => {
  return emphasis.value.driver.curve
})

const spring = computed(() => {
  return emphasis.value.driver.spring
})

const intensity = computed(() => {
  return emphasis.value.intensity
})

const lastWord = computed(() => {
  return emphasis.value.lastWord
})

const effects = computed(() => {
  return emphasis.value.effects
})

const release = computed(() => {
  return emphasis.value.release
})

const emphasisConfig = computed(() => {
  return props.player.list.config.scope('content.word.emphasis')
})

const triggerSources = computed(() => {
  return [
    { value: 'auto', label: props.i18n.t('settings.emphasis.triggerSourceAuto') },
    { value: 'model', label: props.i18n.t('settings.emphasis.triggerSourceModel') },
    { value: 'rule', label: props.i18n.t('settings.emphasis.triggerSourceRule') },
  ]
})

const cjkModes = computed(() => {
  return [
    { value: 'full', label: props.i18n.t('settings.emphasis.triggerCjkFull') },
    { value: 'wave', label: props.i18n.t('settings.emphasis.triggerCjkWave') },
    { value: 'none', label: props.i18n.t('settings.emphasis.triggerCjkNone') },
  ]
})

const driverModes = computed(() => {
  return [
    { value: 'curve', label: props.i18n.t('settings.emphasis.driverCurve') },
    { value: 'spring', label: props.i18n.t('settings.emphasis.driverSpring') },
  ]
})

const intensityModes = computed(() => {
  return [
    { value: 'power', label: props.i18n.t('settings.emphasis.intensityPower') },
    { value: 'linear', label: props.i18n.t('settings.emphasis.intensityLinear') },
    { value: 'fixed', label: props.i18n.t('settings.emphasis.intensityFixed') },
  ]
})

const glowScopes = computed(() => {
  return [
    { value: 'char', label: props.i18n.t('settings.emphasis.glowScopeChar') },
    { value: 'word', label: props.i18n.t('settings.emphasis.glowScopeWord') },
  ]
})

const liftModes = computed(() => {
  return [
    { value: 'replace', label: props.i18n.t('settings.emphasis.liftModeReplace') },
    { value: 'add', label: props.i18n.t('settings.emphasis.liftModeAdd') },
  ]
})

const mergeBoolean = (path: BooleanPath, value: boolean) => {
  emphasisConfig.value.merge(path, value)
}

const mergeNumber = (path: NumberPath, value: number | null) => {
  if (value !== null && Number.isFinite(value)) {
    emphasisConfig.value.merge(path, value)
  }
}

const mergeString = (path: StringPath, value: string) => {
  emphasisConfig.value.merge(path, value)
}

const normalizeString = (path: StringPath, current: string) => {
  if (!current.trim()) {
    emphasisConfig.value.reset(path)
  }
}

const updateTriggerSource = (value: unknown) => {
  if (value === 'auto' || value === 'model' || value === 'rule') {
    emphasisConfig.value.merge('trigger.source', value)
  }
}

const updateCjkMode = (value: unknown) => {
  if (value === 'full' || value === 'wave' || value === 'none') {
    emphasisConfig.value.merge('trigger.cjk', value)
  }
}

const updateDriverMode = (value: unknown) => {
  if (value === 'curve' || value === 'spring') {
    emphasisConfig.value.merge('driver.mode', value)
  }
}

const updateIntensityMode = (value: unknown) => {
  if (value === 'power' || value === 'linear' || value === 'fixed') {
    emphasisConfig.value.merge('intensity.mode', value)
  }
}

const updateGlowScope = (value: unknown) => {
  if (value === 'char' || value === 'word') {
    emphasisConfig.value.merge('effects.glow.scope', value)
  }
}

const updateLiftMode = (value: unknown) => {
  if (value === 'replace' || value === 'add') {
    emphasisConfig.value.merge('effects.lift.mode', value)
  }
}
</script>

<template>
  <NForm label-placement="top" size="small">
    <NFormItem :label="i18n.t('settings.word.emphasis')">
      <NSwitch
        :value="emphasis.enabled"
        :disabled="disabled"
        :aria-label="i18n.t('settings.word.emphasis')"
        @update:value="mergeBoolean('enabled', $event)"
      />
    </NFormItem>

    <template v-if="emphasis.enabled">
      <div class="settings-subheading">{{ i18n.t('settings.emphasis.triggerTitle') }}</div>

      <div class="field-pair">
        <NFormItem :label="i18n.t('settings.emphasis.triggerSource')">
          <NSelect
            :value="trigger.source"
            :disabled="disabled"
            :options="triggerSources"
            :aria-label="i18n.t('settings.emphasis.triggerSource')"
            @update:value="updateTriggerSource"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.emphasis.triggerCjk')">
          <NSelect
            :value="trigger.cjk"
            :disabled="disabled"
            :options="cjkModes"
            :aria-label="i18n.t('settings.emphasis.triggerCjk')"
            @update:value="updateCjkMode"
          />
        </NFormItem>
      </div>

      <template v-if="trigger.source !== 'model'">
        <NFormItem :label="i18n.t('settings.emphasis.triggerMinDuration')">
          <NInputNumber
            :value="trigger.minDuration"
            :disabled="disabled"
            :min="0"
            :step="50"
            :precision="0"
            :aria-label="i18n.t('settings.emphasis.triggerMinDuration')"
            @update:value="mergeNumber('trigger.minDuration', $event)"
          />
        </NFormItem>

        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.emphasis.triggerMinChars')">
            <NInputNumber
              :value="trigger.minChars"
              :disabled="disabled"
              :min="1"
              :max="trigger.maxChars"
              :step="1"
              :precision="0"
              :aria-label="i18n.t('settings.emphasis.triggerMinChars')"
              @update:value="mergeNumber('trigger.minChars', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.emphasis.triggerMaxChars')">
            <NInputNumber
              :value="trigger.maxChars"
              :disabled="disabled"
              :min="trigger.minChars"
              :max="30"
              :step="1"
              :precision="0"
              :aria-label="i18n.t('settings.emphasis.triggerMaxChars')"
              @update:value="mergeNumber('trigger.maxChars', $event)"
            />
          </NFormItem>
        </div>
      </template>

      <NFormItem :label="i18n.t('settings.emphasis.triggerMergeAdjacent')">
        <NSwitch
          :value="trigger.mergeAdjacent"
          :disabled="disabled"
          :aria-label="i18n.t('settings.emphasis.triggerMergeAdjacent')"
          @update:value="mergeBoolean('trigger.mergeAdjacent', $event)"
        />
      </NFormItem>

      <div class="settings-subheading">{{ i18n.t('settings.emphasis.driverTitle') }}</div>

      <NFormItem :label="i18n.t('settings.emphasis.driverMode')">
        <NSelect
          :value="driver.mode"
          :disabled="disabled"
          :options="driverModes"
          :aria-label="i18n.t('settings.emphasis.driverMode')"
          @update:value="updateDriverMode"
        />
      </NFormItem>

      <template v-if="driver.mode === 'curve'">
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.emphasis.peakOffset')">
            <NInputNumber
              :value="curve.peakOffset"
              :disabled="disabled"
              :min="0.05"
              :max="0.95"
              :step="0.05"
              :aria-label="i18n.t('settings.emphasis.peakOffset')"
              @update:value="mergeNumber('driver.curve.peakOffset', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.emphasis.staggerRatio')">
            <NInputNumber
              :value="curve.staggerRatio"
              :disabled="disabled"
              :min="0"
              :max="2"
              :step="0.05"
              :aria-label="i18n.t('settings.emphasis.staggerRatio')"
              @update:value="mergeNumber('driver.curve.staggerRatio', $event)"
            />
          </NFormItem>
        </div>

        <NFormItem :label="i18n.t('settings.emphasis.riseEasing')">
          <NInput
            :value="curve.riseEasing"
            :disabled="disabled"
            :placeholder="defaultEmphasis.driver.curve.riseEasing"
            :aria-label="i18n.t('settings.emphasis.riseEasing')"
            @update:value="mergeString('driver.curve.riseEasing', $event)"
            @blur="normalizeString('driver.curve.riseEasing', curve.riseEasing)"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.emphasis.fallEasing')">
          <NInput
            :value="curve.fallEasing"
            :disabled="disabled"
            :placeholder="defaultEmphasis.driver.curve.fallEasing"
            :aria-label="i18n.t('settings.emphasis.fallEasing')"
            @update:value="mergeString('driver.curve.fallEasing', $event)"
            @blur="normalizeString('driver.curve.fallEasing', curve.fallEasing)"
          />
        </NFormItem>
      </template>

      <template v-else>
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.emphasis.springMaxPeriod')">
            <NInputNumber
              :value="spring.maxPeriod"
              :disabled="disabled"
              :min="100"
              :step="100"
              :precision="0"
              :aria-label="i18n.t('settings.emphasis.springMaxPeriod')"
              @update:value="mergeNumber('driver.spring.maxPeriod', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.emphasis.springDampingRatio')">
            <NInputNumber
              :value="spring.dampingRatio"
              :disabled="disabled"
              :min="0.1"
              :max="2"
              :step="0.05"
              :aria-label="i18n.t('settings.emphasis.springDampingRatio')"
              @update:value="mergeNumber('driver.spring.dampingRatio', $event)"
            />
          </NFormItem>
        </div>

        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.emphasis.springStaggerCap')">
            <NInputNumber
              :value="spring.staggerCap"
              :disabled="disabled"
              :min="0"
              :step="20"
              :precision="0"
              :aria-label="i18n.t('settings.emphasis.springStaggerCap')"
              @update:value="mergeNumber('driver.spring.staggerCap', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.emphasis.springIdeographicStaggerCap')">
            <NInputNumber
              :value="spring.ideographicStaggerCap"
              :disabled="disabled"
              :min="0"
              :step="20"
              :precision="0"
              :aria-label="i18n.t('settings.emphasis.springIdeographicStaggerCap')"
              @update:value="mergeNumber('driver.spring.ideographicStaggerCap', $event)"
            />
          </NFormItem>
        </div>

        <NFormItem :label="i18n.t('settings.emphasis.springHoldRatio')">
          <NInputNumber
            :value="spring.holdRatio"
            :disabled="disabled"
            :min="0.1"
            :max="5"
            :step="0.1"
            :aria-label="i18n.t('settings.emphasis.springHoldRatio')"
            @update:value="mergeNumber('driver.spring.holdRatio', $event)"
          />
        </NFormItem>

        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.emphasis.springNeighborStiffness')">
            <NInputNumber
              :value="spring.neighborStiffness"
              :disabled="disabled"
              :min="1"
              :max="100"
              :step="1"
              :aria-label="i18n.t('settings.emphasis.springNeighborStiffness')"
              @update:value="mergeNumber('driver.spring.neighborStiffness', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.emphasis.springNeighborDamping')">
            <NInputNumber
              :value="spring.neighborDamping"
              :disabled="disabled"
              :min="0.1"
              :max="50"
              :step="0.5"
              :aria-label="i18n.t('settings.emphasis.springNeighborDamping')"
              @update:value="mergeNumber('driver.spring.neighborDamping', $event)"
            />
          </NFormItem>
        </div>
      </template>

      <div class="settings-subheading">{{ i18n.t('settings.emphasis.intensityTitle') }}</div>

      <div class="field-pair">
        <NFormItem :label="i18n.t('settings.emphasis.intensityMode')">
          <NSelect
            :value="intensity.mode"
            :disabled="disabled"
            :options="intensityModes"
            :aria-label="i18n.t('settings.emphasis.intensityMode')"
            @update:value="updateIntensityMode"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.emphasis.minDuration')">
          <NInputNumber
            :value="intensity.minDuration"
            :disabled="disabled"
            :min="0"
            :step="50"
            :precision="0"
            :aria-label="i18n.t('settings.emphasis.minDuration')"
            @update:value="mergeNumber('intensity.minDuration', $event)"
          />
        </NFormItem>
      </div>

      <div v-if="intensity.mode !== 'fixed'" class="field-pair">
        <NFormItem :label="i18n.t('settings.emphasis.scaleReference')">
          <NInputNumber
            :value="intensity.scaleReference"
            :disabled="disabled"
            :min="1"
            :step="100"
            :precision="0"
            :aria-label="i18n.t('settings.emphasis.scaleReference')"
            @update:value="mergeNumber('intensity.scaleReference', $event)"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.emphasis.glowReference')">
          <NInputNumber
            :value="intensity.glowReference"
            :disabled="disabled"
            :min="1"
            :step="100"
            :precision="0"
            :aria-label="i18n.t('settings.emphasis.glowReference')"
            @update:value="mergeNumber('intensity.glowReference', $event)"
          />
        </NFormItem>
      </div>

      <div class="field-pair">
        <NFormItem :label="i18n.t('settings.emphasis.intensityMin')">
          <NInputNumber
            :value="intensity.min"
            :disabled="disabled"
            :min="0"
            :max="1"
            :step="0.05"
            :aria-label="i18n.t('settings.emphasis.intensityMin')"
            @update:value="mergeNumber('intensity.min', $event)"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.emphasis.intensityMax')">
          <NInputNumber
            :value="intensity.max"
            :disabled="disabled"
            :min="0"
            :max="1"
            :step="0.05"
            :aria-label="i18n.t('settings.emphasis.intensityMax')"
            @update:value="mergeNumber('intensity.max', $event)"
          />
        </NFormItem>
      </div>

      <NFormItem :label="i18n.t('settings.emphasis.lastWord')">
        <NSwitch
          :value="lastWord.enabled"
          :disabled="disabled"
          :aria-label="i18n.t('settings.emphasis.lastWord')"
          @update:value="mergeBoolean('lastWord.enabled', $event)"
        />
      </NFormItem>

      <template v-if="lastWord.enabled">
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.emphasis.lastWordIntensity')">
            <NInputNumber
              :value="lastWord.intensityScale"
              :disabled="disabled"
              :min="0"
              :max="5"
              :step="0.1"
              :aria-label="i18n.t('settings.emphasis.lastWordIntensity')"
              @update:value="mergeNumber('lastWord.intensityScale', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.emphasis.lastWordGlow')">
            <NInputNumber
              :value="lastWord.glowScale"
              :disabled="disabled"
              :min="0"
              :max="5"
              :step="0.1"
              :aria-label="i18n.t('settings.emphasis.lastWordGlow')"
              @update:value="mergeNumber('lastWord.glowScale', $event)"
            />
          </NFormItem>
        </div>
        <NFormItem :label="i18n.t('settings.emphasis.lastWordDuration')">
          <NInputNumber
            :value="lastWord.durationScale"
            :disabled="disabled"
            :min="0.1"
            :max="5"
            :step="0.1"
            :aria-label="i18n.t('settings.emphasis.lastWordDuration')"
            @update:value="mergeNumber('lastWord.durationScale', $event)"
          />
        </NFormItem>
      </template>

      <div class="settings-subheading">{{ i18n.t('settings.emphasis.scaleSpreadTitle') }}</div>

      <NFormItem :label="i18n.t('settings.emphasis.scaleEnabled')">
        <NSwitch
          :value="effects.scale.enabled"
          :disabled="disabled"
          :aria-label="i18n.t('settings.emphasis.scaleEnabled')"
          @update:value="mergeBoolean('effects.scale.enabled', $event)"
        />
      </NFormItem>

      <div v-if="effects.scale.enabled" class="field-pair">
        <NFormItem :label="i18n.t('settings.emphasis.scaleAmount')">
          <NInputNumber
            :value="effects.scale.amount"
            :disabled="disabled"
            :min="0"
            :max="1"
            :step="0.01"
            :aria-label="i18n.t('settings.emphasis.scaleAmount')"
            @update:value="mergeNumber('effects.scale.amount', $event)"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.emphasis.scaleOrigin')">
          <NInput
            :value="effects.scale.origin"
            :disabled="disabled"
            :placeholder="defaultEmphasis.effects.scale.origin"
            :aria-label="i18n.t('settings.emphasis.scaleOrigin')"
            @update:value="mergeString('effects.scale.origin', $event)"
            @blur="normalizeString('effects.scale.origin', effects.scale.origin)"
          />
        </NFormItem>
      </div>

      <NFormItem :label="i18n.t('settings.emphasis.spreadEnabled')">
        <NSwitch
          :value="effects.spread.enabled"
          :disabled="disabled"
          :aria-label="i18n.t('settings.emphasis.spreadEnabled')"
          @update:value="mergeBoolean('effects.spread.enabled', $event)"
        />
      </NFormItem>

      <div v-if="effects.spread.enabled" class="field-pair">
        <NFormItem :label="i18n.t('settings.emphasis.spreadHorizontal')">
          <NInputNumber
            :value="effects.spread.horizontal"
            :disabled="disabled"
            :min="-1"
            :max="1"
            :step="0.005"
            :aria-label="i18n.t('settings.emphasis.spreadHorizontal')"
            @update:value="mergeNumber('effects.spread.horizontal', $event)"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.emphasis.spreadVertical')">
          <NInputNumber
            :value="effects.spread.vertical"
            :disabled="disabled"
            :min="-1"
            :max="1"
            :step="0.005"
            :aria-label="i18n.t('settings.emphasis.spreadVertical')"
            @update:value="mergeNumber('effects.spread.vertical', $event)"
          />
        </NFormItem>
      </div>

      <div class="settings-subheading">{{ i18n.t('settings.emphasis.glowTitle') }}</div>

      <NFormItem :label="i18n.t('settings.emphasis.glowEnabled')">
        <NSwitch
          :value="effects.glow.enabled"
          :disabled="disabled"
          :aria-label="i18n.t('settings.emphasis.glowEnabled')"
          @update:value="mergeBoolean('effects.glow.enabled', $event)"
        />
      </NFormItem>

      <template v-if="effects.glow.enabled">
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.emphasis.glowScope')">
            <NSelect
              :value="effects.glow.scope"
              :disabled="disabled"
              :options="glowScopes"
              :aria-label="i18n.t('settings.emphasis.glowScope')"
              @update:value="updateGlowScope"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.emphasis.glowColor')">
            <NInput
              :value="effects.glow.color"
              :disabled="disabled"
              :placeholder="defaultEmphasis.effects.glow.color"
              :aria-label="i18n.t('settings.emphasis.glowColor')"
              @update:value="mergeString('effects.glow.color', $event)"
              @blur="normalizeString('effects.glow.color', effects.glow.color)"
            />
          </NFormItem>
        </div>

        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.emphasis.glowRadius')">
            <NInputNumber
              :value="effects.glow.radius"
              :disabled="disabled"
              :min="0"
              :max="2"
              :step="0.05"
              :aria-label="i18n.t('settings.emphasis.glowRadius')"
              @update:value="mergeNumber('effects.glow.radius', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.emphasis.glowOpacity')">
            <NInputNumber
              :value="effects.glow.opacity"
              :disabled="disabled"
              :min="0"
              :max="1"
              :step="0.05"
              :aria-label="i18n.t('settings.emphasis.glowOpacity')"
              @update:value="mergeNumber('effects.glow.opacity', $event)"
            />
          </NFormItem>
        </div>
      </template>

      <div class="settings-subheading">{{ i18n.t('settings.emphasis.liftTitle') }}</div>

      <NFormItem :label="i18n.t('settings.emphasis.liftEnabled')">
        <NSwitch
          :value="effects.lift.enabled"
          :disabled="disabled"
          :aria-label="i18n.t('settings.emphasis.liftEnabled')"
          @update:value="mergeBoolean('effects.lift.enabled', $event)"
        />
      </NFormItem>

      <template v-if="effects.lift.enabled">
        <NFormItem :label="i18n.t('settings.emphasis.liftMode')">
          <NSelect
            :value="effects.lift.mode"
            :disabled="disabled"
            :options="liftModes"
            :aria-label="i18n.t('settings.emphasis.liftMode')"
            @update:value="updateLiftMode"
          />
        </NFormItem>

        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.emphasis.liftOffset')">
            <NInputNumber
              :value="effects.lift.offset"
              :disabled="disabled"
              :min="-1"
              :max="1"
              :step="0.01"
              :aria-label="i18n.t('settings.emphasis.liftOffset')"
              @update:value="mergeNumber('effects.lift.offset', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.emphasis.liftBackgroundScale')">
            <NInputNumber
              :value="effects.lift.backgroundScale"
              :disabled="disabled"
              :min="0"
              :max="5"
              :step="0.1"
              :aria-label="i18n.t('settings.emphasis.liftBackgroundScale')"
              @update:value="mergeNumber('effects.lift.backgroundScale', $event)"
            />
          </NFormItem>
        </div>

        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.emphasis.liftLead')">
            <NInputNumber
              :value="effects.lift.lead"
              :disabled="disabled"
              :min="0"
              :step="50"
              :precision="0"
              :aria-label="i18n.t('settings.emphasis.liftLead')"
              @update:value="mergeNumber('effects.lift.lead', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.emphasis.liftDurationScale')">
            <NInputNumber
              :value="effects.lift.durationScale"
              :disabled="disabled"
              :min="0.1"
              :max="5"
              :step="0.1"
              :aria-label="i18n.t('settings.emphasis.liftDurationScale')"
              @update:value="mergeNumber('effects.lift.durationScale', $event)"
            />
          </NFormItem>
        </div>
      </template>

      <div class="settings-subheading">{{ i18n.t('settings.emphasis.releaseTitle') }}</div>

      <NFormItem :label="i18n.t('settings.emphasis.releaseDuration')">
        <NInputNumber
          :value="release.duration"
          :disabled="disabled"
          :min="0"
          :step="50"
          :precision="0"
          :aria-label="i18n.t('settings.emphasis.releaseDuration')"
          @update:value="mergeNumber('release.duration', $event)"
        />
      </NFormItem>
    </template>

    <NButton size="small" secondary @click="emphasisConfig.reset()">
      {{ i18n.t('settings.reset') }}
    </NButton>
  </NForm>
</template>
