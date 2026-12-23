import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ObservabilityEvent } from './ObservabilityBus'
import { matchesObservabilityQuery, observabilityQuerySchema, type ObservabilityQuery } from './observabilityApi'
import { defaultObservabilityUsage, observabilityQuotaState, type ObservabilityUsage } from './observabilityQuota'

export interface ObservabilityDetailStoreOptions {
  root: string
  quotaBytes?: number
  warnRatio?: number
  retentionDays?: number
}

/**
 * Append-only detail files under `{root}/details`.
 * Missing directories are recreated; wipe is safe and never throws into callers as hard failures.
 */
export class ObservabilityDetailStore {
  readonly #root: string
  readonly #details: string
  readonly #quotaBytes: number
  readonly #warnRatio: number
  readonly #retentionDays: number

  constructor(options: ObservabilityDetailStoreOptions) {
    this.#root = options.root
    this.#details = join(options.root, 'details')
    const defaults = defaultObservabilityUsage()
    this.#quotaBytes = options.quotaBytes ?? defaults.quotaBytes
    this.#warnRatio = options.warnRatio ?? defaults.warnRatio
    this.#retentionDays = options.retentionDays ?? defaults.retentionDays
  }

  get paths() {
    return { root: this.#root, details: this.#details }
  }

  async ensure(): Promise<void> {
    await mkdir(this.#details, { recursive: true })
  }

  async append(event: ObservabilityEvent): Promise<void> {
    await this.ensure()
    const day = event.occurredAt.slice(0, 10)
    const file = join(this.#details, `${day}.jsonl`)
    await writeFile(file, `${JSON.stringify(event)}\n`, { flag: 'a' })
  }

  async usage(): Promise<ObservabilityUsage> {
    try {
      await this.ensure()
      const entries = await readdir(this.#details, { withFileTypes: true })
      let usedBytes = 0
      for (const entry of entries) {
        if (!entry.isFile())
          continue
        const info = await stat(join(this.#details, entry.name)).catch(() => null)
        if (info)
          usedBytes += info.size
      }
      return {
        usedBytes,
        quotaBytes: this.#quotaBytes,
        warnRatio: this.#warnRatio,
        retentionDays: this.#retentionDays,
      }
    }
    catch {
      return defaultObservabilityUsage(0)
    }
  }

  async quotaState() {
    return observabilityQuotaState(await this.usage())
  }

  /** Clears detail files only. Safe if the directory was already deleted by the user. */
  async clearDetails(): Promise<void> {
    try {
      await rm(this.#details, { recursive: true, force: true })
    }
    catch {
      // ignore — missing tree is the desired end state
    }
    await this.ensure()
  }

  /**
   * Reads recent detail events newest-first. Missing/corrupt files yield an empty result
   * (never throws into callers — observability is not conversation truth).
   */
  async query(input: ObservabilityQuery = {}): Promise<ObservabilityEvent[]> {
    const query = observabilityQuerySchema.parse(input)
    try {
      await this.ensure()
      const names = (await readdir(this.#details)).filter(name => name.endsWith('.jsonl')).sort().reverse()
      const collected: ObservabilityEvent[] = []
      for (const name of names) {
        if (collected.length >= query.limit)
          break
        const day = name.slice(0, 10)
        if (query.since && day < query.since.slice(0, 10))
          continue
        const text = await readFile(join(this.#details, name), 'utf8').catch(() => '')
        if (!text)
          continue
        const lines = text.split('\n')
        for (let index = lines.length - 1; index >= 0; index -= 1) {
          const line = lines[index]?.trim()
          if (!line)
            continue
          let event: ObservabilityEvent
          try {
            event = JSON.parse(line) as ObservabilityEvent
          }
          catch {
            continue
          }
          if (!matchesObservabilityQuery(event, query))
            continue
          collected.push(event)
          if (collected.length >= query.limit)
            break
        }
      }
      return collected
    }
    catch {
      return []
    }
  }
}
