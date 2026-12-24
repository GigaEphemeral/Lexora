import { z } from 'zod'
import { validationRequestSchemas, validationResponseSchemas } from '../runtime/apiValidation'
import type { RuntimeRequestContract } from '../runtime/apiContract'

export const BUILTIN_PROMPT_PRESET_ID = 'builtin'
export const CUSTOM_PROMPT_NAME_MAX_LENGTH = 64
export const CUSTOM_PROMPT_TEXT_MAX_LENGTH = 64 * 1024

export const customPromptNameSchema = z.string()
  .trim()
  .min(1)
  .max(CUSTOM_PROMPT_NAME_MAX_LENGTH)
  .refine(name => name !== BUILTIN_PROMPT_PRESET_ID, { message: 'Custom prompt name is reserved' })

export const promptOverlaySchema = z.object({
  presetId: z.string().trim().min(1).max(CUSTOM_PROMPT_NAME_MAX_LENGTH).default(BUILTIN_PROMPT_PRESET_ID),
  customPrompts: z.record(customPromptNameSchema, z.string().trim().min(1).max(CUSTOM_PROMPT_TEXT_MAX_LENGTH)).default({}),
}).strict().superRefine((value, ctx) => {
  if (value.presetId === BUILTIN_PROMPT_PRESET_ID)
    return
  if (!Object.hasOwn(value.customPrompts, value.presetId)) {
    ctx.addIssue({
      code: 'custom',
      path: ['presetId'],
      message: 'Selected custom prompt does not exist',
    })
  }
})

export type PromptOverlay = z.infer<typeof promptOverlaySchema>
export type PromptOverlayInput = z.input<typeof promptOverlaySchema>

export const promptOverlayStateSchema = z.object({
  overlay: promptOverlaySchema,
  builtinSystem: z.string().min(1),
  effectiveSystem: z.string().min(1),
}).strict()

export type PromptOverlayState = z.infer<typeof promptOverlayStateSchema>

export function resolveBaseSystemPrompt(
  builtin: string,
  overlay: PromptOverlayInput | null | undefined,
): string {
  const parsed = promptOverlaySchema.parse(overlay ?? {})
  if (parsed.presetId === BUILTIN_PROMPT_PRESET_ID)
    return builtin
  return parsed.customPrompts[parsed.presetId]?.trim() || builtin
}

export const promptOverlayRpc = {
  get: {
    method: 'prompts.overlay.get',
    input: validationRequestSchemas.empty,
    response: promptOverlayStateSchema,
  },
  set: {
    method: 'prompts.overlay.set',
    input: promptOverlaySchema,
    response: validationResponseSchemas.mutation,
  },
} as const satisfies Record<string, RuntimeRequestContract>