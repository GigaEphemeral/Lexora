import { describe, expect, it } from 'vitest'
import { parseSkillTags } from '../skillFiles'

describe('parseSkillTags', () => {
  it('normalizes arrays and delimited strings into unique tags', () => {
    expect(parseSkillTags([' ops ', 'docs', 'ops', ''])).toEqual(['ops', 'docs'])
    expect(parseSkillTags('ops, docs; tooling|ops')).toEqual(['ops', 'docs', 'tooling'])
    expect(parseSkillTags(null)).toEqual([])
    expect(parseSkillTags(42)).toEqual([])
  })

  it('caps tag length and count', () => {
    const long = 'x'.repeat(80)
    expect(parseSkillTags([long])[0]).toHaveLength(64)
    expect(parseSkillTags(Array.from({ length: 40 }, (_, index) => `t${index}`))).toHaveLength(32)
  })
})
