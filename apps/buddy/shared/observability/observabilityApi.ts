import { z } from 'zod'
import { OBSERVABILITY_DOMAINS, type ObservabilityDomain } from './observabilityDomains'
import type { ObservabilityEvent, ObservabilityLevel } from './ObservabilityBus'

/** Domains the monitoring plugin specializes in (API / skill / MCP). */
export const MONITORING_PLUGIN_DOMAINS = ['api', 'skill', 'mcp'] as const satisfies readonly ObservabilityDomain[]
export type MonitoringPluginDomain = (typeof MONITORING_PLUGIN_DOMAINS)[number]

export const observabilityQuerySchema = z.object({
  domains: z.array(z.enum(OBSERVABILITY_DOMAINS)).max(OBSERVABILITY_DOMAINS.length).optional(),
  levels: z.array(z.enum(['debug', 'info', 'warn', 'error'])).max(4).optional(),
  runId: z.string().min(1).max(128).optional(),
  search: z.string().trim().max(256).optional(),
  since: z.iso.datetime().optional(),
  limit: z.number().int().min(1).max(500).default(100),
}).strict()

export type ObservabilityQuery = z.input<typeof observabilityQuerySchema>
export type ObservabilityQueryResolved = z.output<typeof observabilityQuerySchema>

export interface ObservabilityDomainStats {
  domain: ObservabilityDomain
  total: number
  errors: number
}

export interface ObservabilityMonitorSnapshot {
  active: boolean
  domains: readonly ObservabilityDomain[]
  liveCount: number
  stats: ObservabilityDomainStats[]
  paths: { root: string, details: string }
}

export interface ObservabilityApi {
  query: (input?: ObservabilityQuery) => Promise<ObservabilityEvent[]>
  snapshot: () => Promise<ObservabilityMonitorSnapshot>
  activate: () => Promise<void>
  deactivate: () => Promise<void>
  clearDetails: () => Promise<void>
  exportRecent: (input?: ObservabilityQuery) => Promise<string>
}

export function matchesObservabilityQuery(
  event: ObservabilityEvent,
  query: ObservabilityQueryResolved,
): boolean {
  if (query.domains?.length && !query.domains.includes(event.domain))
    return false
  if (query.levels?.length && !query.levels.includes(event.level as ObservabilityLevel))
    return false
  if (query.runId && event.runId !== query.runId)
    return false
  if (query.since && event.occurredAt < query.since)
    return false
  if (query.search) {
    const haystack = `${event.event} ${event.message ?? ''} ${event.skillName ?? ''} ${event.mcpServerId ?? ''} ${event.providerId ?? ''} ${event.toolName ?? ''}`.toLowerCase()
    if (!haystack.includes(query.search.toLowerCase()))
      return false
  }
  return true
}
