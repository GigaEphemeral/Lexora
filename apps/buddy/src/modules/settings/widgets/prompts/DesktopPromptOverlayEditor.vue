<script setup lang="ts">
import type { PromptOverlay, PromptOverlayInput, PromptPresetId } from '@buddy-shared/prompts/promptOverlay'
import type { BuddyLocale } from '@/i18n/buddyI18n'
import { PROMPT_PRESET_IDS } from '@buddy-shared/prompts/promptOverlay'
import { NAlert, NButton, NSelect, useMessage } from 'naive-ui'
import { computed, shallowRef, watch } from 'vue'
import { useBuddyI18n } from '@/i18n/buddyI18n'

const props = defineProps<{
  language: BuddyLocale
  overlay: PromptOverlay
  builtinSystem: string
  saveOverlay: (input: PromptOverlayInput) => Promise<void>
}>()

const emit = defineEmits<{ saved: [] }>()
const { t } = useBuddyI18n(() => props.language)
const message = useMessage()
const presetId = shallowRef<PromptPresetId>(props.overlay.presetId)
const customSystem = shallowRef(props.overlay.customSystem ?? props.builtinSystem)
const saving = shallowRef(false)

watch(() => props.overlay, (overlay) => {
  presetId.value = overlay.presetId
  customSystem.value = overlay.customSystem ?? props.builtinSystem
})

const presetOptions = computed(() => PROMPT_PRESET_IDS.map(id => ({
  label: t(`desktop.prompts.preset.${id}`),
  value: id,
})))

const dirty = computed(() => {
  if (presetId.value !== props.overlay.presetId)
    return true
  if (presetId.value !== 'custom')
    return false
  return (customSystem.value.trim() || undefined) !== (props.overlay.customSystem?.trim() || undefined)
})

async function save() {
  if (saving.value)
    return
  saving.value = true
  try {
    const input: PromptOverlayInput = presetId.value === 'custom'
      ? { presetId: 'custom', customSystem: customSystem.value.trim() || undefined }
      : { presetId: presetId.value }
    await props.saveOverlay(input)
    message.success(t('desktop.prompts.overlaySaved'))
    emit('saved')
  }
  catch {
    message.error(t('desktop.prompts.overlaySaveFailed'))
  }
  finally {
    saving.value = false
  }
}

function resetBuiltin() {
  presetId.value = 'builtin'
  customSystem.value = props.builtinSystem
}
</script>

<template>
  <section class="prompt-overlay grid gap-[0.75rem] mb-[1rem]" data-testid="prompt-overlay-editor">
    <NAlert type="warning" :show-icon="false">
      {{ t('desktop.prompts.overlayRisk') }}
    </NAlert>
    <div class="flex flex-wrap items-center gap-2">
      <label class="text-[0.75rem] text-muted">{{ t('desktop.prompts.presetLabel') }}</label>
      <NSelect v-model:value="presetId" size="small" class="min-w-[10rem] max-w-[16rem]" :options="presetOptions" :consistent-menu-width="false" />
      <NButton size="tiny" secondary :disabled="presetId === 'builtin' && !dirty" @click="resetBuiltin">
        {{ t('desktop.prompts.resetBuiltin') }}
      </NButton>
      <NButton size="small" type="primary" :loading="saving" :disabled="!dirty" @click="save">
        {{ t('desktop.prompts.saveOverlay') }}
      </NButton>
    </div>
    <textarea
      v-if="presetId === 'custom'"
      v-model="customSystem"
      class="prompt-overlay__editor w-full min-h-[12rem] resize-y rounded border border-[color:var(--buddy-border-subtle)] bg-transparent p-3 font-mono text-[0.78rem] leading-[1.55] ui-focus-ring"
      :aria-label="t('desktop.prompts.customEditor')"
      spellcheck="false"
    />
    <p v-else class="m-0 text-muted text-[0.7rem]">
      {{ t(`desktop.prompts.presetHint.${presetId}`) }}
    </p>
  </section>
</template>
