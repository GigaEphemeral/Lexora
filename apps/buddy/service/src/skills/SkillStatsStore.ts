import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { ObservabilityBus, ObservabilityEvent } from '../../../shared/observability/ObservabilityBus'
import type { SkillStatRow, SkillStatsSnapshot } from '../../../shared/skills/skillApi'

/**
 * Aggregates skill-domain observability events into a rebuildable stats file
 * under `{root}/stats/skills.json` (R-22). Missing/corrupt files yield empty stats.
 */
export class SkillStatsStore {
  readonly #root: string
  readonly #file: string
  readonly #rows = new Map<string, SkillStatRow>()
  #unsubscribe: (() => void) | null = null
  #dirty = false
  #flushTimer: ReturnType<typeof setTimeout> | null = null

  constructor(observabilityRoot: string) {
    this.#root = join(observabilityRoot, 'stats')
    this.#file = join(this.#root, 'skills.json')
  }

  get paths() {
    return { root: this.#root, file: this.#file }
  }

  async ensure(): Promise<void> {
    await mkdir(this.#root, { recursive: true })
  }

  async load(): Promise<void> {
    try {
      await this.ensure()
      const text = await readFile(this.#file, 'utf8')
      const parsed = JSON.parse(text) as { rows?: SkillStatRow[] }
      this.#rows.clear()
      for (const row of parsed.rows ?? []) {
        if (row?.skillName)
          this.#rows.set(row.skillName, row)
      }
    }
    catch {
      this.#rows.clear()
    }
  }

  attach(bus: ObservabilityBus): () => void {
    this.#unsubscribe?.()
    this.#unsubscribe = bus.subscribe((event) => {
      if (event.domain !== 'skill')
        return
      this.#record(event)
    })
    return () => this.detach()
  }

  detach(): void {
    this.#unsubscribe?.()
    this.#unsubscribe = null
    if (this.#flushTimer) {
      clearTimeout(this.#flushTimer)
      this.#flushTimer = null
    }
    if (this.#dirty)
      void this.flush().catch(() => {})
  }

  snapshot(): SkillStatsSnapshot {
    return {
      rows: [...this.#rows.values()].sort((a, b) => b.invocations - a.invocations || a.skillName.localeCompare(b.skillName)),
      paths: this.paths,
    }
  }

  async clear(): Promise<void> {
    this.#rows.clear()
    this.#dirty = false
    try {
      await rm(this.#file, { force: true })
    }
    catch {
      // ignore
    }
    await this.ensure()
  }

  async flush(): Promise<void> {
    await this.ensure()
    await writeFile(this.#file, `${JSON.stringify({ rows: this.snapshot().rows }, null, 2)}\n`)
    this.#dirty = false
  }

  #record(event: ObservabilityEvent): void {
    const skillName = event.skillName
      ?? (typeof event.payload?.name === 'string' ? event.payload.name : null)
      ?? event.event
    const current = this.#rows.get(skillName) ?? {
      skillName,
      invocations: 0,
      errors: 0,
      totalDurationMs: 0,
    }
    const next: SkillStatRow = {
      ...current,
      invocations: current.invocations + 1,
      errors: current.errors + (event.level === 'error' ? 1 : 0),
      totalDurationMs: current.totalDurationMs + (event.durationMs ?? 0),
      lastAt: event.occurredAt,
    }
    this.#rows.set(skillName, next)
    this.#dirty = true
    if (!this.#flushTimer) {
      this.#flushTimer = setTimeout(() => {
        this.#flushTimer = null
        void this.flush().catch(() => {})
      }, 1500)
    }
  }
}
