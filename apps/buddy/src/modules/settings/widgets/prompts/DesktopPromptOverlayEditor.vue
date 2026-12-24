<script setup lang="ts">
import type { PromptOverlay, PromptOverlayInput } from '@buddy-shared/prompts/promptOverlay'
import type { BuddyLocale } from '@/i18n/buddyI18n'
import { BUILTIN_PROMPT_PRESET_ID, CUSTOM_PROMPT_NAME_MAX_LENGTH, customPromptNameSchema } from '@buddy-shared/prompts/promptOverlay'
import { NAlert, NButton, NInput, NSelect, useMessage } from 'naive-ui'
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
const presetId = shallowRef(props.overlay.presetId)
const customPrompts = shallowRef<Record<string, string>>({ ...props.overlay.customPrompts })
const adding = shallowRef(false)
const draftName = shallowRef('')
const saving = shallowRef(false)

watch(() => props.overlay, (overlay) => {
  presetId.value = overlay.presetId
  customPrompts.value = { ...overlay.customPrompts }
  adding.value = false
  draftName.value = ''
})

const customNames = computed(() => Object.keys(customPrompts.value))

const presetOptions = computed(() => [
  { label: t('desktop.prompts.preset.builtin'), value: BUILTIN_PROMPT_PRESET_ID },
  ...customNames.value.map(name => ({ label: name, value: name })),
])

const trimmedDraftName = computed(() => draftName.value.trim())

const nameError = computed(() => {
  if (!trimmedDraftName.value)
    return t('desktop.prompts.customNameRequired')
  if (!customPromptNameSchema.safeParse(trimmedDraftName.value).success)
    return t('desktop.prompts.customNameInvalid', { max: CUSTOM_PROMPT_NAME_MAX_LENGTH })
  if (Object.hasOwn(customPrompts.value, trimmedDraftName.value))
    return t('desktop.prompts.customNameDuplicate')
  return ''
})

const selectedText = computed({
  get: () => customPrompts.value[presetId.value] ?? '',
  set: (value: string) => {
    customPrompts.value = { ...customPrompts.value, [presetId.value]: value }
  },
})

const builtinSelected = computed(() => presetId.value === BUILTIN_PROMPT_PRESET_ID)

const normalizedCustomPrompts = computed(() => normalizeCustomPrompts(customPrompts.value))
const normalizedSavedPrompts = computed(() => normalizeCustomPrompts(props.overlay.customPrompts))

const dirty = computed(() => {
  if (presetId.value !== props.overlay.presetId)
    return true
  return JSON.stringify(normalizedCustomPrompts.value) !== JSON.stringify(normalizedSavedPrompts.value)
})

const canSave = computed(() => {
  if (!dirty.value)
    return false
  return builtinSelected.value || selectedText.value.trim().length > 0
})

function normalizeCustomPrompts(prompts: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(prompts)
      .map(([name, text]) => [name.trim(), text.trim()] as const)
      .filter(([, text]) => text.length > 0)
      .sort(([left], [right]) => left.localeCompare(right)),
  )
}

function startAdd() {
  adding.value = true
  draftName.value = ''
}

function cancelAdd() {
  adding.value = false
  draftName.value = ''
}

function confirmAdd() {
  if (nameError.value)
    return
  const name = trimmedDraftName.value
  customPrompts.value = { ...customPrompts.value, [name]: '' }
  presetId.value = name
  cancelAdd()
}

function removeSelected() {
  if (builtinSelected.value)
    return
  const next = { ...customPrompts.value }
  delete next[presetId.value]
  customPrompts.value = next
  presetId.value = BUILTIN_PROMPT_PRESET_ID
}

async function save() {
  if (saving.value || !canSave.value)
    return
  saving.value = true
  try {
    const input: PromptOverlayInput = {
      presetId: presetId.value,
      customPrompts: normalizedCustomPrompts.value,
    }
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
</script>

<template>
  <section class="prompt-overlay grid gap-[0.75rem] mb-[1rem]" data-testid="prompt-overlay-editor">
    <NAlert type="warning" :show-icon="false">
      {{ t('desktop.prompts.overlayRisk') }}
    </NAlert>
    <div class="flex flex-wrap items-center gap-2">
      <label class="text-[0.75rem] text-muted">
        <span class="sr-only">{{ t('desktop.prompts.presetLabel') }}</span>
      </label>
      <NSelect v-model:value="presetId" :aria-label="t('desktop.prompts.presetLabel')" size="small" class="min-w-[10rem] max-w-[16rem]" :options="presetOptions" :consistent-menu-width="false" />
      <NButton size="small" secondary :disabled="adding" @click="startAdd">
        {{ t('desktop.prompts.addCustom') }}
      </NButton>
      <NButton v-if="!builtinSelected" size="small" secondary type="error" @click="removeSelected">
        {{ t('desktop.prompts.deleteCustom') }}
      </NButton>
      <NButton size="small" type="primary" :loading="saving" :disabled="!canSave" @click="save">
        {{ t('desktop.prompts.saveOverlay') }}
      </NButton>
    </div>
    <div v-if="adding" class="flex flex-wrap items-end gap-2">
      <label class="prompt-overlay__name-field flex flex-col gap-1 text-[0.75rem] text-muted">
        <span>{{ t('desktop.prompts.customNameLabel') }}</span>
        <NInput
          v-model:value="draftName"
          size="small"
          class="min-w-[12rem] max-w-[18rem]"
          :maxlength="CUSTOM_PROMPT_NAME_MAX_LENGTH"
          :placeholder="t('desktop.prompts.customNamePlaceholder')"
        />
      </label>
      <NButton size="small" type="primary" :disabled="Boolean(nameError)" @click="confirmAdd">
        {{ t('desktop.prompts.createCustom') }}
      </NButton>
      <NButton size="small" secondary @click="cancelAdd">
        {{ t('desktop.prompts.cancel') }}
      </NButton>
      <p v-if="trimmedDraftName && nameError" class="m-0 text-[0.7rem] text-[color:var(--buddy-danger)]">
        {{ nameError }}
      </p>
    </div>
    <textarea
      v-if="!builtinSelected"
      v-model="selectedText"
      class="prompt-overlay__editor w-full min-h-[12rem] resize-y rounded border border-[color:var(--buddy-border-subtle)] bg-transparent p-3 font-mono text-[0.78rem] leading-[1.55] ui-focus-ring"
      :aria-label="`${t('desktop.prompts.customEditor')}: ${presetId}`"
      :placeholder="t('desktop.prompts.customEditorPlaceholder')"
      spellcheck="false"
    />
    <p v-else class="m-0 text-muted text-[0.7rem]">
      {{ t('desktop.prompts.presetHint.builtin') }}
    </p>
    <p v-if="!builtinSelected && !selectedText.trim()" class="m-0 text-[0.7rem] text-[color:var(--buddy-danger)]">
      {{ t('desktop.prompts.customEmpty') }}
    </p>
  </section>
</template>