<script setup lang="ts">
import type { ListMode } from '@gondola-lyrics/player/lyric'
import type { useI18n } from '../../../composables/useI18n'
import type { usePlayer } from '../../../composables/usePlayer'
import type { useSettings } from '../../../composables/useSettings'

import { NButton, NCollapse, NCollapseItem, NForm, NFormItem, NInput, NInputNumber, NSelect, NSwitch } from 'naive-ui'
import { computed } from 'vue'

type ListScrollLeadMode = ListMode['config']['current']['scroll']['lead']['mode']
type ListScrollLeadGateMode = ListMode['config']['current']['scroll']['lead']['gate']
type ListScrollDriverMode = ListMode['config']['current']['scroll']['animation']['driver']['mode']
type ListScrollSpringRetargetMode = ListMode['config']['current']['scroll']['animation']['driver']['spring']['retarget']
type ListScrollScheduleMode = ListMode['config']['current']['scroll']['animation']['schedule']['mode']
type ListScrollCascadeOrigin = ListMode['config']['current']['scroll']['animation']['schedule']['cascade']['origin']
type SpringAdaptiveNumberField = 'minGap' | 'maxGap' | 'minResponse' | 'maxResponse' | 'minDampingRatio' | 'maxDampingRatio'

const props = defineProps<{
  player: ReturnType<typeof usePlayer>
  settings: ReturnType<typeof useSettings>
  i18n: ReturnType<typeof useI18n>
}>()

const scroll = computed(() => {
  return props.settings.listConfig.value.scroll
})

const scrollConfig = computed(() => {
  return props.player.list.config.scope('scroll')
})

const scrollAnimation = computed(() => {
  return scroll.value.animation
})

const scrollAnimationConfig = computed(() => {
  return scrollConfig.value.scope('animation')
})

const scrollLead = computed(() => {
  return scroll.value.lead
})

const scrollLeadMode = computed<ListScrollLeadMode>(() => {
  const mode = scrollLead.value.mode
  return mode === 'fixed' || mode === 'auto' ? mode : 'none'
})

const scrollLeadGate = computed<ListScrollLeadGateMode>(() => {
  const gate = scrollLead.value.gate
  return gate === 'lock' || gate === 'motion' ? gate : 'none'
})

const scrollLeadModes = computed(() => {
  return (['none', 'fixed', 'auto'] as const).map((mode) => {
    return { value: mode, label: props.i18n.t(`settings.scrollLead.${mode}`) }
  })
})

const scrollLeadGates = computed(() => {
  return [
    { value: 'none', label: props.i18n.t('settings.scrollLead.gateNone') },
    { value: 'lock', label: props.i18n.t('settings.scrollLead.gateLock') },
    { value: 'motion', label: props.i18n.t('settings.scrollLead.gateMotion') },
  ]
})

const scrollDriverMode = computed<ListScrollDriverMode>(() => {
  return scrollAnimation.value.driver.mode === 'spring' ? 'spring' : 'transition'
})

const springAdaptive = computed(() => {
  return scrollAnimation.value.driver.spring.adaptive
})

const springRetarget = computed<ListScrollSpringRetargetMode>(() => {
  return scrollAnimation.value.driver.spring.retarget === 'batch' ? 'batch' : 'continuous'
})

const springRetargetModes = computed(() => {
  return [
    { value: 'continuous', label: props.i18n.t('settings.scrollAnimation.retargetContinuous') },
    { value: 'batch', label: props.i18n.t('settings.scrollAnimation.retargetBatch') },
  ]
})

const springCompress = computed(() => {
  return scrollAnimation.value.driver.spring.compress
})

const scrollDrivers = computed(() => {
  return (['transition', 'spring'] as const).map((mode) => {
    return { value: mode, label: props.i18n.t(`settings.scrollAnimation.${mode}`) }
  })
})

const scrollScheduleMode = computed<ListScrollScheduleMode>(() => {
  const mode = scrollAnimation.value.schedule.mode
  return mode === 'ripple' || mode === 'cascade' ? mode : 'uniform'
})

const scrollSchedule = computed(() => {
  return scrollAnimation.value.schedule[scrollScheduleMode.value]
})

const scrollStagger = computed(() => {
  const mode = scrollScheduleMode.value
  return mode === 'uniform' ? undefined : scrollAnimation.value.schedule[mode]
})

const scrollCascade = computed(() => {
  return scrollScheduleMode.value === 'cascade' ? scrollAnimation.value.schedule.cascade : undefined
})

const scrollCascadeOrigin = computed<ListScrollCascadeOrigin>(() => {
  return scrollAnimation.value.schedule.cascade.origin === 'viewport' ? 'viewport' : 'anchor'
})

const scrollCascadeOrigins = computed(() => {
  return [
    { value: 'anchor', label: props.i18n.t('settings.scrollAnimation.cascadeAnchor') },
    { value: 'viewport', label: props.i18n.t('settings.scrollAnimation.cascadeViewport') },
  ]
})

const scrollRangeDisabled = computed(() => {
  return !scrollAnimation.value.enabled || (scrollCascade.value !== undefined && !scrollCascade.value.bounded)
})

const scrollSchedules = computed(() => {
  return (['uniform', 'ripple', 'cascade'] as const).map((mode) => {
    return { value: mode, label: props.i18n.t(`settings.scrollAnimation.${mode}`) }
  })
})

const isFiniteNumber = (value: number | null): value is number => {
  return value !== null && Number.isFinite(value)
}

const updateFollow = (value: boolean) => {
  scrollConfig.value.merge('follow', value)
}

const updateAnchor = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollConfig.value.merge('anchor', value)
  }
}

const updateScrollLeadMode = (value: unknown) => {
  if (value === 'none' || value === 'fixed' || value === 'auto') {
    scrollConfig.value.merge('lead.mode', value)
  }
}

const updateScrollLeadNumber = (field: 'time' | 'backoff', value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollConfig.value.merge(`lead.${field}`, value)
  }
}

const updateScrollLeadGate = (value: unknown) => {
  if (value === 'none' || value === 'lock' || value === 'motion') {
    scrollConfig.value.merge('lead.gate', value)
  }
}

const updateAutoResume = (value: boolean) => {
  scrollConfig.value.merge('resume.enabled', value)
}

const updateResumeDelay = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollConfig.value.merge('resume.delay', value)
  }
}

const updateScrollAnimation = (enabled: boolean) => {
  scrollAnimationConfig.value.merge('enabled', enabled)
}

const updateScrollDriver = (value: unknown) => {
  if (value === 'transition' || value === 'spring') {
    scrollAnimationConfig.value.merge('driver.mode', value)
  }
}

const updateScrollDuration = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge('driver.transition.duration', value)
  }
}

const updateScrollEasing = (value: string) => {
  scrollAnimationConfig.value.merge('driver.transition.easing', value)
}

const updateScrollSpringResponse = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge('driver.spring.response', value)
  }
}

const updateScrollSpringDampingRatio = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge('driver.spring.dampingRatio', value)
  }
}

const updateScrollSpringAdaptive = (enabled: boolean) => {
  scrollAnimationConfig.value.merge('driver.spring.adaptive.enabled', enabled)
}

const updateScrollSpringAdaptiveNumber = (field: SpringAdaptiveNumberField, value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge(`driver.spring.adaptive.${field}`, value)
  }
}

const updateScrollSpringRetarget = (value: unknown) => {
  if (value === 'continuous' || value === 'batch') {
    scrollAnimationConfig.value.merge('driver.spring.retarget', value)
  }
}

const updateScrollSpringCompress = (enabled: boolean) => {
  scrollAnimationConfig.value.merge('driver.spring.compress.enabled', enabled)
}

const updateScrollSpringCompressMinDuration = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge('driver.spring.compress.minDuration', value)
  }
}

const updateScrollSpringCompressCancelStagger = (enabled: boolean) => {
  scrollAnimationConfig.value.merge('driver.spring.compress.cancelStagger', enabled)
}

const updateScrollSchedule = (value: unknown) => {
  if (value === 'uniform' || value === 'ripple' || value === 'cascade') {
    scrollAnimationConfig.value.merge('schedule.mode', value)
  }
}

const updateScrollDelay = (value: number | null) => {
  if (isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge(`schedule.${scrollScheduleMode.value}.delay`, value)
  }
}

const updateScrollStagger = (field: 'range' | 'step', value: number | null) => {
  const mode = scrollScheduleMode.value
  if (mode !== 'uniform' && isFiniteNumber(value)) {
    scrollAnimationConfig.value.merge(`schedule.${mode}.${field}`, value)
  }
}

const updateScrollCascadeOrigin = (value: unknown) => {
  if (value === 'anchor' || value === 'viewport') {
    scrollAnimationConfig.value.merge('schedule.cascade.origin', value)
  }
}

const updateScrollCascadeBounded = (bounded: boolean) => {
  scrollAnimationConfig.value.merge('schedule.cascade.bounded', bounded)
}
</script>

<template>
  <NCollapse :default-expanded-names="['follow', 'animation']">
    <NCollapseItem name="follow" :title="i18n.t('settings.scroll.followTitle')">
      <NForm label-placement="top" size="small">
        <div class="field-pair">
          <NFormItem :label="i18n.t('settings.follow')">
            <NSwitch :value="scroll.follow" :aria-label="i18n.t('settings.follow')" @update:value="updateFollow" />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.anchor')">
            <NInputNumber :value="scroll.anchor" :min="0" :max="100" :aria-label="i18n.t('settings.anchor')" @update:value="updateAnchor" />
          </NFormItem>
        </div>

        <NFormItem :label="i18n.t('settings.scrollLead.mode')">
          <NSelect
            :value="scrollLeadMode"
            :options="scrollLeadModes"
            :disabled="!scroll.follow"
            :aria-label="i18n.t('settings.scrollLead.mode')"
            @update:value="updateScrollLeadMode"
          />
        </NFormItem>

        <template v-if="scrollLeadMode !== 'none'">
          <div v-if="scrollLeadMode === 'fixed'" class="field-pair">
            <NFormItem :label="i18n.t('settings.scrollLead.time')">
              <NInputNumber
                :value="scrollLead.time"
                :disabled="!scroll.follow"
                :min="0"
                :step="50"
                :precision="0"
                :aria-label="i18n.t('settings.scrollLead.time')"
                @update:value="updateScrollLeadNumber('time', $event)"
              />
            </NFormItem>
            <NFormItem :label="i18n.t('settings.scrollLead.backoff')">
              <NInputNumber
                :value="scrollLead.backoff"
                :disabled="!scroll.follow"
                :min="0"
                :step="50"
                :precision="0"
                :aria-label="i18n.t('settings.scrollLead.backoff')"
                @update:value="updateScrollLeadNumber('backoff', $event)"
              />
            </NFormItem>
          </div>
          <NFormItem v-else :label="i18n.t('settings.scrollLead.backoff')">
            <NInputNumber
              :value="scrollLead.backoff"
              :disabled="!scroll.follow"
              :min="0"
              :step="50"
              :precision="0"
              :aria-label="i18n.t('settings.scrollLead.backoff')"
              @update:value="updateScrollLeadNumber('backoff', $event)"
            />
          </NFormItem>
          <NFormItem :label="i18n.t('settings.scrollLead.gate')">
            <NSelect
              :value="scrollLeadGate"
              :options="scrollLeadGates"
              :disabled="!scroll.follow"
              :aria-label="i18n.t('settings.scrollLead.gate')"
              @update:value="updateScrollLeadGate"
            />
          </NFormItem>
        </template>

        <NFormItem :label="i18n.t('settings.autoResume')">
          <NSwitch :value="scroll.resume.enabled" :aria-label="i18n.t('settings.autoResume')" @update:value="updateAutoResume" />
        </NFormItem>
        <NFormItem v-if="scroll.resume.enabled" :label="i18n.t('settings.resumeDelay')">
          <NInputNumber
            :value="scroll.resume.delay"
            :min="0"
            :step="250"
            :aria-label="i18n.t('settings.resumeDelay')"
            @update:value="updateResumeDelay"
          />
        </NFormItem>

        <NButton size="small" secondary @click="settings.reset('scrollFollow')">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>

    <NCollapseItem name="animation" :title="i18n.t('settings.scrollAnimation.title')">
      <NForm label-placement="top" size="small">
        <NFormItem :label="i18n.t('settings.scrollAnimation.enabled')">
          <NSwitch :value="scrollAnimation.enabled" :aria-label="i18n.t('settings.scrollAnimation.enabled')" @update:value="updateScrollAnimation" />
        </NFormItem>

        <NFormItem :label="i18n.t('settings.scrollAnimation.driver')">
          <NSelect
            :value="scrollDriverMode"
            :options="scrollDrivers"
            :disabled="!scrollAnimation.enabled"
            :aria-label="i18n.t('settings.scrollAnimation.driver')"
            @update:value="updateScrollDriver"
          />
        </NFormItem>

        <div :key="scrollDriverMode">
          <template v-if="scrollDriverMode === 'transition'">
            <NFormItem :label="i18n.t('settings.scrollAnimation.duration')">
              <NInputNumber
                :value="scrollAnimation.driver.transition.duration"
                :disabled="!scrollAnimation.enabled"
                :min="0"
                :step="50"
                :precision="0"
                :aria-label="i18n.t('settings.scrollAnimation.duration')"
                @update:value="updateScrollDuration"
              />
            </NFormItem>

            <NFormItem :label="i18n.t('settings.scrollAnimation.easing')">
              <NInput
                :value="scrollAnimation.driver.transition.easing"
                :disabled="!scrollAnimation.enabled"
                :aria-label="i18n.t('settings.scrollAnimation.easing')"
                placeholder="ease"
                @update:value="updateScrollEasing"
              />
            </NFormItem>
          </template>

          <template v-else>
            <div class="field-pair">
              <NFormItem :label="i18n.t('settings.scrollAnimation.response')">
                <NInputNumber
                  :value="scrollAnimation.driver.spring.response"
                  :disabled="!scrollAnimation.enabled"
                  :min="10"
                  :step="50"
                  :precision="0"
                  :aria-label="i18n.t('settings.scrollAnimation.response')"
                  @update:value="updateScrollSpringResponse"
                />
              </NFormItem>
              <NFormItem :label="i18n.t('settings.scrollAnimation.dampingRatio')">
                <NInputNumber
                  :value="scrollAnimation.driver.spring.dampingRatio"
                  :disabled="!scrollAnimation.enabled"
                  :min="0.1"
                  :step="0.05"
                  :aria-label="i18n.t('settings.scrollAnimation.dampingRatio')"
                  @update:value="updateScrollSpringDampingRatio"
                />
              </NFormItem>
            </div>
            <NFormItem :label="i18n.t('settings.scrollAnimation.adaptive')">
              <NSwitch
                :value="springAdaptive.enabled"
                :disabled="!scrollAnimation.enabled"
                :aria-label="i18n.t('settings.scrollAnimation.adaptive')"
                @update:value="updateScrollSpringAdaptive"
              />
            </NFormItem>
            <template v-if="springAdaptive.enabled">
              <div class="field-pair">
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMinGap')">
                  <NInputNumber
                    :value="springAdaptive.minGap"
                    :disabled="!scrollAnimation.enabled"
                    :min="0"
                    :step="50"
                    :precision="0"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMinGap')"
                    @update:value="updateScrollSpringAdaptiveNumber('minGap', $event)"
                  />
                </NFormItem>
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMaxGap')">
                  <NInputNumber
                    :value="springAdaptive.maxGap"
                    :disabled="!scrollAnimation.enabled"
                    :min="0"
                    :step="50"
                    :precision="0"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMaxGap')"
                    @update:value="updateScrollSpringAdaptiveNumber('maxGap', $event)"
                  />
                </NFormItem>
              </div>
              <div class="field-pair">
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMinResponse')">
                  <NInputNumber
                    :value="springAdaptive.minResponse"
                    :disabled="!scrollAnimation.enabled"
                    :min="10"
                    :step="20"
                    :precision="0"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMinResponse')"
                    @update:value="updateScrollSpringAdaptiveNumber('minResponse', $event)"
                  />
                </NFormItem>
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMaxResponse')">
                  <NInputNumber
                    :value="springAdaptive.maxResponse"
                    :disabled="!scrollAnimation.enabled"
                    :min="10"
                    :step="20"
                    :precision="0"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMaxResponse')"
                    @update:value="updateScrollSpringAdaptiveNumber('maxResponse', $event)"
                  />
                </NFormItem>
              </div>
              <div class="field-pair">
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMinDampingRatio')">
                  <NInputNumber
                    :value="springAdaptive.minDampingRatio"
                    :disabled="!scrollAnimation.enabled"
                    :min="0.1"
                    :step="0.02"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMinDampingRatio')"
                    @update:value="updateScrollSpringAdaptiveNumber('minDampingRatio', $event)"
                  />
                </NFormItem>
                <NFormItem :label="i18n.t('settings.scrollAnimation.adaptiveMaxDampingRatio')">
                  <NInputNumber
                    :value="springAdaptive.maxDampingRatio"
                    :disabled="!scrollAnimation.enabled"
                    :min="0.1"
                    :step="0.02"
                    :aria-label="i18n.t('settings.scrollAnimation.adaptiveMaxDampingRatio')"
                    @update:value="updateScrollSpringAdaptiveNumber('maxDampingRatio', $event)"
                  />
                </NFormItem>
              </div>
            </template>
            <NFormItem :label="i18n.t('settings.scrollAnimation.retarget')">
              <NSelect
                :value="springRetarget"
                :options="springRetargetModes"
                :disabled="!scrollAnimation.enabled"
                :aria-label="i18n.t('settings.scrollAnimation.retarget')"
                @update:value="updateScrollSpringRetarget"
              />
            </NFormItem>
            <NFormItem :label="i18n.t('settings.scrollAnimation.compress')">
              <NSwitch
                :value="springCompress.enabled"
                :disabled="!scrollAnimation.enabled"
                :aria-label="i18n.t('settings.scrollAnimation.compress')"
                @update:value="updateScrollSpringCompress"
              />
            </NFormItem>
            <template v-if="springCompress.enabled">
              <div class="field-pair">
                <NFormItem :label="i18n.t('settings.scrollAnimation.compressMinDuration')">
                  <NInputNumber
                    :value="springCompress.minDuration"
                    :disabled="!scrollAnimation.enabled"
                    :min="10"
                    :step="20"
                    :precision="0"
                    :aria-label="i18n.t('settings.scrollAnimation.compressMinDuration')"
                    @update:value="updateScrollSpringCompressMinDuration"
                  />
                </NFormItem>
                <NFormItem :label="i18n.t('settings.scrollAnimation.compressCancelStagger')">
                  <NSwitch
                    :value="springCompress.cancelStagger"
                    :disabled="!scrollAnimation.enabled"
                    :aria-label="i18n.t('settings.scrollAnimation.compressCancelStagger')"
                    @update:value="updateScrollSpringCompressCancelStagger"
                  />
                </NFormItem>
              </div>
            </template>
          </template>
        </div>

        <NFormItem :label="i18n.t('settings.scrollAnimation.mode')">
          <NSelect
            :value="scrollScheduleMode"
            :options="scrollSchedules"
            :disabled="!scrollAnimation.enabled"
            :aria-label="i18n.t('settings.scrollAnimation.mode')"
            @update:value="updateScrollSchedule"
          />
        </NFormItem>

        <div :key="scrollScheduleMode">
          <NFormItem :label="i18n.t('settings.scrollAnimation.delay')">
            <NInputNumber
              :value="scrollSchedule.delay"
              :disabled="!scrollAnimation.enabled"
              :min="0"
              :step="20"
              :precision="0"
              :aria-label="i18n.t('settings.scrollAnimation.delay')"
              @update:value="updateScrollDelay"
            />
          </NFormItem>

          <template v-if="scrollStagger">
            <template v-if="scrollCascade">
              <NFormItem :label="i18n.t('settings.scrollAnimation.cascadeOrigin')">
                <NSelect
                  :value="scrollCascadeOrigin"
                  :options="scrollCascadeOrigins"
                  :disabled="!scrollAnimation.enabled"
                  :aria-label="i18n.t('settings.scrollAnimation.cascadeOrigin')"
                  @update:value="updateScrollCascadeOrigin"
                />
              </NFormItem>

              <NFormItem :label="i18n.t('settings.scrollAnimation.cascadeBounded')">
                <NSwitch
                  :value="scrollCascade.bounded"
                  :disabled="!scrollAnimation.enabled"
                  :aria-label="i18n.t('settings.scrollAnimation.cascadeBounded')"
                  @update:value="updateScrollCascadeBounded"
                />
              </NFormItem>
            </template>

            <div class="field-pair">
              <NFormItem :label="i18n.t('settings.scrollAnimation.range')">
                <NInputNumber
                  :value="scrollStagger.range"
                  :disabled="scrollRangeDisabled"
                  :min="0"
                  :precision="0"
                  :aria-label="i18n.t('settings.scrollAnimation.range')"
                  @update:value="updateScrollStagger('range', $event)"
                />
              </NFormItem>
              <NFormItem :label="i18n.t('settings.scrollAnimation.step')">
                <NInputNumber
                  :value="scrollStagger.step"
                  :disabled="!scrollAnimation.enabled"
                  :min="0"
                  :step="10"
                  :precision="0"
                  :aria-label="i18n.t('settings.scrollAnimation.step')"
                  @update:value="updateScrollStagger('step', $event)"
                />
              </NFormItem>
            </div>
          </template>
        </div>

        <NButton size="small" secondary @click="scrollAnimationConfig.reset()">
          {{ i18n.t('settings.reset') }}
        </NButton>
      </NForm>
    </NCollapseItem>
  </NCollapse>
</template>
