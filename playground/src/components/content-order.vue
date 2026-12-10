<script setup lang="ts">
import type { ListMode } from '@gondola-lyrics/player/lyric'
import type { useI18n } from '../composables/useI18n'

import { computed, nextTick, onMounted, onScopeDispose, ref, shallowRef, useId } from 'vue'

type ContentSlot = ListMode['config']['current']['content']['sort'][number]

const props = defineProps<{
  value: readonly ContentSlot[]
  i18n: ReturnType<typeof useI18n>
}>()
const emit = defineEmits<{
  'update:value': [value: ContentSlot[]]
}>()
const slots: readonly ContentSlot[] = ['roman', 'main', 'translate']
const order = computed(() => {
  const selected = new Set(props.value.filter((slot) => slots.includes(slot)))
  return [...selected, ...slots.filter((slot) => !selected.has(slot))]
})
const list = ref<HTMLOListElement>()
const hintId = useId()
const announcement = ref('')
const drag = shallowRef<{
  slot: ContentSlot
  pointerId: number
  offset: number
  top: number
  step: number
  original: ContentSlot[]
} | null>(null)

const move = (slot: ContentSlot, target: number) => {
  const source = order.value.indexOf(slot)
  if (source === target) {
    return
  }
  const next = [...order.value]
  next.splice(source, 1)
  next.splice(target, 0, slot)
  emit('update:value', next)
  announcement.value = props.i18n.t('settings.annotation.sortPosition', {
    name: props.i18n.t(`settings.annotation.${slot}`),
    position: target + 1,
    total: next.length,
  })
}

const startDrag = (event: PointerEvent, slot: ContentSlot) => {
  const element = list.value
  const button = event.currentTarget as HTMLButtonElement
  if (!element || !event.isPrimary || event.button !== 0 || drag.value) {
    return
  }
  event.preventDefault()
  button.focus({ preventScroll: true })
  const rect = button.getBoundingClientRect()
  const gap = parseFloat(getComputedStyle(element).rowGap) || 0
  drag.value = {
    slot,
    pointerId: event.pointerId,
    offset: event.clientY - rect.top,
    top: rect.top - element.getBoundingClientRect().top,
    step: rect.height + gap,
    original: [...order.value],
  }
  // Capture on the stationary list so moving a row cannot interrupt the drag.
  element.setPointerCapture(event.pointerId)
}

const updateDrag = (event: PointerEvent) => {
  const current = drag.value
  const element = list.value
  if (!current || !element || current.pointerId !== event.pointerId) {
    return
  }
  const top = Math.max(0, Math.min((order.value.length - 1) * current.step, event.clientY - element.getBoundingClientRect().top - current.offset))
  drag.value = { ...current, top }
  move(current.slot, Math.round(top / current.step))
}

const finishDrag = (cancel = false) => {
  const current = drag.value
  if (!current) {
    return
  }
  drag.value = null
  if (list.value?.hasPointerCapture(current.pointerId)) {
    list.value.releasePointerCapture(current.pointerId)
  }
  if (cancel) {
    emit('update:value', current.original)
    announcement.value = props.i18n.t('settings.annotation.sortCancelled')
  }
}

const cancelDrag = () => {
  finishDrag(true)
}

const endDrag = (event: PointerEvent) => {
  if (event.pointerId === drag.value?.pointerId) {
    updateDrag(event)
    finishDrag()
  }
}

const cancelWithEscape = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && drag.value) {
    event.preventDefault()
    cancelDrag()
  }
}

const handleKey = async (event: KeyboardEvent, slot: ContentSlot) => {
  if (drag.value) {
    return
  }
  let target = order.value.indexOf(slot)
  switch (event.key) {
    case 'ArrowUp':
      target--
      break
    case 'ArrowDown':
      target++
      break
    case 'Home':
      target = 0
      break
    case 'End':
      target = order.value.length - 1
      break
    default:
      return
  }
  event.preventDefault()
  target = Math.max(0, Math.min(order.value.length - 1, target))
  move(slot, target)
  await nextTick()
  list.value?.children[target]?.querySelector('button')?.focus({ preventScroll: true })
}

onMounted(() => {
  window.addEventListener('blur', cancelDrag)
  window.addEventListener('keydown', cancelWithEscape)
})
onScopeDispose(() => {
  cancelDrag()
  window.removeEventListener('blur', cancelDrag)
  window.removeEventListener('keydown', cancelWithEscape)
})
</script>

<template>
  <div class="content-order">
    <ol
      ref="list"
      class="order-list"
      :aria-label="i18n.t('settings.annotation.sort')"
      @pointermove="updateDrag"
      @pointerup="endDrag"
      @pointercancel="cancelDrag"
      @lostpointercapture="cancelDrag"
    >
      <li v-for="(slot, index) in order" :key="slot" :class="{ dragging: drag?.slot === slot }">
        <button
          type="button"
          class="order-item"
          :style="drag?.slot === slot ? { transform: `translateY(${drag.top - index * drag.step}px)` } : undefined"
          :aria-label="
            i18n.t('settings.annotation.sortPosition', { name: i18n.t(`settings.annotation.${slot}`), position: index + 1, total: order.length })
          "
          :aria-describedby="hintId"
          aria-keyshortcuts="ArrowUp ArrowDown Home End"
          @pointerdown="startDrag($event, slot)"
          @keydown="handleKey($event, slot)"
          @dragstart.prevent
        >
          <svg class="grip" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="3" r="1.2" />
            <circle cx="11" cy="3" r="1.2" />
            <circle cx="5" cy="8" r="1.2" />
            <circle cx="11" cy="8" r="1.2" />
            <circle cx="5" cy="13" r="1.2" />
            <circle cx="11" cy="13" r="1.2" />
          </svg>
          <span>{{ i18n.t(`settings.annotation.${slot}`) }}</span>
          <span class="position" aria-hidden="true">{{ index + 1 }}</span>
        </button>
      </li>
    </ol>
    <div :id="hintId" class="field-hint">{{ i18n.t('settings.annotation.sortHint') }}</div>
    <span class="order-status" role="status">{{ announcement }}</span>
  </div>
</template>

<style scoped lang="scss">
.content-order {
  width: 100%;
}

.order-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;

  > li {
    position: relative;
    border-radius: 6px;

    &.dragging {
      z-index: 1;
      background: color-mix(in srgb, var(--primary) 8%, var(--surface));
      outline: 1px dashed var(--line);
    }
  }
}

.order-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 38px;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  text-align: start;
  cursor: grab;
  touch-action: none;
  user-select: none;

  &:hover {
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 5%, var(--surface));
  }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 2px;
  }

  .dragging & {
    border-color: var(--primary);
    box-shadow: 0 4px 12px #17364f26;
    cursor: grabbing;
  }
}

.grip,
.position {
  flex: none;
  color: var(--muted);
}

.position {
  margin-inline-start: auto;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.order-status {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
