import type { ObservabilityBus, ObservabilityEvent } from './ObservabilityBus'
import type { ObservabilityDetailStore } from './ObservabilityDetailStore'
import type { ObservabilityDomain } from './observabilityDomains'
import {
  MONITORING_PLUGIN_DOMAINS,
  matchesObservabilityQuery,
  observabilityQuerySchema,
  type ObservabilityApi,
  type ObservabilityDomainStats,
  type ObservabilityMonitorSnapshot,
  type ObservabilityQuery,
} from './observabilityApi'

const DEFAULT_LIVE_CAPACITY = 500

export interface MonitoringPluginOptions {
  bus: ObservabilityBus
  store: ObservabilityDetailStore
  /** Domains this plugin watches when active. Defaults to api / skill / mcp. */
  domains?: readonly ObservabilityDomain[]
  liveCapacity?: number
}

/**
 * Host-side monitoring plugin (R-20): optional live consumer of ObservabilityBus for
 * API / skill / MCP. Activate to collect a ring buffer for the panel; deactivate to
 * drop the live sink (core detail store from R-11 remains independent).
 */
export class MonitoringPlugin implements ObservabilityApi {
  readonly #bus: ObservabilityBus
  readonly #store: ObservabilityDetailStore
  readonly #domains: readonly ObservabilityDomain[]
  readonly #capacity: number
  readonly #live: ObservabilityEvent[] = []
  #unsubscribe: (() => void) | null = null
  #active = false

  constructor(options: MonitoringPluginOptions) {
    this.#bus = options.bus
    this.#store = options.store
    this.#domains = options.domains ?? MONITORING_PLUGIN_DOMAINS
    this.#capacity = options.liveCapacity ?? DEFAULT_LIVE_CAPACITY
  }

  get active(): boolean {
    return this.#active
  }

  get domains(): readonly ObservabilityDomain[] {
    return this.#domains
  }

  async activate(): Promise<void> {
    if (this.#active)
      return
    this.#unsubscribe = this.#bus.subscribe((event) => {
      if (!this.#domains.includes(event.domain))
        return
      this.#live.push(event)
      if (this.#live.length > this.#capacity)
        this.#live.splice(0, this.#live.length - this.#capacity)
    })
    this.#active = true
  }

  async deactivate(): Promise<void> {
    this.#unsubscribe?.()
    this.#unsubscribe = null
    this.#live.length = 0
    this.#active = false
  }

  async query(input: ObservabilityQuery = {}): Promise<ObservabilityEvent[]> {
    const query = observabilityQuerySchema.parse({
      ...input,
      domains: input.domains ?? [...this.#domains],
    })
    const fromStore = await this.#store.query(query)
    if (!this.#active || this.#live.length === 0)
      return fromStore

    const seen = new Set(fromStore.map(eventKey))
    const fromLive: ObservabilityEvent[] = []
    for (let index = this.#live.length - 1; index >= 0; index -= 1) {
      const event = this.#live[index]!
      if (!matchesObservabilityQuery(event, query))
        continue
      const key = eventKey(event)
      if (seen.has(key))
        continue
      seen.add(key)
      fromLive.push(event)
      if (fromStore.length + fromLive.length >= query.limit)
        break
    }
    return [...fromLive, ...fromStore].slice(0, query.limit)
  }

  async snapshot(): Promise<ObservabilityMonitorSnapshot> {
    const events = await this.query({ domains: [...this.#domains], limit: 500 })
    return {
      active: this.#active,
      domains: this.#domains,
      liveCount: this.#live.length,
      stats: summarizeDomains(events, this.#domains),
      paths: this.#store.paths,
    }
  }

  async clearDetails(): Promise<void> {
    await this.#store.clearDetails()
    this.#live.length = 0
  }

  async exportRecent(input: ObservabilityQuery = {}): Promise<string> {
    const events = await this.query(input)
    return `${events.map(event => JSON.stringify(event)).join('\n')}${events.length ? '\n' : ''}`
  }
}

function eventKey(event: ObservabilityEvent): string {
  return `${event.occurredAt}:${event.sequence}:${event.domain}:${event.event}`
}

function summarizeDomains(events: readonly ObservabilityEvent[], domains: readonly ObservabilityDomain[]): ObservabilityDomainStats[] {
  const stats = new Map<ObservabilityDomain, ObservabilityDomainStats>()
  for (const domain of domains)
    stats.set(domain, { domain, total: 0, errors: 0 })
  for (const event of events) {
    const row = stats.get(event.domain)
    if (!row)
      continue
    row.total += 1
    if (event.level === 'error')
      row.errors += 1
  }
  return [...stats.values()]
}
