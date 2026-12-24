import { describe, expect, it } from 'vitest'
import { promptOverlaySchema, resolveBaseSystemPrompt } from '../promptOverlay'

describe('resolveBaseSystemPrompt', () => {
  const builtin = 'BUILTIN_BASE'

  it('returns builtin for empty overlay or builtin preset', () => {
    expect(resolveBaseSystemPrompt(builtin, null)).toBe(builtin)
    expect(resolveBaseSystemPrompt(builtin, { presetId: 'builtin' })).toBe(builtin)
    expect(resolveBaseSystemPrompt(builtin, { presetId: 'builtin', customPrompts: { named: 'NAMED' } })).toBe(builtin)
  })

  it('resolves the active named custom prompt', () => {
    const overlay = {
      presetId: 'review',
      customPrompts: {
        review: '  Review carefully.  ',
        other: 'Other prompt',
      },
    }
    expect(resolveBaseSystemPrompt(builtin, overlay)).toBe('Review carefully.')
  })

  it('rejects a selected custom prompt that does not exist', () => {
    expect(() => resolveBaseSystemPrompt(builtin, { presetId: 'missing', customPrompts: {} })).toThrow()
  })
})

describe('promptOverlaySchema', () => {
  it('reserves the builtin preset name for custom prompts', () => {
    expect(() => promptOverlaySchema.parse({
      presetId: 'builtin',
      customPrompts: { builtin: 'Override attempt' },
    })).toThrow()
  })

  it('keeps custom prompts trimmed and requires non-empty text', () => {
    expect(promptOverlaySchema.parse({
      presetId: 'Ops',
      customPrompts: { Ops: '  Run diagnostics first.  ' },
    })).toEqual({
      presetId: 'Ops',
      customPrompts: { Ops: 'Run diagnostics first.' },
    })
    expect(() => promptOverlaySchema.parse({
      presetId: 'Ops',
      customPrompts: { Ops: '   ' },
    })).toThrow()
  })
})