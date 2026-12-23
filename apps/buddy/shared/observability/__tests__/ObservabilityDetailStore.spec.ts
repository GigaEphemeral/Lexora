import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ObservabilityBus } from '../ObservabilityBus'
import { ObservabilityDetailStore } from '../ObservabilityDetailStore'

const cleanups: string[] = []

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map(path => rm(path, { recursive: true, force: true })))
})

async function tempRoot() {
  const root = await mkdtemp(join(tmpdir(), 'lexora-obs-'))
  cleanups.push(root)
  return root
}

describe('ObservabilityDetailStore', () => {
  it('appends events and reports usage', async () => {
    const root = await tempRoot()
    const store = new ObservabilityDetailStore({ root, quotaBytes: 10_000 })
    const bus = new ObservabilityBus()
    const event = bus.emit('skill', 'skill.loaded', { context: { runId: 'run-a' }, payload: { name: 'demo' } })!
    await store.append(event)
    const usage = await store.usage()
    expect(usage.usedBytes).toBeGreaterThan(0)
    expect(usage.quotaBytes).toBe(10_000)
    expect(await store.quotaState()).toBe('ok')
  })

  it('recreates a missing details directory after the user deletes it', async () => {
    const root = await tempRoot()
    const store = new ObservabilityDetailStore({ root })
    await store.ensure()
    await rm(store.paths.details, { recursive: true, force: true })
    await rm(root, { recursive: true, force: true })
    await expect(store.append({
      domain: 'mcp',
      event: 'mcp.invoke.completed',
      level: 'info',
      occurredAt: '2026-12-23T00:00:00.000Z',
      sequence: 1,
    })).resolves.toBeUndefined()
    const usage = await store.usage()
    expect(usage.usedBytes).toBeGreaterThan(0)
  })

  it('clearDetails tolerates an already-deleted tree and restores an empty folder', async () => {
    const root = await tempRoot()
    const store = new ObservabilityDetailStore({ root })
    await store.ensure()
    await writeFile(join(store.paths.details, 'junk.jsonl'), '{}\n')
    await rm(root, { recursive: true, force: true })
    await expect(store.clearDetails()).resolves.toBeUndefined()
    expect((await store.usage()).usedBytes).toBe(0)
  })

  it('queries recent events newest-first and ignores corrupt lines', async () => {
    const root = await tempRoot()
    const store = new ObservabilityDetailStore({ root })
    await store.append({
      domain: 'api',
      event: 'provider.request.completed',
      level: 'info',
      occurredAt: '2026-12-23T10:00:00.000Z',
      sequence: 1,
      providerId: 'openai',
    })
    await store.append({
      domain: 'skill',
      event: 'skill.loaded',
      level: 'info',
      occurredAt: '2026-12-23T11:00:00.000Z',
      sequence: 2,
      skillName: 'demo',
    })
    const dayFile = join(store.paths.details, '2026-12-23.jsonl')
    await writeFile(dayFile, `${await readFile(dayFile, 'utf8')}not-json\n`)
    const skills = await store.query({ domains: ['skill'], limit: 10 })
    expect(skills).toHaveLength(1)
    expect(skills[0]?.skillName).toBe('demo')
    expect(await store.query({ domains: ['api'], search: 'openai', limit: 5 })).toHaveLength(1)
  })
})
