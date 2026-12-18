<script setup lang="ts">
import type { Component } from 'vue'
import type { useI18n } from '../../composables/useI18n'
import type { usePlayer } from '../../composables/usePlayer'
import type { useSettings } from '../../composables/useSettings'

import { NButton, NTab, NTabs } from 'naive-ui'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'

import ContentSettings from './settings/content-settings.vue'
import InteractionSettings from './settings/interaction-settings.vue'
import PlaybackSettings from './settings/playback-settings.vue'
import ScrollSettings from './settings/scroll-settings.vue'
import VisualSettings from './settings/visual-settings.vue'

const DOMAINS = ['playback', 'content', 'visual', 'scroll', 'interaction'] as const
type SettingsDomain = (typeof DOMAINS)[number]

const DOMAIN_COMPONENTS: Record<SettingsDomain, Component> = {
  playback: PlaybackSettings,
  content: ContentSettings,
  visual: VisualSettings,
  scroll: ScrollSettings,
  interaction: InteractionSettings,
}

defineProps<{
  player: ReturnType<typeof usePlayer>
  settings: ReturnType<typeof useSettings>
  i18n: ReturnType<typeof useI18n>
}>()

const activeDomain = ref<SettingsDomain>('content')
const body = useTemplateRef<HTMLElement>('body')

const currentComponent = computed(() => {
  return DOMAIN_COMPONENTS[activeDomain.value]
})

watch(activeDomain, () => {
  if (body.value) {
    body.value.scrollTop = 0
  }
})

const updateDomain = (value: string | number) => {
  if (DOMAINS.includes(value as SettingsDomain)) {
    activeDomain.value = value as SettingsDomain
  }
}

const navigate = async (event: KeyboardEvent, name: SettingsDomain) => {
  let target = DOMAINS.indexOf(name)

  switch (event.key) {
    case 'ArrowRight':
      target = (target + 1) % DOMAINS.length
      break
    case 'ArrowLeft':
      target = (target + DOMAINS.length - 1) % DOMAINS.length
      break
    case 'Home':
      target = 0
      break
    case 'End':
      target = DOMAINS.length - 1
      break
    case 'Enter':
    case ' ':
      break
    default:
      return
  }

  event.preventDefault()
  activeDomain.value = DOMAINS[target]!
  await nextTick()
  document.getElementById(`settings-domain-tab-${activeDomain.value}`)?.focus()
}

const tabProps = (name: SettingsDomain) => {
  return {
    id: `settings-domain-tab-${name}`,
    role: 'tab',
    tabindex: activeDomain.value === name ? 0 : -1,
    'aria-selected': activeDomain.value === name,
    'aria-controls': `settings-domain-panel-${name}`,
    onKeydown: (event: KeyboardEvent) => {
      void navigate(event, name)
    },
  }
}
</script>

<template>
  <div class="settings-panel">
    <div class="settings-nav">
      <NTabs
        :value="activeDomain"
        type="segment"
        size="small"
        role="tablist"
        :aria-label="i18n.t('settings.domains.nav')"
        justify-content="space-evenly"
        @update:value="updateDomain"
      >
        <NTab v-for="domain in DOMAINS" :key="domain" :name="domain" v-bind="tabProps(domain)">
          {{ i18n.t(`settings.domains.${domain}`) }}
        </NTab>
      </NTabs>
    </div>

    <div
      :id="`settings-domain-panel-${activeDomain}`"
      ref="body"
      class="settings-body"
      role="tabpanel"
      :aria-labelledby="`settings-domain-tab-${activeDomain}`"
    >
      <KeepAlive>
        <component :is="currentComponent" :player="player" :settings="settings" :i18n="i18n" />
      </KeepAlive>
    </div>

    <footer class="settings-footer">
      <NButton size="small" quaternary @click="settings.reset('all')">
        {{ i18n.t('settings.resetAll') }}
      </NButton>
    </footer>
  </div>
</template>

<style scoped lang="scss">
.settings-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.settings-nav {
  flex: none;
  padding: 8px 16px 4px;
  background: var(--surface);
}

.settings-body {
  flex: 1;
  min-height: 0;
  padding: 14px 18px 20px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

.settings-footer {
  display: flex;
  justify-content: flex-end;
  flex: none;
  padding: 8px 16px;
  border-top: 1px solid var(--line);
  background: var(--surface);
}
</style>
