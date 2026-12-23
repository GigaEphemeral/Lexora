import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ObservabilityBus } from '../ObservabilityBus'
import { ObservabilityDetailStore } from '../ObservabilityDetailStore'
import { attachObservabilityDetailStore, forwardApplicationDiagnostic, observabilityDomainForDiagnostic } from '../bridgeApplicationDiagnostics'

const cleanups: string[] = []
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map(path => rm(path, { recursive: true, force: true })))
})

describe('bridgeApplicationDiagnostics', () => {
  it('maps provider / skill / mcp diagnostics to observability domains', () => {
    expect(observabilityDomainForDiagnostic({ event: 'provider.request.completed', level: 'info' })).toBe('api')
    expect(observabilityDomainForDiagnostic({ event: 'skill.loaded', level: 'info' })).toBe('skill')
    expect(observabilityDomainForDiagnostic({ event: 'connector.ready', level: 'info', connectorId: 'mcp-1' })).toBe('mcp')
    expect(observabilityDomainForDiagnostic({ event: 'session.open.completed', level: 'info' })).toBe('agent')
  })

  it('forwards into the bus and persists via the detail store', async () => {
    const root = await mkdtemp(join(tmpdir(), 'lexora-obs-bridge-'))
    cleanups.push(root)
    const bus = new ObservabilityBus()
    const store = new ObservabilityDetailStore({ root })
    attachObservabilityDetailStore(bus, store)
    forwardApplicationDiagnostic(bus, {
      event: 'provider.request.completed',
      level: 'info',
      runId: 'run-9',
      durationMs: 33,
      providerRequest: { operation: 'completion', api: 'openai-completions', responseObserved: true },
    })
    await new Promise(resolve => setTimeout(resolve, 20))
    const usage = await store.usage()
    expect(usage.usedBytes).toBeGreaterThan(0)
  })
})
