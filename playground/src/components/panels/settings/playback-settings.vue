<script setup lang="ts">
import type { useI18n } from '../../../composables/useI18n'
import type { usePlayer } from '../../../composables/usePlayer'
import type { useSettings } from '../../../composables/useSettings'

import { NButton, NCollapse, NCollapseItem, NForm, NFormItem, NInputNumber, NSelect, NSwitch } from 'naive-ui'
import { computed } from 'vue'

const props = defineProps<{
  player: ReturnType<typeof usePlayer>
  settings: ReturnType<typeof useSettings>
  i18n: ReturnType<typeof useI18n>
}>()

const core = computed(() => {
  return props.settings.coreConfig.value
})

const drivers = computed(() => {
  return [
    { value: 'animation', label: props.i18n.t('settings.animation') },
    { value: 'timer', label: props.i18n.t('settings.timer') },
  ]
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

const resetScheduling = () => {
  props.player.core.config.reset('driver')
  props.player.core.config.reset('bridgeActive')
  props.player.core.config.reset('mergeWindow')
  props.player.core.config.reset('mergeLimit')
}

const resetOffset = () => {
  props.player.core.config.reset('offset')
  props.settings.setTemporaryOffset(0)
}
</script>

<template>
  <NCollapse :default-expanded-names="['scheduling', 'offset']">
    <NCollapseItem name="scheduling" :title="i18n.t('settings.playback.scheduling')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.driver')">
          <NSelect :value="core.driver" :options="drivers" :aria-label="i18n.t('settings.driver')" @update:value="updateDriver" />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.bridge')">
          <NSwitch :value="core.bridgeActive" :aria-label="i18n.t('settings.bridge')" @update:value="updateBridge" />
        </NFormItem>
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.mergeWindow')">
            <NInputNumber
              :value="core.mergeWindow"
              :min="0"
              :step="50"
              :aria-label="i18n.t('settings.mergeWindow')"
              @update:value="updateMergeWindow"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.mergeLimit')">
            <NInputNumber
              :value="core.mergeLimit"
              :min="0"
              :precision="0"
              :aria-label="i18n.t('settings.mergeLimit')"
              @update:value="updateMergeLimit"
            />
          </NFormItem>
        </div>
        <NButton size="small" secondary @click="resetScheduling">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>

    <NCollapseItem name="offset" :title="i18n.t('settings.playback.offset')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.offset')">
          <NInputNumber
            :value="core.offset.global"
            :step="50"
            :precision="0"
            :aria-label="i18n.t('settings.offset')"
            @update:value="updateGlobalOffset"
          />
        </NFormItem>
        <NFormItem :label="i18n.t('settings.temp')">
          <NInputNumber
            :value="settings.temporaryOffset.value"
            :step="50"
            :precision="0"
            :aria-label="i18n.t('settings.temp')"
            @update:value="updateTemporaryOffset"
          />
        </NFormItem>
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.meta')">
            <NSwitch :value="core.offset.useMeta" :aria-label="i18n.t('settings.meta')" @update:value="updateMetadataOffset" />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.resetTemp')">
            <NSwitch
              :value="core.offset.resetTempOnLyricChange"
              :aria-label="i18n.t('settings.resetTemp')"
              @update:value="updateResetTemporaryOffset"
            />
          </NFormItem>
        </div>
        <NButton size="small" secondary @click="resetOffset">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>
  </NCollapse>
</template>
