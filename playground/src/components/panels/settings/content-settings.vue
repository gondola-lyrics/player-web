<script setup lang="ts">
import type { useI18n } from '../../../composables/useI18n'
import type { usePlayer } from '../../../composables/usePlayer'
import type { useSettings } from '../../../composables/useSettings'

import { NButton, NCollapse, NCollapseItem, NForm, NFormItem, NInput, NInputNumber, NSelect, NSwitch } from 'naive-ui'
import { computed } from 'vue'

import AnnotationSettings from './annotation-settings.vue'
import EmphasisSettings from './emphasis-settings.vue'
import InterludeSettings from './interlude-settings.vue'

type StateKey = 'normal' | 'active' | 'played'
type StateLabelKey = 'settings.content.stateNormal' | 'settings.content.stateActive' | 'settings.content.statePlayed'

const props = defineProps<{
  player: ReturnType<typeof usePlayer>
  settings: ReturnType<typeof useSettings>
  i18n: ReturnType<typeof useI18n>
}>()

const STATES: readonly { key: StateKey; label: StateLabelKey }[] = [
  { key: 'normal', label: 'settings.content.stateNormal' },
  { key: 'active', label: 'settings.content.stateActive' },
  { key: 'played', label: 'settings.content.statePlayed' },
]

const WORD_EFFECTS = ['mask', 'float'] as const
const BACKGROUND_PHASES = ['enter', 'exit'] as const

const content = computed(() => {
  return props.settings.listConfig.value.content
})

const font = computed(() => {
  return content.value.style.font
})

const states = computed(() => {
  return content.value.style.states
})

const unit = computed(() => {
  return content.value.unit
})

const float = computed(() => {
  return content.value.word.float
})

const background = computed(() => {
  return content.value.background
})

const contentConfig = computed(() => {
  return props.player.list.config.scope('content')
})

const wordConfig = computed(() => {
  return contentConfig.value.scope('word')
})

const backgroundConfig = computed(() => {
  return contentConfig.value.scope('background')
})

const units = computed(() => {
  return [
    { value: 'line', label: props.i18n.t('settings.unitLine') },
    { value: 'word', label: props.i18n.t('settings.unitWord') },
  ]
})

const isFiniteNumber = (value: number | null): value is number => {
  return value !== null && Number.isFinite(value)
}

const updateUnit = (value: unknown) => {
  if (value === 'line' || value === 'word') {
    contentConfig.value.merge('unit', value)
  }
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

const updateStateColor = (state: StateKey, value: string) => {
  contentConfig.value.merge(`style.states.${state}.color`, value)
}

const normalizeStateColor = (state: StateKey) => {
  if (!states.value[state].color.trim()) {
    contentConfig.value.merge(`style.states.${state}.color`, 'currentColor')
  }
}

const updateStateOpacity = (state: StateKey, value: number | null) => {
  if (isFiniteNumber(value)) {
    contentConfig.value.merge(`style.states.${state}.opacity`, value)
  }
}

const updateWordEffect = (effect: (typeof WORD_EFFECTS)[number], enabled: boolean) => {
  wordConfig.value.merge(`${effect}.enabled`, enabled)
}

const updateFloatOffset = (field: 'from' | 'to', value: number | null) => {
  if (isFiniteNumber(value)) {
    wordConfig.value.merge(`float.${field}`, value)
  }
}

const resetWordBase = () => {
  wordConfig.value.reset('mask')
  wordConfig.value.reset('float')
}

const updateBackgroundCollapse = (enabled: boolean) => {
  backgroundConfig.value.merge('collapse.enabled', enabled)
}

const updateBackgroundTransition = (enabled: boolean) => {
  backgroundConfig.value.merge('collapse.transition.enabled', enabled)
}

const updateBackgroundDuration = (phase: (typeof BACKGROUND_PHASES)[number], value: number | null) => {
  if (isFiniteNumber(value)) {
    backgroundConfig.value.merge(`collapse.transition.${phase}.duration`, value)
  }
}

const updateBackgroundEasing = (phase: (typeof BACKGROUND_PHASES)[number], value: string) => {
  backgroundConfig.value.merge(`collapse.transition.${phase}.easing`, value)
}
</script>

<template>
  <NCollapse :default-expanded-names="['typography']">
    <NCollapseItem name="typography" :title="i18n.t('settings.content.typography')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.unit')">
          <NSelect :value="unit" :options="units" :aria-label="i18n.t('settings.unit')" @update:value="updateUnit" />
        </NFormItem>

        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.fontSize')">
            <NInputNumber :value="font.size" :min="1" :max="160" :aria-label="i18n.t('settings.fontSize')" @update:value="updateFontSize" />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.fontWeight')">
            <NInputNumber
              :value="font.weight"
              :min="1"
              :max="1000"
              :step="100"
              :aria-label="i18n.t('settings.fontWeight')"
              @update:value="updateFontWeight"
            />
          </NFormItem>
        </div>

        <NFormItem :label="i18n.t('settings.fontFamily')">
          <NInput
            :value="font.family"
            :placeholder="i18n.t('settings.fontFamilyHint')"
            :aria-label="i18n.t('settings.fontFamily')"
            @update:value="updateFontFamily"
          />
        </NFormItem>

        <div class="settings-subheading">{{ i18n.t('settings.content.statesTitle') }}</div>

        <div v-for="state in STATES" :key="state.key" class="state-group">
          <div class="state-group-label">{{ i18n.t(state.label) }}</div>
          <div class="field-pair">
            <NFormItem :label="i18n.t('settings.content.color')">
              <NInput
                :value="states[state.key].color"
                placeholder="currentColor"
                :aria-label="`${i18n.t(state.label)} ${i18n.t('settings.content.color')}`"
                @update:value="updateStateColor(state.key, $event)"
                @blur="normalizeStateColor(state.key)"
              />
            </NFormItem>
            <NFormItem :label="i18n.t('settings.content.opacity')">
              <NInputNumber
                :value="states[state.key].opacity"
                :min="0"
                :max="1"
                :step="0.05"
                :aria-label="`${i18n.t(state.label)} ${i18n.t('settings.content.opacity')}`"
                @update:value="updateStateOpacity(state.key, $event)"
              />
            </NFormItem>
          </div>
        </div>

        <NButton size="small" secondary @click="settings.reset('contentTypography')">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>

    <NCollapseItem name="word" :title="i18n.t('settings.content.word')">
      <NForm label-placement="top" size="small">
        <NFormItem v-for="effect in WORD_EFFECTS" :key="effect" :label="i18n.t(`settings.word.${effect}`)">
          <NSwitch
            :value="content.word[effect].enabled"
            :disabled="unit !== 'word'"
            :aria-label="i18n.t(`settings.word.${effect}`)"
            @update:value="updateWordEffect(effect, $event)"
          />
        </NFormItem>
        <div v-if="float.enabled" class="field-pair">
          <NFormItem :label="i18n.t('settings.word.floatFrom')">
            <NInputNumber
              :value="float.from"
              :disabled="unit !== 'word'"
              :aria-label="i18n.t('settings.word.floatFrom')"
              @update:value="updateFloatOffset('from', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.word.floatTo')">
            <NInputNumber
              :value="float.to"
              :disabled="unit !== 'word'"
              :aria-label="i18n.t('settings.word.floatTo')"
              @update:value="updateFloatOffset('to', $event)"
            />
          </NFormItem>
        </div>
        <NButton size="small" secondary @click="resetWordBase">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>

    <NCollapseItem name="emphasis" :title="i18n.t('settings.word.emphasis')">
      <EmphasisSettings :player="player" :settings="settings" :i18n="i18n" />
    </NCollapseItem>

    <NCollapseItem name="annotation" :title="i18n.t('settings.content.annotation')">
      <AnnotationSettings :player="player" :settings="settings" :i18n="i18n" />
    </NCollapseItem>

    <NCollapseItem name="background" :title="i18n.t('settings.content.background')">
      <NForm label-placement="top" size="small">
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
            <NFormItem v-for="phase in BACKGROUND_PHASES" :key="phase" :label="i18n.t(`settings.background.${phase}Duration`)">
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
          <NFormItem v-for="phase in BACKGROUND_PHASES" :key="phase" :label="i18n.t(`settings.background.${phase}Easing`)">
            <NInput
              :value="background.collapse.transition[phase].easing"
              :aria-label="i18n.t(`settings.background.${phase}Easing`)"
              @update:value="updateBackgroundEasing(phase, $event)"
            />
          </NFormItem>
        </template>
        <NButton size="small" secondary @click="backgroundConfig.reset()">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>

    <NCollapseItem name="interlude" :title="i18n.t('settings.interlude.title')">
      <InterludeSettings :player="player" :settings="settings" :i18n="i18n" />
    </NCollapseItem>
  </NCollapse>
</template>

<style scoped lang="scss">
.state-group {
  margin-bottom: 4px;
}

.state-group-label {
  margin-bottom: 6px;
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
}
</style>
