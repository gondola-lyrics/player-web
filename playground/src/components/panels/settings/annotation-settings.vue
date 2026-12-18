<script setup lang="ts">
import type { ListMode } from '@gondola-lyrics/player/lyric'
import type { useI18n } from '../../../composables/useI18n'
import type { usePlayer } from '../../../composables/usePlayer'
import type { useSettings } from '../../../composables/useSettings'

import { NButton, NForm, NFormItem, NInput, NSelect, NSwitch, NTab, NTabs } from 'naive-ui'
import { computed, ref, watch } from 'vue'

import ContentOrder from '../../content-order.vue'
import AnnotationStyleEditor from './annotation-style-editor.vue'

type ContentSlot = ListMode['config']['current']['content']['sort'][number]
type RomanSchemeMode = 'any' | 'untagged' | 'custom'
type StyleTarget = 'shared' | 'roman' | 'translate'

const props = defineProps<{
  player: ReturnType<typeof usePlayer>
  settings: ReturnType<typeof useSettings>
  i18n: ReturnType<typeof useI18n>
}>()

const list = computed(() => {
  return props.settings.listConfig.value
})

const contentConfig = computed(() => {
  return props.player.list.config.scope('content')
})

const annotationConfig = computed(() => {
  return contentConfig.value.scope('annotation')
})

const sort = computed(() => {
  return list.value.content.sort
})

const annotation = computed(() => {
  return list.value.content.annotation
})

const annotationsEnabled = computed(() => {
  return annotation.value.enabled
})

const configuredScheme = computed(() => {
  return annotation.value.roman.scheme
})

const resolveSchemeMode = (scheme: string | undefined): RomanSchemeMode => {
  if (scheme === undefined) {
    return 'any'
  }
  if (scheme === '') {
    return 'untagged'
  }
  return 'custom'
}

const schemeMode = ref<RomanSchemeMode>(resolveSchemeMode(configuredScheme.value))
const customScheme = ref(configuredScheme.value ?? '')
const styleTarget = ref<StyleTarget>('shared')

watch(configuredScheme, (value) => {
  const nextMode = resolveSchemeMode(value)
  if (nextMode === 'custom') {
    schemeMode.value = 'custom'
    customScheme.value = value ?? ''
    return
  }
  // Keep custom input open while the user is editing an empty draft before typing a scheme name.
  if (schemeMode.value !== 'custom' || customScheme.value !== '') {
    schemeMode.value = nextMode
    customScheme.value = ''
  }
})

const schemeModes = computed(() => {
  return [
    { value: 'any', label: props.i18n.t('settings.annotation.romanSchemeAny') },
    { value: 'untagged', label: props.i18n.t('settings.annotation.romanSchemeUntagged') },
    { value: 'custom', label: props.i18n.t('settings.annotation.romanSchemeCustom') },
  ]
})

const updateSort = (order: ContentSlot[]) => {
  contentConfig.value.merge('sort', order)
}

const updateAnnotations = (enabled: boolean) => {
  annotationConfig.value.merge('enabled', enabled)
}

const updateAnnotationEnabled = (kind: 'roman' | 'translate', enabled: boolean) => {
  annotationConfig.value.merge(`${kind}.enabled`, enabled)
}

const updateAnnotationLanguage = (kind: 'roman' | 'translate', language: string) => {
  annotationConfig.value.merge(`${kind}.language`, language)
}

const updateSchemeMode = (mode: unknown) => {
  if (mode !== 'any' && mode !== 'untagged' && mode !== 'custom') {
    return
  }

  schemeMode.value = mode
  if (mode === 'any') {
    customScheme.value = ''
    annotationConfig.value.reset('roman.scheme')
  } else if (mode === 'untagged') {
    customScheme.value = ''
    annotationConfig.value.merge('roman.scheme', '')
  } else if (customScheme.value.trim()) {
    annotationConfig.value.merge('roman.scheme', customScheme.value.trim())
  }
}

const updateCustomScheme = (value: string) => {
  customScheme.value = value
  const trimmed = value.trim()
  if (trimmed) {
    annotationConfig.value.merge('roman.scheme', trimmed)
  } else {
    annotationConfig.value.reset('roman.scheme')
  }
}

const updateStyleTarget = (value: string | number) => {
  if (value === 'shared' || value === 'roman' || value === 'translate') {
    styleTarget.value = value
  }
}

const resetAnnotation = () => {
  schemeMode.value = 'any'
  customScheme.value = ''
  props.settings.reset('contentAnnotation')
}
</script>

<template>
  <NForm label-placement="top" size="small">
    <NFormItem :label="i18n.t('settings.annotation.enabled')">
      <NSwitch :value="annotationsEnabled" :aria-label="i18n.t('settings.annotation.enabled')" @update:value="updateAnnotations" />
    </NFormItem>

    <NFormItem :label="i18n.t('settings.annotation.sort')">
      <ContentOrder :value="sort" :i18n="i18n" @update:value="updateSort" />
    </NFormItem>

    <div class="settings-subheading">{{ i18n.t('settings.annotation.roman') }}</div>

    <NFormItem :label="i18n.t('settings.annotation.roman')">
      <NSwitch
        :value="annotation.roman.enabled"
        :disabled="!annotationsEnabled"
        :aria-label="i18n.t('settings.annotation.roman')"
        @update:value="updateAnnotationEnabled('roman', $event)"
      />
    </NFormItem>

    <template v-if="annotationsEnabled && annotation.roman.enabled">
      <NFormItem :label="i18n.t('settings.annotation.romanLanguage')">
        <NInput
          :value="annotation.roman.language"
          :placeholder="i18n.t('settings.annotation.languageHint')"
          :aria-label="i18n.t('settings.annotation.romanLanguage')"
          @update:value="updateAnnotationLanguage('roman', $event)"
        />
      </NFormItem>

      <NFormItem :label="i18n.t('settings.annotation.romanSchemeMode')">
        <NSelect
          :value="schemeMode"
          :options="schemeModes"
          :aria-label="i18n.t('settings.annotation.romanSchemeMode')"
          @update:value="updateSchemeMode"
        />
      </NFormItem>

      <NFormItem v-if="schemeMode === 'custom'" :label="i18n.t('settings.annotation.romanScheme')">
        <NInput
          :value="customScheme"
          :placeholder="i18n.t('settings.annotation.romanSchemePlaceholder')"
          :aria-label="i18n.t('settings.annotation.romanScheme')"
          @update:value="updateCustomScheme"
        />
      </NFormItem>
    </template>

    <div class="settings-subheading">{{ i18n.t('settings.annotation.translate') }}</div>

    <NFormItem :label="i18n.t('settings.annotation.translate')">
      <NSwitch
        :value="annotation.translate.enabled"
        :disabled="!annotationsEnabled"
        :aria-label="i18n.t('settings.annotation.translate')"
        @update:value="updateAnnotationEnabled('translate', $event)"
      />
    </NFormItem>

    <NFormItem v-if="annotationsEnabled && annotation.translate.enabled" :label="i18n.t('settings.annotation.translateLanguage')">
      <NInput
        :value="annotation.translate.language"
        :placeholder="i18n.t('settings.annotation.languageHint')"
        :aria-label="i18n.t('settings.annotation.translateLanguage')"
        @update:value="updateAnnotationLanguage('translate', $event)"
      />
    </NFormItem>

    <div class="settings-subheading">{{ i18n.t('settings.annotation.styleTitle') }}</div>

    <NTabs :value="styleTarget" type="segment" size="small" justify-content="space-evenly" @update:value="updateStyleTarget">
      <NTab name="shared">{{ i18n.t('settings.annotation.styleScopeShared') }}</NTab>
      <NTab name="roman">{{ i18n.t('settings.annotation.styleScopeRoman') }}</NTab>
      <NTab name="translate">{{ i18n.t('settings.annotation.styleScopeTranslate') }}</NTab>
    </NTabs>

    <AnnotationStyleEditor :player="player" :settings="settings" :i18n="i18n" :target="styleTarget" :disabled="!annotationsEnabled" />

    <div class="section-actions">
      <NButton size="small" secondary @click="resetAnnotation">
        {{ i18n.t('settings.reset') }}
      </NButton>
    </div>
  </NForm>
</template>
