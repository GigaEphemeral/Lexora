import type { ObservabilityDomain } from './observabilityDomains'
import { OBSERVABILITY_DEFAULT_DOMAINS } from './observabilityDomains'
import { redactObservabilityRecord } from './redactObservability'

export type ObservabilityLevel = 'debug' | 'info' | 'warn' | 'error'

export interface ObservabilityContext {
  runId?: string
  turnId?: string
  conversationId?: string
  sessionId?: string
  traceId?: string
  spaceId?: string
  providerId?: string
  skillName?: string
  mcpServerId?: string
  toolName?: string
}

export interface ObservabilityEvent extends ObservabilityContext {
  domain: ObservabilityDomain
  event: string
  level: ObservabilityLevel
  message?: string
  durationMs?: number
  payload?: Record<string, unknown>
  occurredAt: string
  sequence: number
}

export interface ObservabilityBusOptions {
  enabled?: boolean
  domains?: readonly ObservabilityDomain[]
  minLevel?: ObservabilityLevel
  redact?: boolean
}

type Listener = (event: Readonly<ObservabilityEvent>) => unknown

const LEVEL_RANK: Record<ObservabilityLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
}

export class ObservabilityBus {
  readonly #listeners = new Set<Listener>()
  #sequence = 0
  #options: Required<Pick<ObservabilityBusOptions, 'enabled' | 'redact' | 'minLevel'>> & {
    domains: ReadonlySet<ObservabilityDomain>
  }

  constructor(options: ObservabilityBusOptions = {}) {
    this.#options = {
      enabled: options.enabled ?? true,
      redact: options.redact ?? true,
      minLevel: options.minLevel ?? 'info',
      domains: new Set(options.domains ?? OBSERVABILITY_DEFAULT_DOMAINS),
    }
  }

  configure(options: ObservabilityBusOptions): void {
    if (options.enabled !== undefined)
      this.#options.enabled = options.enabled
    if (options.redact !== undefined)
      this.#options.redact = options.redact
    if (options.minLevel !== undefined)
      this.#options.minLevel = options.minLevel
    if (options.domains)
      this.#options.domains = new Set(options.domains)
  }

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  emit(
    domain: ObservabilityDomain,
    event: string,
    input: {
      level?: ObservabilityLevel
      message?: string
      durationMs?: number
      payload?: Record<string, unknown>
      context?: ObservabilityContext
    } = {},
  ): ObservabilityEvent | null {
    if (!this.#options.enabled || !this.#options.domains.has(domain))
      return null
    const level = input.level ?? 'info'
    if (LEVEL_RANK[level] < LEVEL_RANK[this.#options.minLevel])
      return null

    const payload = input.payload && this.#options.redact
      ? redactObservabilityRecord(input.payload)
      : input.payload

    const record: ObservabilityEvent = Object.freeze({
      domain,
      event,
      level,
      message: input.message,
      durationMs: input.durationMs,
      payload,
      occurredAt: new Date().toISOString(),
      sequence: ++this.#sequence,
      ...input.context,
    })

    for (const listener of [...this.#listeners]) {
      try {
        const result = listener(record)
        void Promise.resolve(result).catch(() => this.#drop(listener))
      }
      catch {
        this.#drop(listener)
      }
    }
    return record
  }

  #drop(listener: Listener): void {
    this.#listeners.delete(listener)
  }
}

/** Process-local default bus; wire sinks (application log / detail store) at startup. */
export const observabilityBus = new ObservabilityBus()
