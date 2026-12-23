/** Domains for full-chain local observability (R-11). */
export const OBSERVABILITY_DOMAINS = [
  'api',
  'skill',
  'mcp',
  'tool',
  'agent',
  'context',
  'permission',
  'storage',
  'ui',
] as const

export type ObservabilityDomain = typeof OBSERVABILITY_DOMAINS[number]

export const OBSERVABILITY_DEFAULT_DOMAINS: readonly ObservabilityDomain[] = [
  'api',
  'skill',
  'mcp',
  'tool',
  'agent',
  'context',
  'permission',
  'storage',
]

/** Suggested default quotas for detail store (bytes / days). */
export const OBSERVABILITY_DEFAULT_QUOTA = {
  detailQuotaBytes: 1 * 1024 * 1024 * 1024,
  retentionDays: 14,
  warnRatio: 0.8,
  redactBodies: true,
} as const
