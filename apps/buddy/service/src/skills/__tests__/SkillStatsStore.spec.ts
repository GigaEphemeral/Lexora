import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ObservabilityBus } from '../../../../shared/observability/ObservabilityBus'
import { SkillStatsStore } from '../SkillStatsStore'

const roots: string[] = []

afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }).catch(() => {})))
})

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'skill-stats-'))
  roots.push(root)
  const bus = new ObservabilityBus()
  const store = new SkillStatsStore(root)
  await store.load()
  const stop = store.attach(bus)
  return { root, bus, store, stop }
}

describe('SkillStatsStore', () => {
  it('aggregates skill events and survives missing stats files', async () => {
    const f = await fixture()
    f.bus.emit('skill', 'skill.loaded', { context: { skillName: 'demo' }, durationMs: 12 })
    f.bus.emit('skill', 'skill.failed', { level: 'error', context: { skillName: 'demo' }, durationMs: 4 })
    f.bus.emit('mcp', 'mcp.call', { context: { mcpServerId: 'x' } })

    expect(f.store.snapshot().rows).toEqual([
      expect.objectContaining({ skillName: 'demo', invocations: 2, errors: 1, totalDurationMs: 16 }),
    ])

    await f.store.flush()
    const text = await readFile(join(f.root, 'stats', 'skills.json'), 'utf8')
    expect(JSON.parse(text).rows[0].skillName).toBe('demo')

    f.stop()
    await rm(join(f.root, 'stats'), { recursive: true, force: true })
    const recovered = new SkillStatsStore(f.root)
    await recovered.load()
    expect(recovered.snapshot().rows).toEqual([])
  })

  it('clears stats without throwing when the file is already gone', async () => {
    const f = await fixture()
    f.bus.emit('skill', 'skill.loaded', { context: { skillName: 'gone' } })
    await f.store.flush()
    await rm(join(f.root, 'stats'), { recursive: true, force: true })
    await expect(f.store.clear()).resolves.toBeUndefined()
    expect(f.store.snapshot().rows).toEqual([])
  })
})
