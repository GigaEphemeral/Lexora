<script setup lang="ts">
import type { ObservabilityEvent } from '@buddy-shared/observability/ObservabilityBus'
import type { ObservabilityDomain } from '@buddy-shared/observability/observabilityDomains'
import type { ObservabilityQuotaState, ObservabilityUsage } from '@buddy-shared/observability/observabilityQuota'
import type { BuddyLocale } from '@/i18n/buddyI18n'
import { MONITORING_PLUGIN_DOMAINS } from '@buddy-shared/observability/observabilityApi'
import { NButton, NSelect, NSpin, NSwitch, useMessage } from 'naive-ui'
import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import { useBuddyI18n } from '@/i18n/buddyI18n'
import { requireDesktopApi } from '@/platform/desktop/desktopApi'
import { formatObservabilityBytes } from '../../model/formatObservabilityBytes'
import { useSettingMutation } from '../../state/useSettingMutation'
import DesktopSettingRow from '../shared/DesktopSettingRow.vue'
import DesktopSettingsGroup from '../shared/DesktopSettingsGroup.vue'

const props = defineProps<{
  language: BuddyLocale
  enabled: boolean
  updateSettings: (patch: { desktop: { observabilityMonitoringEnabled: boolean } }) => Promise<boolean>
}>()

const { t } = useBuddyI18n(() => props.language)
const message = useMessage()
const api = requireDesktopApi().app.observability
const { pending, failed, save } = useSettingMutation<'monitoring'>(patch => props.updateSettings(patch), () => message.error(t('desktop.settings.saveFailed')))

const domain = shallowRef<'all' | ObservabilityDomain>('all')
const events = shallowRef<ObservabilityEvent[]>([])
const usage = shallowRef<(ObservabilityUsage & { quotaState: ObservabilityQuotaState, paths: { root: string, details: string } }) | null>(null)
const loading = shallowRef(false)
const clearing = shallowRef(false)
let disposed = false
let timer: ReturnType<typeof setInterval> | null = null

const domainOptions = computed(() => [
  { label: t('observability.domain.all'), value: 'all' as const },
  ...MONITORING_PLUGIN_DOMAINS.map(value => ({ label: t(`observability.domain.${value}`), value })),
])

const quotaTone = computed(() => {
  const state = usage.value?.quotaState
  if (state === 'over' || state === 'critical')
    return 'danger'
  if (state === 'warn')
    return 'warning'
  return 'muted'
})

async function refresh() {
  if (!props.enabled || disposed)
    return
  loading.value = true
  try {
    const [nextEvents, nextUsage] = await Promise.all([
      api.query({
        domains: domain.value === 'all' ? [...MONITORING_PLUGIN_DOMAINS] : [domain.value],
        limit: 100,
      }),
      api.usage(),
    ])
    if (disposed)
      return
    events.value = nextEvents
    usage.value = nextUsage
  }
  catch {
    if (!disposed)
      message.error(t('observability.readFailed'))
  }
  finally {
    if (!disposed)
      loading.value = false
  }
}

async function clearDetails() {
  if (clearing.value)
    return
  clearing.value = true
  try {
    await api.clear()
    message.success(t('observability.cleared'))
    await refresh()
  }
  catch {
    message.error(t('observability.clearFailed'))
  }
  finally {
    clearing.value = false
  }
}

async function openDirectory() {
  const result = await api.openDirectory()
  if (!result.ok)
    message.error(t('observability.openFailed'))
}

async function copyPath() {
  const { path } = await api.copyPath()
  message.success(t('observability.pathCopied', { path }))
}

function stopPolling() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

function startPolling() {
  stopPolling()
  if (!props.enabled)
    return
  void refresh()
  timer = setInterval(() => void refresh(), 3000)
}

watch(() => props.enabled, (enabled) => {
  if (enabled)
    startPolling()
  else {
    stopPolling()
    events.value = []
  }
}, { immediate: true })

watch(domain, () => {
  if (props.enabled)
    void refresh()
})

onScopeDispose(() => {
  disposed = true
  stopPolling()
})
</script>

<template>
  <section class="observability-monitor grid gap-[0.75rem]" data-testid="observability-monitor">
    <DesktopSettingsGroup>
      <DesktopSettingRow
        v-slot="{ controlAttrs }"
        :label="t('observability.enabled')"
        :description="t('observability.enabledDescription')"
        :error="failed.has('monitoring') ? t('desktop.settings.saveFailed') : null"
        toggle
      >
        <NSwitch
          v-bind="controlAttrs"
          :round="false"
          :value="enabled"
          :disabled="pending.has('monitoring')"
          @update:value="save('monitoring', { desktop: { observabilityMonitoringEnabled: $event } })"
        />
        <NSpin v-if="pending.has('monitoring')" size="small" />
      </DesktopSettingRow>
    </DesktopSettingsGroup>

    <template v-if="enabled">
      <div class="observability-monitor__usage flex flex-wrap items-center gap-2 text-[0.75rem]" :class="`is-${quotaTone}`">
        <strong>{{ t('observability.usage') }}</strong>
        <span>{{ formatObservabilityBytes(usage?.usedBytes ?? 0) }} / {{ formatObservabilityBytes(usage?.quotaBytes ?? 0) }}</span>
        <span v-if="usage?.quotaState && usage.quotaState !== 'ok'" class="observability-monitor__warn">{{ t(`observability.quota.${usage.quotaState}`) }}</span>
        <div class="ml-auto flex flex-wrap gap-1">
          <NButton size="tiny" secondary :loading="clearing" @click="clearDetails">
            {{ t('observability.clear') }}
          </NButton>
          <NButton size="tiny" secondary @click="openDirectory">
            {{ t('observability.openDirectory') }}
          </NButton>
          <NButton size="tiny" secondary @click="copyPath">
            {{ t('observability.copyPath') }}
          </NButton>
        </div>
      </div>
      <p class="m-0 text-muted text-[0.65rem]">
        {{ t('observability.safeDeleteHint') }}
      </p>

      <div class="flex items-center gap-2">
        <NSelect v-model:value="domain" size="small" class="max-w-[12rem]" :options="domainOptions" :consistent-menu-width="false" />
        <NButton size="tiny" secondary :loading="loading" @click="refresh">
          {{ t('observability.refresh') }}
        </NButton>
      </div>

      <div class="observability-monitor__list min-h-0 flex-1 overflow-auto rounded border border-[color:var(--buddy-border-subtle)]" role="list" :aria-label="t('observability.records')">
        <p v-if="!events.length" class="m-0 p-3 text-muted text-[0.75rem]">
          {{ t('observability.empty') }}
        </p>
        <article v-for="event in events" :key="`${event.occurredAt}:${event.sequence}`" class="observability-monitor__row grid gap-[0.15rem] border-b border-[color:var(--buddy-border-subtle)] px-3 py-2 text-[0.72rem]" role="listitem">
          <div class="flex flex-wrap items-center gap-2">
            <span class="observability-monitor__domain">{{ t(`observability.domain.${event.domain}`) }}</span>
            <code class="text-[0.7rem]">{{ event.event }}</code>
            <span class="text-muted ml-auto tabular-nums">{{ event.occurredAt.slice(11, 19) }}</span>
          </div>
          <div class="text-muted truncate">
            <span v-if="event.providerId">{{ event.providerId }} · </span>
            <span v-if="event.skillName">{{ event.skillName }} · </span>
            <span v-if="event.mcpServerId">{{ event.mcpServerId }} · </span>
            <span v-if="event.runId">run {{ event.runId }}</span>
            <span v-if="event.level === 'error'" class="text-[color:var(--buddy-status-danger-solid)]"> · error</span>
          </div>
        </article>
      </div>
    </template>
  </section>
</template>

<style scoped lang="scss">
.observability-monitor__domain {
  display: inline-flex;
  padding: 0.05rem 0.35rem;
  border-radius: 0.25rem;
  background: var(--buddy-surface-muted);
  font-size: 0.65rem;
}
.observability-monitor__usage.is-warning,
.observability-monitor__usage.is-danger .observability-monitor__warn {
  color: var(--buddy-status-warning-solid);
}
.observability-monitor__usage.is-danger {
  color: var(--buddy-status-danger-solid);
}
.observability-monitor__list {
  max-height: min(22rem, 45vh);
}
</style>
