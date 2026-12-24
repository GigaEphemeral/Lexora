<script setup lang="ts">
import type { LocalSkill } from '@buddy-shared/skills/skillApi'
import { skillInvocationName } from '@buddy-shared/skills/skillApi'
import { NAlert, NButton, NSpin, NTag, useMessage } from 'naive-ui'
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useBuddyI18n } from '@/i18n/buddyI18n'
import { resolveLocalChatErrorMessage } from '@/shared/lib/localChatError'
import { DESKTOP_ROUTE_NAMES, desktopRouteLocations } from '@/shared/navigation/desktopRoutes'
import { useDesktopUi } from '@/shared/ui/desktopUiContext'
import DesktopIcon from '@/shared/ui/icon/DesktopIcon.vue'
import SkillIcon from '@/shared/ui/icon/SkillIcon.vue'
import { useSkillsContext } from '../skillsContext'
import { useSkillsManager } from '../state/useSkillsManager'
import DesktopSkillDetail from './DesktopSkillDetail.vue'
import DesktopSkillImport from './DesktopSkillImport.vue'
import DesktopSkillList from './DesktopSkillList.vue'
import DesktopSkillsToolbar from './DesktopSkillsToolbar.vue'

const context = useSkillsContext()
const message = useMessage()
const creating = shallowRef(false)
const { language } = useDesktopUi()
const { t } = useBuddyI18n(language)
const route = useRoute()
const router = useRouter()
const scope = computed(() => typeof route.query.space === 'string' ? route.query.space : null)
const category = computed(() => scope.value || route.query.scope === 'space' ? 'space' as const : 'global' as const)
const hasScope = computed(() => category.value === 'global' || !!scope.value)
const manager = useSkillsManager({ ...context, language }, scope, hasScope)
const { catalog, detail, selectedSkill, detailLoading, detailError, preview, busy, loading, error, stats, inspect, closeDetail, startPreview, closePreview, install, setEnabled, setEnabledMany, clearStats, revealStats, remove, reveal } = manager
const scopeLabel = computed(() => scope.value ? context.spaces.value.find(space => space.id === scope.value)?.name ?? t('desktop.skills.spaces') : t('skill.source.global'))
const lastSpace = shallowRef<string | null>(null)
const search = shallowRef('')
const tagFilter = shallowRef<string | null>(null)
const importOpen = shallowRef(false)
const updating = shallowRef<LocalSkill | null>(null)
const list = useTemplateRef<InstanceType<typeof DesktopSkillList>>('list')
const pendingLocation = shallowRef<LocalSkill | null>(null)
const sourceByScope = shallowRef<Record<string, LocalSkill['source']>>({})
const source = computed({
  get: () => sourceByScope.value[scope.value ?? 'global'] ?? 'directory',
  set: (value: LocalSkill['source']) => sourceByScope.value = { ...sourceByScope.value, [scope.value ?? 'global']: value },
})
watch(scope, (id) => {
  if (id)
    lastSpace.value = id
}, { immediate: true })
const availableTags = computed(() => {
  const counts = new Map<string, number>()
  for (const skill of catalog.value?.skills ?? []) {
    for (const tag of skill.tags ?? [])
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([tag, count]) => ({ tag, count }))
})
const filtered = computed(() => !!search.value.trim() || !!tagFilter.value)
const visibleSkills = computed(() => (catalog.value?.skills ?? []).filter((skill) => {
  if (tagFilter.value && !(skill.tags ?? []).includes(tagFilter.value))
    return false
  const query = search.value.trim().toLowerCase()
  if (!query)
    return true
  return `${skillInvocationName(skill)} ${skill.plugin?.extensionName ?? ''} ${skill.plugin?.extensionId ?? ''} ${skill.description} ${(skill.tags ?? []).join(' ')}`.toLowerCase().includes(query)
}))
const batchTargets = computed(() => visibleSkills.value.filter(skill => skill.managedBy !== 'plugin' && skill.managedBy !== 'directory' && skill.enabled))
const related = computed(() => (catalog.value?.skills ?? []).filter(skill => selectedSkill.value?.shadowedBy ? skill.id === selectedSkill.value.shadowedBy : skill.shadowedBy === selectedSkill.value?.id))
const diagnostics = computed(() => catalog.value?.diagnostics.filter(item => item.code !== 'SKILL_NAME_COLLISION') ?? [])
const statsRows = computed(() => stats.value?.rows.slice(0, 8) ?? [])
watch([scope, category], () => {
  importOpen.value = false
  updating.value = null
  pendingLocation.value = null
  tagFilter.value = null
})

function toggleTag(tag: string) {
  tagFilter.value = tagFilter.value === tag ? null : tag
}

function disableFiltered() {
  if (!batchTargets.value.length)
    return
  void setEnabledMany(batchTargets.value, false)
}

function changeCategory(value: 'global' | 'space') {
  if (value === 'global')
    void router.replace(desktopRouteLocations.skills())
  else if (lastSpace.value && context.spaces.value.some(space => space.id === lastSpace.value && !space.revokedAt))
    void router.replace(desktopRouteLocations.skills(lastSpace.value))
  else void router.replace({ name: DESKTOP_ROUTE_NAMES.settingsSkills, query: { scope: 'space' } })
}

function openImport(skill: LocalSkill | null = null) {
  if (skill?.managedBy === 'plugin')
    return
  closePreview()
  updating.value = skill
  error.value = null
  importOpen.value = true
}

async function create() {
  if (!hasScope.value || creating.value)
    return
  creating.value = true
  try {
    await context.startCreation(scope.value, t('desktop.skills.creationPrompt'))
  }
  catch (reason) {
    message.error(reason instanceof Error && reason.message === 'SKILL_UNAVAILABLE' ? t('desktop.skills.creatorUnavailable') : resolveLocalChatErrorMessage(reason, language.value))
  }
  finally {
    creating.value = false
  }
}

async function locate(skill: LocalSkill) {
  search.value = ''
  if (selectedSkill.value) {
    pendingLocation.value = skill
    closeDetail()
    return
  }
  await nextTick()
  await list.value?.reveal(skill)
}

async function installSelected(candidateIds: readonly string[]) {
  const previous = catalog.value
  const spaceId = scope.value
  await install(candidateIds)
  if (spaceId && scope.value === spaceId && catalog.value !== previous && !preview.value && !error.value)
    source.value = 'space'
}

async function afterDetailClosed() {
  const skill = pendingLocation.value
  pendingLocation.value = null
  if (skill)
    await locate(skill)
}
</script>

<template>
  <div class="skills-manager grid gap-4">
    <DesktopSkillsToolbar v-model:search="search" :language="language" :category="category" :space-id="scope" :spaces="context.spaces.value" :disabled="busy || importOpen || creating" :refreshing="loading" @category="changeCategory" @space="router.replace(desktopRouteLocations.skills($event))" @install="openImport()" @create="create" @refresh="manager.load(true)" />
    <NAlert v-if="error && !importOpen" type="error" :show-icon="false">
      {{ error }}
    </NAlert>
    <div v-if="!hasScope" class="skills-manager__empty grid min-h-40 gap-[0.65rem] py-8 px-4 text-muted text-center">
      <DesktopIcon :component="SkillIcon" :size="30" />
      <p>{{ t('desktop.skills.chooseSpace') }}</p>
    </div>
    <template v-else>
      <div v-if="availableTags.length" class="skills-manager__tags flex flex-wrap items-center gap-2">
        <span class="skills-manager__tags-label text-[0.75rem] text-muted">{{ t('desktop.skills.tags') }}</span>
        <NTag
          v-for="item in availableTags"
          :key="item.tag"
          size="small"
          :bordered="false"
          :type="tagFilter === item.tag ? 'primary' : 'default'"
          class="skills-manager__tag cursor-pointer"
          role="button"
          tabindex="0"
          @click="toggleTag(item.tag)"
          @keydown.enter.prevent="toggleTag(item.tag)"
        >
          {{ item.tag }} · {{ item.count }}
        </NTag>
        <NButton
          v-if="tagFilter"
          size="tiny"
          quaternary
          :disabled="busy || !batchTargets.length"
          @click="disableFiltered"
        >
          {{ t('desktop.skills.disableTag', { tag: tagFilter, count: batchTargets.length }) }}
        </NButton>
      </div>
      <NSpin :show="loading && !catalog">
        <DesktopSkillList v-if="catalog" ref="list" v-model:source="source" :skills="visibleSkills" :catalog="catalog.skills" :language="language" :in-space="category === 'space'" :filtered="filtered" :busy="busy" @inspect="inspect" @locate="locate" @enable="setEnabled" />
        <div v-else class="skills-manager__empty grid min-h-40 gap-[0.65rem] py-8 px-4 text-muted text-center" />
      </NSpin>
      <details v-if="diagnostics.length" class="skills-manager__diagnostics text-[0.75rem] text-muted [overflow-wrap:anywhere]">
        <summary>{{ t('desktop.skills.diagnostics', { count: diagnostics.length }) }}</summary>
        <p v-for="(item, index) in diagnostics" :key="index">
          {{ t('desktop.skills.invalidHint') }}<br><code>{{ item.path }}</code>
        </p>
      </details>
      <section class="skills-manager__stats grid gap-2 border-t-1 border-t-solid border-t-border pt-3">
        <div class="skills-manager__stats-head flex flex-wrap items-center gap-2">
          <h3 class="m-0 text-[0.8rem] font-650">
            {{ t('desktop.skills.statsTitle') }}
          </h3>
          <div class="ml-auto flex items-center gap-2">
            <NButton size="tiny" quaternary :disabled="busy" @click="manager.loadStats()">
              {{ t('desktop.skills.statsRefresh') }}
            </NButton>
            <NButton size="tiny" quaternary :disabled="busy" @click="revealStats">
              {{ t('desktop.skills.statsOpen') }}
            </NButton>
            <NButton size="tiny" quaternary :disabled="busy || !statsRows.length" @click="clearStats">
              {{ t('desktop.skills.statsClear') }}
            </NButton>
          </div>
        </div>
        <p class="m-0 text-[0.75rem] text-muted">
          {{ t('desktop.skills.statsHint') }}
        </p>
        <ul v-if="statsRows.length" class="skills-manager__stats-list m-0 grid list-none gap-1 p-0 text-[0.75rem]">
          <li v-for="row in statsRows" :key="row.skillName" class="flex flex-wrap gap-x-3 gap-y-1 text-muted">
            <span class="text-fg font-550">{{ row.skillName }}</span>
            <span>{{ t('desktop.skills.statsInvocations', { count: row.invocations }) }}</span>
            <span>{{ t('desktop.skills.statsErrors', { count: row.errors }) }}</span>
            <span>{{ t('desktop.skills.statsDuration', { ms: Math.round(row.totalDurationMs) }) }}</span>
          </li>
        </ul>
        <p v-else class="m-0 text-[0.75rem] text-muted">
          {{ t('desktop.skills.statsEmpty') }}
        </p>
      </section>
    </template>
    <DesktopSkillImport v-model:show="importOpen" :language="language" :scope-label="scopeLabel" :preview="preview" :busy="busy" :error="error" :origin="updating?.origin ?? null" :update-name="updating?.name ?? null" @preview="source => startPreview(source, updating?.id)" @discard="closePreview" @install="installSelected" />
    <DesktopSkillDetail :selected="selectedSkill" :detail="detail" :loading="detailLoading" :error="detailError" :busy="busy" :space-id="scope" :related="related" @close="closeDetail" @closed="afterDetailClosed" @update="openImport" @remove="remove" @reveal="reveal" @global="changeCategory('global')" @locate="locate" />
  </div>
</template>

<style scoped lang="scss">
.skills-manager__empty { justify-items: center; place-content: center; }
.skills-manager__empty p { margin: 0; font-size: 0.8rem; }
.skills-manager__diagnostics summary { cursor: pointer; }
.skills-manager__tag:focus-visible { outline: 2px solid var(--buddy-focus-ring); outline-offset: 2px; }
</style>
