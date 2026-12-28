import { z } from 'zod'

export const DEFAULT_MODEL_RETRY_LIMIT = 3
export const DEFAULT_CODEMODE_WORKER_LIMIT = 8
/** Match Pi SETTINGS_DEFAULTS.compaction.reserveTokens */
export const DEFAULT_COMPACTION_RESERVE_TOKENS = 16_384
/** Match Pi SETTINGS_DEFAULTS.compaction.keepRecentTokens */
export const DEFAULT_COMPACTION_KEEP_RECENT_TOKENS = 20_000

export const modelRetryLimitSchema = z.union([z.number().int().nonnegative(), z.literal('unlimited')])
export type ModelRetryLimit = z.infer<typeof modelRetryLimitSchema>
export const codemodeWorkerLimitSchema = z.union([z.number().int().positive(), z.literal('unlimited')])
export type CodemodeWorkerLimit = z.infer<typeof codemodeWorkerLimitSchema>
export const codemodeOverflowSchema = z.enum(['wait', 'reject'])
export const codemodeModeSchema = z.enum(['off', 'on', 'only'])
export type CodemodeMode = z.infer<typeof codemodeModeSchema>

export const runtimePreferencesSchema = z.object({
  cacheWarming: z.enum(['off', 'streaming']),
  codemode: codemodeModeSchema,
  codemodeWorkerLimit: codemodeWorkerLimitSchema,
  codemodeOverflow: codemodeOverflowSchema,
  modelRetryLimit: modelRetryLimitSchema,
  /** Auto threshold compaction (R-02). Manual /compact still available when false. */
  compactionEnabled: z.boolean(),
  compactionReserveTokens: z.number().int().positive().max(1_000_000),
  compactionKeepRecentTokens: z.number().int().positive().max(1_000_000),
  /** Show in-chat compaction notices (R-02). */
  compactionNotify: z.boolean(),
}).strict()

export type RuntimePreferences = z.infer<typeof runtimePreferencesSchema>

export const DEFAULT_RUNTIME_PREFERENCES: RuntimePreferences = {
  cacheWarming: 'off',
  codemode: 'on',
  codemodeWorkerLimit: DEFAULT_CODEMODE_WORKER_LIMIT,
  codemodeOverflow: 'wait',
  modelRetryLimit: DEFAULT_MODEL_RETRY_LIMIT,
  compactionEnabled: true,
  compactionReserveTokens: DEFAULT_COMPACTION_RESERVE_TOKENS,
  compactionKeepRecentTokens: DEFAULT_COMPACTION_KEEP_RECENT_TOKENS,
  compactionNotify: true,
}

export const runtimePreferencesRpc = {
  get: 'host.runtimePreferences.get',
  getDefaultPermissionMode: 'host.runtimePreferences.getDefaultPermissionMode',
  getFollowUpBehavior: 'host.runtimePreferences.getFollowUpBehavior',
  changed: 'runtime.preferences.changed',
} as const
