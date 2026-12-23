import { OBSERVABILITY_DEFAULT_QUOTA } from './observabilityDomains'

export interface ObservabilityUsage {
  usedBytes: number
  quotaBytes: number
  warnRatio: number
  retentionDays: number
}

export type ObservabilityQuotaState = 'ok' | 'warn' | 'critical' | 'over'

export function observabilityQuotaState(usage: Pick<ObservabilityUsage, 'usedBytes' | 'quotaBytes' | 'warnRatio'>): ObservabilityQuotaState {
  if (usage.quotaBytes <= 0)
    return 'ok'
  const ratio = usage.usedBytes / usage.quotaBytes
  if (ratio >= 1)
    return 'over'
  if (ratio >= Math.min(0.95, usage.warnRatio + 0.1))
    return 'critical'
  if (ratio >= usage.warnRatio)
    return 'warn'
  return 'ok'
}

export function defaultObservabilityUsage(usedBytes = 0): ObservabilityUsage {
  return {
    usedBytes,
    quotaBytes: OBSERVABILITY_DEFAULT_QUOTA.detailQuotaBytes,
    warnRatio: OBSERVABILITY_DEFAULT_QUOTA.warnRatio,
    retentionDays: OBSERVABILITY_DEFAULT_QUOTA.retentionDays,
  }
}

/** Paths that are safe for users to delete (observability only; never conversation truth). */
export const OBSERVABILITY_SAFE_DELETE_HINTS = [
  'observability/details',
  'observability/stats',
] as const
