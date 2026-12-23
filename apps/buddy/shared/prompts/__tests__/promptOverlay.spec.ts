import { describe, expect, it } from 'vitest'
import {
  CONCISE_SYSTEM_PROMPT_PRESET,
  THOROUGH_SYSTEM_PROMPT_PRESET,
  resolveBaseSystemPrompt,
} from '../promptOverlay'

describe('resolveBaseSystemPrompt', () => {
  const builtin = 'BUILTIN_BASE'

  it('returns builtin for empty overlay or builtin preset', () => {
    expect(resolveBaseSystemPrompt(builtin, null)).toBe(builtin)
    expect(resolveBaseSystemPrompt(builtin, { presetId: 'builtin' })).toBe(builtin)
  })

  it('returns concise and thorough presets', () => {
    expect(resolveBaseSystemPrompt(builtin, { presetId: 'concise' })).toBe(CONCISE_SYSTEM_PROMPT_PRESET)
    expect(resolveBaseSystemPrompt(builtin, { presetId: 'thorough' })).toBe(THOROUGH_SYSTEM_PROMPT_PRESET)
  })

  it('uses custom text when provided, otherwise falls back to builtin', () => {
    expect(resolveBaseSystemPrompt(builtin, { presetId: 'custom', customSystem: '  Hello  ' })).toBe('Hello')
    expect(resolveBaseSystemPrompt(builtin, { presetId: 'custom' })).toBe(builtin)
    expect(resolveBaseSystemPrompt(builtin, { presetId: 'custom', customSystem: '   ' })).toBe(builtin)
  })
})
