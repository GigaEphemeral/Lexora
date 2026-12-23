import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { MonitoringPlugin } from '../MonitoringPlugin'
import { ObservabilityBus } from '../ObservabilityBus'
import { ObservabilityDetailStore } from '../ObservabilityDetailStore'

const cleanups: string[] = []

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map(path => rm(path, { recursive: true, force: true })))
})

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'lexora-monitor-'))
  cleanups.push(root)
  const bus = new ObservabilityBus()
  const store = new ObservabilityDetailStore({ root })
  const plugin = new MonitoringPlugin({ bus, store })
  return {
    bus,
    store,
    plugin,
    async dispose() {
      await plugin.deactivate()
    },
  }
}

describe('MonitoringPlugin', () => {
  it('collects api / skill / mcp into the live buffer only while active', async () => {
    const { bus, plugin, dispose } = await fixture()
    bus.emit('api', 'provider.request.completed', { context: { runId: 'r1', providerId: 'openai' } })
    expect((await plugin.snapshot()).liveCount).toBe(0)
    expect(await plugin.query({ limit: 10 })).toEqual([])

    await plugin.activate()
    bus.emit('api', 'provider.request.completed', { context: { runId: 'r1', providerId: 'openai' } })
    bus.emit('skill', 'skill.loaded', { context: { skillName: 'demo' } })
    bus.emit('mcp', 'mcp.invoke.completed', { context: { mcpServerId: 'fs' } })
    bus.emit('agent', 'run.completed', { context: { runId: 'r1' } })

    const events = await plugin.query({ limit: 20 })
    expect(events.map(event => event.domain).sort()).toEqual(['api', 'mcp', 'skill'])
    expect(plugin.active).toBe(true)
    expect((await plugin.snapshot()).liveCount).toBe(3)

    await plugin.deactivate()
    bus.emit('skill', 'skill.loaded', { context: { skillName: 'after' } })
    expect((await plugin.snapshot()).liveCount).toBe(0)
    expect(await plugin.query({ limit: 20 })).toEqual([])
    expect(plugin.active).toBe(false)
    await dispose()
  })

  it('reads persisted detail files after deactivate and merges with live when active', async () => {
    const { bus, plugin, store, dispose } = await fixture()
    const persisted = bus.emit('skill', 'skill.loaded', {
      context: { runId: 'run-store', skillName: 'persisted' },
      payload: { ok: true },
    })!
    expect(persisted).toBeTruthy()
    await store.append(persisted!)

    const fromDisk = await plugin.query({ domains: ['skill'], limit: 10 })
    expect(fromDisk.some(event => event.skillName === 'persisted')).toBe(true)

    await plugin.activate()
    bus.emit('api', 'provider.request.started', { context: { runId: 'run-live', providerId: 'local' } })
    const mixed = await plugin.query({ limit: 20 })
    expect(mixed.some(event => event.domain === 'api' && event.runId === 'run-live')).toBe(true)
    expect(mixed.some(event => event.skillName === 'persisted')).toBe(true)
    await dispose()
  })

  it('exports redacted ndjson and reports domain stats', async () => {
    const { bus, plugin, dispose } = await fixture()
    await plugin.activate()
    bus.emit('api', 'provider.request.failed', {
      level: 'error',
      context: { providerId: 'openai' },
      payload: { Authorization: 'Bearer secret-token', status: 401 },
    })
    bus.emit('mcp', 'mcp.invoke.completed', { context: { mcpServerId: 'tools' } })

    const snapshot = await plugin.snapshot()
    expect(snapshot.active).toBe(true)
    expect(snapshot.stats.find(row => row.domain === 'api')).toMatchObject({ total: 1, errors: 1 })
    expect(snapshot.stats.find(row => row.domain === 'mcp')).toMatchObject({ total: 1, errors: 0 })

    const exported = await plugin.exportRecent({ domains: ['api'], limit: 10 })
    expect(exported).toContain('"domain":"api"')
    expect(exported).toContain('[REDACTED]')
    expect(exported).not.toContain('secret-token')
    await dispose()
  })

  it('clearDetails empties store and live buffer without throwing', async () => {
    const { bus, plugin, store, dispose } = await fixture()
    await plugin.activate()
    bus.emit('skill', 'skill.loaded', { context: { skillName: 'x' } })
    await plugin.clearDetails()
    expect((await store.usage()).usedBytes).toBe(0)
    expect((await plugin.query({ limit: 10 })).length).toBe(0)
    expect((await plugin.snapshot()).liveCount).toBe(0)
    await dispose()
  })
})
