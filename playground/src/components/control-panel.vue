<script setup lang="ts">
import type { useI18n } from '../composables/useI18n'
import type { usePlayer } from '../composables/usePlayer'
import type { useSettings } from '../composables/useSettings'

import { NTab, NTabs } from 'naive-ui'
import { nextTick, ref, watch } from 'vue'

import AudioPanel from './panels/audio-panel.vue'
import LyricPanel from './panels/lyric-panel.vue'
import SettingsPanel from './panels/settings-panel.vue'

defineProps<{
  player: ReturnType<typeof usePlayer>
  settings: ReturnType<typeof useSettings>
  i18n: ReturnType<typeof useI18n>
}>()
const tab = defineModel<string>('tab', { required: true })
const settingsMounted = ref(tab.value === 'settings')

watch(tab, (value) => {
  settingsMounted.value ||= value === 'settings'
})

const TABS = ['resources', 'settings'] as const
type PanelTab = (typeof TABS)[number]

const navigate = async (event: KeyboardEvent, name: PanelTab) => {
  let target = TABS.indexOf(name)

  switch (event.key) {
    case 'ArrowRight':
      target = (target + 1) % TABS.length
      break
    case 'ArrowLeft':
      target = (target + TABS.length - 1) % TABS.length
      break
    case 'Home':
      target = 0
      break
    case 'End':
      target = TABS.length - 1
      break
    case 'Enter':
    case ' ':
      break
    default:
      return
  }

  event.preventDefault()
  tab.value = TABS[target]!
  // Wait for the roving tab index to update before moving focus.
  await nextTick()
  document.getElementById(`panel-tab-${tab.value}`)?.focus()
}

const tabProps = (name: PanelTab) => {
  return {
    id: `panel-tab-${name}`,
    role: 'tab',
    tabindex: tab.value === name ? 0 : -1,
    'aria-selected': tab.value === name,
    'aria-controls': `panel-content-${name}`,
    onKeydown: (event: KeyboardEvent) => {
      void navigate(event, name)
    },
  }
}
</script>

<template>
  <div class="control-panel">
    <NTabs
      :value="tab"
      type="segment"
      size="small"
      role="tablist"
      :aria-label="i18n.t('app.panel')"
      justify-content="space-evenly"
      @update:value="tab = $event"
    >
      <NTab v-for="name in TABS" :key="name" :name="name" v-bind="tabProps(name)">{{ i18n.t(`tabs.${name}`) }}</NTab>
    </NTabs>
    <div class="panel-pages">
      <div
        id="panel-content-resources"
        class="panel-content"
        :class="{ active: tab === 'resources' }"
        :inert="tab !== 'resources'"
        :aria-hidden="tab !== 'resources'"
        role="tabpanel"
        aria-labelledby="panel-tab-resources"
      >
        <AudioPanel :player="player" :i18n="i18n" />
        <LyricPanel :player="player" :i18n="i18n" />
      </div>
      <div
        v-if="settingsMounted"
        id="panel-content-settings"
        class="panel-content panel-content-settings"
        :class="{ active: tab === 'settings' }"
        :inert="tab !== 'settings'"
        :aria-hidden="tab !== 'settings'"
        role="tabpanel"
        aria-labelledby="panel-tab-settings"
      >
        <SettingsPanel :player="player" :settings="settings" :i18n="i18n" />
      </div>
    </div>
  </div>
</template>
