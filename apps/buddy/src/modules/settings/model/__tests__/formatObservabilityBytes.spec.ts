import { describe, expect, it } from 'vitest'
import { formatObservabilityBytes } from '../formatObservabilityBytes'

describe('formatObservabilityBytes', () => {
  it('formats common sizes', () => {
    expect(formatObservabilityBytes(0)).toBe('0 B')
    expect(formatObservabilityBytes(512)).toBe('512 B')
    expect(formatObservabilityBytes(1536)).toBe('1.5 KB')
    expect(formatObservabilityBytes(5 * 1024 * 1024)).toBe('5 MB')
  })
})
