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

const FADE_EDGES = [
  ['top', 'bottom'],
  ['left', 'right'],
] as const

const list = computed(() => {
  return props.settings.listConfig.value
})

const fade = computed(() => {
  return props.settings.rendererConfig.value.container.fade
})

const blur = computed(() => {
  return list.value.effect.blur
})

const layoutConfig = computed(() => {
  return props.player.list.config.scope('layout')
})

const fadeConfig = computed(() => {
  return props.player.renderer.config.scope('container.fade')
})

const blurConfig = computed(() => {
  return props.player.list.config.scope('effect.blur')
})

const isFiniteNumber = (value: number | null): value is number => {
  return value !== null && Number.isFinite(value)
}

const updateGap = (value: number | null) => {
  if (isFiniteNumber(value)) {
    layoutConfig.value.merge('gap', value)
  }
}

const updateDuet = (enabled: boolean) => {
  layoutConfig.value.merge('duet.enabled', enabled)
}

const updateDuetInference = (enabled: boolean) => {
  layoutConfig.value.merge('duet.inferFromAgents', enabled)
}

const updateDuetInset = (value: number | null) => {
  if (isFiniteNumber(value)) {
    layoutConfig.value.merge('duet.inset', value)
  }
}

const updateFade = (enabled: boolean) => {
  fadeConfig.value.merge('enabled', enabled)
}

const updateFadeEdge = (edge: (typeof FADE_EDGES)[number][number], value: number | null) => {
  if (isFiniteNumber(value)) {
    fadeConfig.value.merge(edge, value)
  }
}

const updateBlurEnabled = (enabled: boolean) => {
  blurConfig.value.merge('enabled', enabled)
}

const updateBlurMax = (value: number | null) => {
  if (isFiniteNumber(value)) {
    blurConfig.value.merge('max', value)
  }
}

const updateBlurSpread = (value: number | null) => {
  if (isFiniteNumber(value)) {
    blurConfig.value.merge('spread', value)
  }
}

const updateBlurDuration = (value: number | null) => {
  if (isFiniteNumber(value)) {
    blurConfig.value.merge('animation.duration', value)
  }
}

const updateBlurEasing = (value: string) => {
  blurConfig.value.merge('animation.easing', value)
}
</script>

<template>
  <NCollapse :default-expanded-names="['layout', 'fade', 'blur']">
    <NCollapseItem name="layout" :title="i18n.t('settings.layout.title')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.gap')">
          <NInputNumber :value="list.layout.gap" :min="0" :max="300" :aria-label="i18n.t('settings.gap')" @update:value="updateGap" />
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
        <NButton size="small" secondary @click="layoutConfig.reset()">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>

    <NCollapseItem name="fade" :title="i18n.t('settings.fade.title')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.fade.enabled')">
          <NSwitch :value="fade.enabled" :aria-label="i18n.t('settings.fade.enabled')" @update:value="updateFade" />
        </NFormItem>
        <div v-for="edges in FADE_EDGES" :key="edges[0]" class="field-pair">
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
        <NButton size="small" secondary @click="fadeConfig.reset()">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>

    <NCollapseItem name="blur" :title="i18n.t('settings.blur.title')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.blur.enabled')">
          <NSwitch :value="blur.enabled" :aria-label="i18n.t('settings.blur.enabled')" @update:value="updateBlurEnabled" />
        </NFormItem>
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.blur.max')">
            <NInputNumber
              :value="blur.max"
              :disabled="!blur.enabled"
              :min="0"
              :max="30"
              :step="0.5"
              :aria-label="i18n.t('settings.blur.max')"
              @update:value="updateBlurMax"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.blur.spread')">
            <NInputNumber
              :value="blur.spread"
              :disabled="!blur.enabled"
              :min="0.1"
              :max="20"
              :step="0.1"
              :aria-label="i18n.t('settings.blur.spread')"
              @update:value="updateBlurSpread"
            />
          </NFormItem>
        </div>
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.blur.duration')">
            <NInputNumber
              :value="blur.animation.duration"
              :disabled="!blur.enabled"
              :min="0"
              :step="50"
              :precision="0"
              :aria-label="i18n.t('settings.blur.duration')"
              @update:value="updateBlurDuration"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.blur.easing')">
            <NInput
              :value="blur.animation.easing"
              :disabled="!blur.enabled"
              placeholder="ease"
              :aria-label="i18n.t('settings.blur.easing')"
              @update:value="updateBlurEasing"
            />
          </NFormItem>
        </div>
        <NButton size="small" secondary @click="blurConfig.reset()">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>
  </NCollapse>
</template>
