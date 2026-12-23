<script setup lang="ts">
import type { BuiltinPromptCatalog } from '@buddy-shared/prompts/promptApi'
import type { PromptOverlay, PromptOverlayInput } from '@buddy-shared/prompts/promptOverlay'
import type { BuddyLocale } from '@/i18n/buddyI18n'
import { computed, ref } from 'vue'
import { createBuiltinPromptEntries } from '../../model/promptCatalog'
import DesktopPromptCatalog from './DesktopPromptCatalog.vue'
import DesktopPromptDetail from './DesktopPromptDetail.vue'
import DesktopPromptOverlayEditor from './DesktopPromptOverlayEditor.vue'

const props = defineProps<{
  catalog: BuiltinPromptCatalog
  builtinSystem: string
  overlay: PromptOverlay
  language: BuddyLocale
  writeClipboardText: (text: string) => Promise<void>
  saveOverlay: (input: PromptOverlayInput) => Promise<void>
}>()
const emit = defineEmits<{ overlaySaved: [] }>()
const selectedId = ref('system')
const selectedVariants = ref<Record<string, string>>({})
const entries = computed(() => createBuiltinPromptEntries(props.catalog, props.language))
const entry = computed(() => entries.value.find(entry => entry.id === selectedId.value) ?? entries.value[0]!)
const variant = computed(() => entry.value.variants.find(variant => variant.id === (selectedVariants.value[entry.value.id] ?? entry.value.defaultVariantId)) ?? entry.value.variants[0]!)
</script>

<template>
  <section class="prompt-settings flex flex-1 min-w-0 min-h-0">
    <DesktopPromptCatalog
      :entries="entries"
      :selected-id="entry.id"
      :language="language"
      @select="selectedId = $event"
    />
    <div class="prompt-settings__detail flex min-w-0 min-h-0 flex-1 flex-col overflow-hidden">
      <div v-if="entry.id === 'system'" class="flex-none px-[24px] pt-[16px]">
        <DesktopPromptOverlayEditor
          :language="language"
          :overlay="overlay"
          :builtin-system="builtinSystem"
          :save-overlay="saveOverlay"
          @saved="emit('overlaySaved')"
        />
      </div>
      <DesktopPromptDetail
        :entry="entry"
        :variant="variant"
        :language="language"
        :write-clipboard-text="writeClipboardText"
        :editable-badge="entry.id === 'system' && overlay.presetId !== 'builtin'"
        @select-variant="selectedVariants[entry.id] = $event"
      />
    </div>
  </section>
</template>

<style scoped lang="scss">
@container (max-width: 720px) {
  .prompt-settings { flex-direction: column; }
}
</style>
