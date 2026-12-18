<script setup lang="ts">
import type { ListMode } from '@gondola-lyrics/player/lyric'
import type { useI18n } from '../../../composables/useI18n'
import type { usePlayer } from '../../../composables/usePlayer'
import type { useSettings } from '../../../composables/useSettings'

import { NButton, NFormItem, NInput, NInputNumber } from 'naive-ui'
import { computed } from 'vue'

type StyleTarget = 'shared' | 'roman' | 'translate'
type StyleStateKey = 'normal' | 'active' | 'played'
type StyleStateLabelKey = 'settings.content.stateNormal' | 'settings.content.stateActive' | 'settings.content.statePlayed'
type ContentStyleSnapshot = ListMode['config']['current']['content']['annotation']['style']

const props = defineProps<{
  player: ReturnType<typeof usePlayer>
  settings: ReturnType<typeof useSettings>
  i18n: ReturnType<typeof useI18n>
  target: StyleTarget
  disabled?: boolean
}>()

const STATES: readonly { key: StyleStateKey; label: StyleStateLabelKey }[] = [
  { key: 'normal', label: 'settings.content.stateNormal' },
  { key: 'active', label: 'settings.content.stateActive' },
  { key: 'played', label: 'settings.content.statePlayed' },
]

const styleScope = computed(() => {
  const annotation = props.player.list.config.scope('content.annotation')
  if (props.target === 'roman') {
    return annotation.scope('roman.style')
  }
  if (props.target === 'translate') {
    return annotation.scope('translate.style')
  }
  return annotation.scope('style')
})

const style = computed<ContentStyleSnapshot | undefined>(() => {
  const annotation = props.settings.listConfig.value.content.annotation
  if (props.target === 'roman') {
    return annotation.roman.style
  }
  if (props.target === 'translate') {
    return annotation.translate.style
  }
  return annotation.style
})

const fontSize = computed(() => {
  return style.value?.font?.size ?? null
})

const fontWeight = computed(() => {
  return style.value?.font?.weight ?? null
})

const fontFamily = computed(() => {
  return style.value?.font?.family ?? ''
})

const readStateColor = (state: StyleStateKey): string => {
  return style.value?.states?.[state]?.color ?? ''
}

const readStateOpacity = (state: StyleStateKey): number | null => {
  return style.value?.states?.[state]?.opacity ?? null
}

const updateFontSize = (value: number | null) => {
  if (value === null || !Number.isFinite(value)) {
    styleScope.value.reset('font.size')
    return
  }
  styleScope.value.merge('font.size', value)
}

const updateFontWeight = (value: number | null) => {
  if (value === null || !Number.isFinite(value)) {
    styleScope.value.reset('font.weight')
    return
  }
  styleScope.value.merge('font.weight', value)
}

const updateFontFamily = (value: string) => {
  if (!value.trim()) {
    styleScope.value.reset('font.family')
    return
  }
  styleScope.value.merge('font.family', value)
}

const updateStateColor = (state: StyleStateKey, value: string) => {
  if (!value.trim()) {
    styleScope.value.reset(`states.${state}.color`)
    return
  }
  styleScope.value.merge(`states.${state}.color`, value)
}

const updateStateOpacity = (state: StyleStateKey, value: number | null) => {
  if (value === null || !Number.isFinite(value)) {
    styleScope.value.reset(`states.${state}.opacity`)
    return
  }
  styleScope.value.merge(`states.${state}.opacity`, value)
}

const resetStyle = () => {
  styleScope.value.reset()
}
</script>

<template>
  <div class="style-editor">
    <div class="field-pair">
      <NFormItem :label="i18n.t('settings.fontSize')">
        <NInputNumber
          :value="fontSize"
          :disabled="disabled"
          :min="1"
          :max="160"
          clearable
          :placeholder="i18n.t('settings.annotation.styleInherit')"
          :aria-label="i18n.t('settings.fontSize')"
          @update:value="updateFontSize"
        />
      </NFormItem>
      <NFormItem :label="i18n.t('settings.fontWeight')">
        <NInputNumber
          :value="fontWeight"
          :disabled="disabled"
          :min="1"
          :max="1000"
          :step="100"
          clearable
          :placeholder="i18n.t('settings.annotation.styleInherit')"
          :aria-label="i18n.t('settings.fontWeight')"
          @update:value="updateFontWeight"
        />
      </NFormItem>
    </div>

    <NFormItem :label="i18n.t('settings.fontFamily')">
      <NInput
        :value="fontFamily"
        :disabled="disabled"
        clearable
        :placeholder="i18n.t('settings.annotation.styleInherit')"
        :aria-label="i18n.t('settings.fontFamily')"
        @update:value="updateFontFamily"
      />
    </NFormItem>

    <div v-for="state in STATES" :key="state.key" class="state-row">
      <div class="state-row-label">{{ i18n.t(state.label) }}</div>
      <div class="field-pair">
        <NFormItem :label="i18n.t('settings.content.color')">
          <NInput
            :value="readStateColor(state.key)"
            :disabled="disabled"
            clearable
            :placeholder="i18n.t('settings.annotation.styleInherit')"
            :aria-label="`${i18n.t(state.label)} ${i18n.t('settings.content.color')}`"
            @update:value="updateStateColor(state.key, $event)"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.content.opacity')">
          <NInputNumber
            :value="readStateOpacity(state.key)"
            :disabled="disabled"
            :min="0"
            :max="1"
            :step="0.05"
            clearable
            :placeholder="i18n.t('settings.annotation.styleInherit')"
            :aria-label="`${i18n.t(state.label)} ${i18n.t('settings.content.opacity')}`"
            @update:value="updateStateOpacity(state.key, $event)"
          />
        </NFormItem>
      </div>
    </div>

    <NButton size="tiny" quaternary :disabled="disabled" @click="resetStyle">
      {{ i18n.t('settings.annotation.styleReset') }}
    </NButton>
  </div>
</template>

<style scoped lang="scss">
.style-editor {
  padding-top: 8px;
}

.state-row {
  margin-bottom: 4px;
}

.state-row-label {
  margin-bottom: 6px;
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
}
</style>
