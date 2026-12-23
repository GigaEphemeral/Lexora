import type { LocalChatApi } from '@buddy-electron/shared/localChatApi'
import type { PromptOverlay, PromptOverlayInput } from '@buddy-shared/prompts/promptOverlay'
import type { Ref } from 'vue'
import type { BuddyLocale } from '@/i18n/buddyI18n'
import { onMounted, onScopeDispose, readonly, shallowRef } from 'vue'
import { resolveLocalChatErrorMessage } from '@/shared/lib/localChatError'

export function usePromptOverlay(api: LocalChatApi['prompts'], ready: Promise<void>, language: Readonly<Ref<BuddyLocale>>) {
  const overlay = shallowRef<PromptOverlay | null>(null)
  const builtinSystem = shallowRef('')
  const loading = shallowRef(true)
  const error = shallowRef<string | null>(null)
  let disposed = false
  let request = 0

  onScopeDispose(() => {
    disposed = true
    request++
  })

  async function load() {
    if (disposed)
      return
    const current = ++request
    loading.value = true
    error.value = null
    try {
      await ready
      if (disposed || current !== request)
        return
      const state = await api.getOverlay()
      if (disposed || current !== request)
        return
      overlay.value = state.overlay
      builtinSystem.value = state.builtinSystem
    }
    catch (cause) {
      if (!disposed && current === request)
        error.value = resolveLocalChatErrorMessage(cause, language.value)
    }
    finally {
      if (!disposed && current === request)
        loading.value = false
    }
  }

  async function save(input: PromptOverlayInput) {
    await api.setOverlay(input)
    await load()
  }

  onMounted(load)
  return {
    overlay: readonly(overlay),
    builtinSystem: readonly(builtinSystem),
    loading: readonly(loading),
    error: readonly(error),
    load,
    save,
  }
}
