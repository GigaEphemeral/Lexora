<script setup lang="ts">
import { NAlert, NButton } from 'naive-ui'
import { computed } from 'vue'
import { useBuddyI18n } from '@/i18n/buddyI18n'
import DesktopSettingsModuleLayout from '../layouts/DesktopSettingsModuleLayout.vue'
import { useSettingsContext } from '../settingsContext'
import { usePromptCatalog } from '../state/usePromptCatalog'
import { usePromptOverlay } from '../state/usePromptOverlay'
import DesktopPromptSettings from '../widgets/prompts/DesktopPromptSettings.vue'

const { prompts, ready, applicationSettings: { language }, writeClipboardText } = useSettingsContext()
const { catalog, loading: catalogLoading, error: catalogError, load: loadCatalog } = usePromptCatalog(prompts, ready, language)
const { overlay, builtinSystem, loading: overlayLoading, error: overlayError, load: loadOverlay, save: saveOverlay } = usePromptOverlay(prompts, ready, language)
const { t } = useBuddyI18n(language)

const loading = computed(() => catalogLoading.value || overlayLoading.value)
const error = computed(() => catalogError.value ?? overlayError.value)

async function reload() {
  await Promise.all([loadCatalog(), loadOverlay()])
}

async function saveAndRefresh(input: Parameters<typeof saveOverlay>[0]) {
  await saveOverlay(input)
  await loadCatalog()
}
</script>

<template>
  <DesktopSettingsModuleLayout :loading="loading">
    <NAlert v-if="error" type="error" :show-icon="false">
      {{ error }}
      <NButton text @click="reload">
        {{ t('desktop.agent.retry') }}
      </NButton>
    </NAlert>
    <DesktopPromptSettings
      v-if="catalog && overlay && builtinSystem"
      :catalog="catalog"
      :builtin-system="builtinSystem"
      :overlay="overlay"
      :language="language"
      :write-clipboard-text="writeClipboardText"
      :save-overlay="saveAndRefresh"
      @overlay-saved="loadCatalog"
    />
  </DesktopSettingsModuleLayout>
</template>
